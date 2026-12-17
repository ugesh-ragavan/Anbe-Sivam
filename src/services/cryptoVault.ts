import type { VaultMetadata } from '../types';

export const VAULT_ENVELOPE_PREFIX = 'enc:v1:';
export const VAULT_PBKDF2_ITERATIONS = 210_000;
export const VAULT_VERIFIER_PLAINTEXT = 'SIVAM-VAULT-VERIFIER-V1';

const DEVICE_SECRET_STORAGE_PREFIX = 'sivam_vault_dk_v1_';
const LOCAL_VAULT_META_PREFIX = 'sivam_vault_meta_v1_';

function getCryptoSubtle(): Crypto {
  const c = globalThis.crypto;
  if (!c || !c.subtle || !c.getRandomValues) {
    throw new Error('Web Crypto API (AES-GCM / PBKDF2) is not available in this environment.');
  }
  return c;
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function isEncryptedEnvelope(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (!value.startsWith(VAULT_ENVELOPE_PREFIX)) return false;
  const parts = value.slice(VAULT_ENVELOPE_PREFIX.length).split(':');
  return parts.length === 2 && parts[0].length >= 12 && parts[1].length >= 16;
}

export function generateSaltB64(byteLength = 16): string {
  const cryptoApi = getCryptoSubtle();
  const salt = new Uint8Array(byteLength);
  cryptoApi.getRandomValues(salt);
  return bytesToBase64(salt);
}

export function generateRandomSecretB64(byteLength = 32): string {
  const cryptoApi = getCryptoSubtle();
  const raw = new Uint8Array(byteLength);
  cryptoApi.getRandomValues(raw);
  return bytesToBase64(raw);
}

/**
 * Derives a non-extractable AES-256-GCM CryptoKey using PBKDF2-SHA256.
 * Keeping `extractable = false` guarantees raw key material can never be exported via JS.
 */
export async function deriveAesGcmKey(
  passphraseOrSecret: string,
  saltB64: string,
  iterations = VAULT_PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  const cryptoApi = getCryptoSubtle();
  const enc = new TextEncoder();
  const keyMaterial = await cryptoApi.subtle.importKey(
    'raw',
    enc.encode(passphraseOrSecret),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  const saltBytes = base64ToBytes(saltB64);
  return cryptoApi.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer.slice(
        saltBytes.byteOffset,
        saltBytes.byteOffset + saltBytes.byteLength
      ) as ArrayBuffer,
      iterations: Math.max(100_000, iterations),
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false, // Non-extractable key kept strictly in memory
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypts UTF-8 plaintext with AES-256-GCM using a fresh 12-byte random IV on every write.
 */
export async function encryptTextWithKey(plaintext: string, key: CryptoKey): Promise<string> {
  const cryptoApi = getCryptoSubtle();
  const iv = new Uint8Array(12);
  cryptoApi.getRandomValues(iv);
  const encoded = new TextEncoder().encode(plaintext);
  const cipherBuffer = await cryptoApi.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded
  );
  return `${VAULT_ENVELOPE_PREFIX}${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(cipherBuffer))}`;
}

/**
 * Decrypts an `enc:v1:<iv>:<ciphertext>` AES-256-GCM envelope.
 * If `value` is legacy unencrypted plaintext (does not start with `enc:v1:`), returns it unchanged.
 */
export async function decryptTextWithKey(
  value: string,
  key: CryptoKey | null
): Promise<string> {
  if (typeof value !== 'string') return '';
  if (!isEncryptedEnvelope(value)) {
    return value;
  }
  if (!key) {
    throw new Error('VAULT_LOCKED');
  }
  const cryptoApi = getCryptoSubtle();
  const body = value.slice(VAULT_ENVELOPE_PREFIX.length);
  const colonIdx = body.indexOf(':');
  if (colonIdx <= 0) {
    throw new Error('VAULT_CORRUPT_ENVELOPE');
  }
  const iv = base64ToBytes(body.slice(0, colonIdx));
  const ct = base64ToBytes(body.slice(colonIdx + 1));
  const plainBuf = await cryptoApi.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: iv.buffer.slice(iv.byteOffset, iv.byteOffset + iv.byteLength) as ArrayBuffer,
    },
    key,
    ct.buffer.slice(ct.byteOffset, ct.byteOffset + ct.byteLength) as ArrayBuffer
  );
  return new TextDecoder().decode(plainBuf);
}

export async function encryptJsonWithKey(payload: unknown, key: CryptoKey): Promise<string> {
  return encryptTextWithKey(JSON.stringify(payload), key);
}

export async function decryptJsonWithKey<T>(envelope: string, key: CryptoKey | null): Promise<T> {
  const json = await decryptTextWithKey(envelope, key);
  return JSON.parse(json) as T;
}

export async function createVaultVerifier(key: CryptoKey): Promise<string> {
  return encryptTextWithKey(VAULT_VERIFIER_PLAINTEXT, key);
}

export async function verifyKeyAgainstVerifier(
  key: CryptoKey,
  verifierEnvelope: string
): Promise<boolean> {
  try {
    const decrypted = await decryptTextWithKey(verifierEnvelope, key);
    return decrypted === VAULT_VERIFIER_PLAINTEXT;
  } catch {
    return false;
  }
}

export async function createVaultMetadataForSecret(
  secret: string,
  mode: 'passphrase' | 'auto'
): Promise<{ meta: VaultMetadata; key: CryptoKey }> {
  const saltB64 = generateSaltB64(16);
  const key = await deriveAesGcmKey(secret, saltB64, VAULT_PBKDF2_ITERATIONS);
  const verifier = await createVaultVerifier(key);
  return {
    meta: {
      version: 1,
      mode,
      saltB64,
      iterations: VAULT_PBKDF2_ITERATIONS,
      verifier,
      updatedAt: new Date().toISOString(),
    },
    key,
  };
}

export type VaultStateSnapshot = {
  uid: string | null;
  unlocked: boolean;
  mode: 'passphrase' | 'auto' | 'uninitialized';
  meta: VaultMetadata | null;
};

/**
 * Session-scoped memory holder for the non-extractable AES-256-GCM CryptoKey.
 * No passphrase or extractable key is ever written to localStorage or Firestore.
 */
export class SivamVaultSessionManager {
  private activeUid: string | null = null;
  private activeKey: CryptoKey | null = null;
  private activeMeta: VaultMetadata | null = null;
  private listeners = new Set<(snap: VaultStateSnapshot) => void>();

  public subscribe(fn: (snap: VaultStateSnapshot) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => {
      try {
        fn(snap);
      } catch {
        // ignore listener errors
      }
    });
  }

  public getSnapshot(): VaultStateSnapshot {
    return {
      uid: this.activeUid,
      unlocked: Boolean(this.activeKey),
      mode: this.activeMeta?.mode ?? 'uninitialized',
      meta: this.activeMeta,
    };
  }

  public isUnlocked(): boolean {
    return Boolean(this.activeKey);
  }

  public getActiveKey(): CryptoKey | null {
    return this.activeKey;
  }

  public getMeta(): VaultMetadata | null {
    return this.activeMeta;
  }

  public getActiveUid(): string | null {
    return this.activeUid;
  }

  public lock(): void {
    this.activeKey = null;
    this.emit();
  }

  public clearSession(): void {
    this.activeUid = null;
    this.activeKey = null;
    this.activeMeta = null;
    this.emit();
  }

  public loadLocalMeta(uid: string): VaultMetadata | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(`${LOCAL_VAULT_META_PREFIX}${uid}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<VaultMetadata>;
      if (
        parsed.version === 1 &&
        (parsed.mode === 'passphrase' || parsed.mode === 'auto') &&
        typeof parsed.saltB64 === 'string' &&
        typeof parsed.verifier === 'string'
      ) {
        return {
          version: 1,
          mode: parsed.mode,
          saltB64: parsed.saltB64,
          iterations:
            typeof parsed.iterations === 'number' && parsed.iterations >= 100_000
              ? parsed.iterations
              : VAULT_PBKDF2_ITERATIONS,
          verifier: parsed.verifier,
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
        };
      }
    } catch {
      // ignore invalid meta
    }
    return null;
  }

  public saveLocalMeta(uid: string, meta: VaultMetadata): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(`${LOCAL_VAULT_META_PREFIX}${uid}`, JSON.stringify(meta));
    } catch {
      // ignore quota error
    }
  }

  private getOrCreateAutoDeviceSecret(uid: string): string {
    if (typeof window === 'undefined') return generateRandomSecretB64(32);
    const key = `${DEVICE_SECRET_STORAGE_PREFIX}${uid}`;
    try {
      const existing = window.localStorage.getItem(key);
      if (existing && existing.length >= 32) return existing;
      const fresh = generateRandomSecretB64(32);
      window.localStorage.setItem(key, fresh);
      return fresh;
    } catch {
      return generateRandomSecretB64(32);
    }
  }

  private clearAutoDeviceSecret(uid: string): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(`${DEVICE_SECRET_STORAGE_PREFIX}${uid}`);
    } catch {
      // ignore
    }
  }

  /**
   * Initializes or unlocks the encryption vault for a user (local or Firebase uid).
   * - If `remoteOrLocalMeta` is `mode === 'passphrase'`, leaves the vault locked until
   *   `unlockWithPassphrase(uid, passphrase)` is called (zero-knowledge guarantee).
   * - If no passphrase is configured yet (`mode === 'auto'` or null), derives a non-extractable
   *   session CryptoKey from a device-bound random secret so all data is still AES-GCM encrypted at rest.
   */
  public async initForUser(
    uid: string,
    remoteMeta?: VaultMetadata | null
  ): Promise<{ unlocked: boolean; needsPassphrase: boolean; meta: VaultMetadata }> {
    const cleanUid = uid || 'local_workspace';
    const meta = remoteMeta ?? this.loadLocalMeta(cleanUid);

    if (meta && meta.mode === 'passphrase') {
      this.activeUid = cleanUid;
      this.activeMeta = meta;
      this.saveLocalMeta(cleanUid, meta);
      // Never auto-unlock a passphrase-protected vault without the user's passphrase
      this.activeKey = null;
      this.emit();
      return { unlocked: false, needsPassphrase: true, meta };
    }

    const secret = this.getOrCreateAutoDeviceSecret(cleanUid);
    if (meta && meta.mode === 'auto') {
      const derived = await deriveAesGcmKey(secret, meta.saltB64, meta.iterations);
      const valid = await verifyKeyAgainstVerifier(derived, meta.verifier);
      if (valid) {
        this.activeUid = cleanUid;
        this.activeKey = derived;
        this.activeMeta = meta;
        this.saveLocalMeta(cleanUid, meta);
        this.emit();
        return { unlocked: true, needsPassphrase: false, meta };
      }
    }

    // Create fresh auto-encrypted vault metadata
    const created = await createVaultMetadataForSecret(secret, 'auto');
    this.activeUid = cleanUid;
    this.activeKey = created.key;
    this.activeMeta = created.meta;
    this.saveLocalMeta(cleanUid, created.meta);
    this.emit();
    return { unlocked: true, needsPassphrase: false, meta: created.meta };
  }

  public async unlockWithPassphrase(
    uid: string,
    passphrase: string,
    metaOverride?: VaultMetadata | null
  ): Promise<{ ok: boolean; error?: string }> {
    const cleanUid = uid || this.activeUid || 'local_workspace';
    const meta = metaOverride ?? this.activeMeta ?? this.loadLocalMeta(cleanUid);
    if (!meta) {
      return { ok: false, error: 'Privacy vault metadata not found for this account.' };
    }
    const cleanPass = String(passphrase || '');
    if (cleanPass.length < 6) {
      return { ok: false, error: 'Privacy passphrase must be at least 6 characters.' };
    }
    const candidate = await deriveAesGcmKey(cleanPass, meta.saltB64, meta.iterations);
    const verified = await verifyKeyAgainstVerifier(candidate, meta.verifier);
    if (!verified) {
      return { ok: false, error: 'Incorrect privacy passphrase. Unable to unlock encrypted entries.' };
    }
    this.activeUid = cleanUid;
    this.activeKey = candidate;
    this.activeMeta = meta;
    this.saveLocalMeta(cleanUid, meta);
    this.emit();
    return { ok: true };
  }

  /**
   * Sets or rotates the user's zero-knowledge Privacy Passphrase.
   * Returns the new `VaultMetadata` and new `CryptoKey` so the caller can re-encrypt existing records.
   */
  public async configurePassphrase(
    uid: string,
    newPassphrase: string
  ): Promise<{ meta: VaultMetadata; previousKey: CryptoKey | null; nextKey: CryptoKey }> {
    const cleanUid = uid || this.activeUid || 'local_workspace';
    const cleanPass = String(newPassphrase || '');
    if (cleanPass.length < 8) {
      throw new Error('Choose a Privacy Passphrase of at least 8 characters for strong protection.');
    }
    const previousKey = this.activeKey;
    const { meta, key } = await createVaultMetadataForSecret(cleanPass, 'passphrase');
    // Zero-knowledge guarantee: purge any auto-generated local secret now that a passphrase protects the vault
    this.clearAutoDeviceSecret(cleanUid);
    this.activeUid = cleanUid;
    this.activeKey = key;
    this.activeMeta = meta;
    this.saveLocalMeta(cleanUid, meta);
    this.emit();
    return { meta, previousKey, nextKey: key };
  }

  /**
   * Switches back to device-bound automatic encryption (if the user already unlocked the vault).
   */
  public async resetToAutoEncryption(
    uid: string
  ): Promise<{ meta: VaultMetadata; previousKey: CryptoKey | null; nextKey: CryptoKey }> {
    const cleanUid = uid || this.activeUid || 'local_workspace';
    const previousKey = this.activeKey;
    const secret = this.getOrCreateAutoDeviceSecret(cleanUid);
    const { meta, key } = await createVaultMetadataForSecret(secret, 'auto');
    this.activeUid = cleanUid;
    this.activeKey = key;
    this.activeMeta = meta;
    this.saveLocalMeta(cleanUid, meta);
    this.emit();
    return { meta, previousKey, nextKey: key };
  }

  public async encryptField(plaintext: string, keyOverride?: CryptoKey | null): Promise<string> {
    const key = keyOverride ?? this.activeKey;
    if (!key) {
      throw new Error('VAULT_LOCKED');
    }
    if (!plaintext) return '';
    if (isEncryptedEnvelope(plaintext)) return plaintext;
    return encryptTextWithKey(plaintext, key);
  }

  public async decryptField(value: string, keyOverride?: CryptoKey | null): Promise<string> {
    if (!value) return '';
    if (!isEncryptedEnvelope(value)) return value;
    const key = keyOverride ?? this.activeKey;
    return decryptTextWithKey(value, key);
  }

  public async safeDecryptField(
    value: string,
    lockedFallback = '[Encrypted — Unlock Privacy Vault in Settings to view]',
    keyOverride?: CryptoKey | null
  ): Promise<{ text: string; locked: boolean }> {
    if (!value) return { text: '', locked: false };
    if (!isEncryptedEnvelope(value)) return { text: value, locked: false };
    try {
      const text = await decryptTextWithKey(value, keyOverride ?? this.activeKey);
      return { text, locked: false };
    } catch {
      return { text: lockedFallback, locked: true };
    }
  }
}

export const sivamVault = new SivamVaultSessionManager();
