import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, firestoreDb, handleFirestoreError, OperationType } from '../firebase';
import { getStoredSivamThemeId } from './sivamThemes';
import type {
  ActivationCodeRecord,
  AdminUserRecord,
  AvatarStyle,
  CompanionSettings,
  CountryCode,
  DailyTrackerEntry,
  ExerciseCategory,
  JournalEntry,
  LifePillar,
  MemoryCategory,
  MemoryItem,
  MicroLogEntry,
  MicroLogKind,
  MoodCheckIn,
  MoodEmotion,
  PersonaCalibration,
  PracticeSessionRecord,
  ResilienceReceipt,
  RhythmFlow,
  RhythmTask,
  SivamDatabase,
  TranscriptEntry,
  UserBillingSubscription,
  UserPersonaFile,
  UserProfile,
  VaultMetadata,
} from '../types';
import { detectDefaultCountryCode } from './crisisController';
import { DEFAULT_PERSONA_CALIBRATION, resolveEffectiveVoiceName } from './anbuAgent';
import {
  adminRevokeOtherCodesApi,
  getDefaultFreeBillingSubscription,
  getTodayUtcDateString,
  redeemBillingCodeApi,
} from './billingClient';
import {
  isEncryptedEnvelope,
  sivamVault,
} from './cryptoVault';

export const MAX_CLOUD_MESSAGES = 80;
export const ADMIN_EMAIL = 'its.me.ugesh@gmail.com';
export const REQUEST_ACCESS_ACTIVATION_CODE = 'ANBU00';
export const TRIAL_3DAY_ACTIVATION_CODE = 'ANBU03';

export function isAdminEmail(email?: string | null): boolean {
  return normalizeEmail(email) === ADMIN_EMAIL;
}

const VALID_ID_RE = /[^a-zA-Z0-9_-]/g;

export function normalizeActivationCode(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-')
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 32);
}

export function generateActivationCodeString(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (len: number) => {
    let out = '';
    const bytes = new Uint8Array(len);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < len; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    for (let i = 0; i < len; i++) {
      out += alphabet[bytes[i] % alphabet.length];
    }
    return out;
  };
  return `SIVAM-${pick(4)}-${pick(4)}`;
}

export function safeId(raw: string, prefix = 'item'): string {
  const cleaned = String(raw || '')
    .replace(VALID_ID_RE, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
  return cleaned || `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function clampStr(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function tsToIso(ts: unknown, fallback = new Date().toISOString()): string {
  if (ts instanceof Timestamp) return ts.toDate().toISOString();
  if (typeof ts === 'string' && ts.trim()) return ts;
  return fallback;
}

function clampPersonaList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = clampStr(item, 180);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 12) break;
  }
  return out;
}

async function sealText(plain: string, maxPlainLen = 6000, maxCipherLen = 16000): Promise<string> {
  const clamped = clampStr(plain, maxPlainLen);
  if (!clamped) return '';
  if (sivamVault.isUnlocked()) {
    const encrypted = await sivamVault.encryptField(clamped);
    return encrypted.slice(0, maxCipherLen);
  }
  return clamped;
}

async function unsealText(value: unknown, maxLen = 6000, fallback = ''): Promise<string> {
  const raw = typeof value === 'string' ? value : '';
  if (!raw) return fallback;
  if (!isEncryptedEnvelope(raw)) {
    return clampStr(raw, maxLen) || fallback;
  }
  const res = await sivamVault.safeDecryptField(raw, '[Locked — Unlock Privacy Vault in Settings]');
  return clampStr(res.text, maxLen) || fallback;
}

async function sealStringList(items: string[], maxItems = 12, maxPlainLen = 180): Promise<string[]> {
  const clean = clampPersonaList(items).slice(0, maxItems);
  if (!sivamVault.isUnlocked()) return clean;
  return Promise.all(
    clean.map(async (item) => {
      const enc = await sivamVault.encryptField(item.slice(0, maxPlainLen));
      return enc.slice(0, 600);
    })
  );
}

async function unsealStringList(raw: unknown): Promise<string[]> {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    const plain = await unsealText(item, 180);
    if (plain) out.push(plain);
    if (out.length >= 12) break;
  }
  return out;
}

export async function loadUserPersonaCloud(uid: string): Promise<UserPersonaFile | null> {
  try {
    const snap = await getDoc(doc(firestoreDb, 'users', uid, 'userPersona', 'profile'));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    const rawLifestyle = await unsealStringList(data.lifestyle);
    const rawGoals = await unsealStringList(data.goals);
    const likes: string[] = await unsealStringList(data.likes);
    const dislikes: string[] = await unsealStringList(data.dislikes);
    const favoriteSongs: string[] = await unsealStringList(data.favoriteSongs);
    const dreams: string[] = await unsealStringList(data.dreams);
    const lifestyle: string[] = [];
    const goals: string[] = [];

    for (const item of rawLifestyle) {
      if (item.startsWith('[Like] ')) {
        likes.push(item.slice(7).trim());
      } else if (item.startsWith('[Dislike] ')) {
        dislikes.push(item.slice(10).trim());
      } else if (item.startsWith('[FavSong] ')) {
        favoriteSongs.push(item.slice(10).trim());
      } else {
        lifestyle.push(item);
      }
    }
    for (const item of rawGoals) {
      if (item.startsWith('[Dream] ')) {
        dreams.push(item.slice(8).trim());
      } else {
        goals.push(item);
      }
    }

    const rawHealth =
      data.health && typeof data.health === 'object'
        ? (data.health as Record<string, unknown>)
        : {};
    const rawTastes =
      data.tastes && typeof data.tastes === 'object'
        ? (data.tastes as Record<string, unknown>)
        : {};

    return {
      summary: await unsealText(data.summary, 280),
      likes: clampPersonaList(likes),
      dislikes: clampPersonaList(dislikes),
      dreams: clampPersonaList(dreams),
      favoriteSongs: clampPersonaList(favoriteSongs),
      situation: await unsealStringList(data.situation),
      lifestyle: clampPersonaList(lifestyle),
      career: await unsealStringList(data.career),
      goals: clampPersonaList(goals).slice(0, 8),
      insecurities: await unsealStringList(data.insecurities),
      strengths: await unsealStringList(data.strengths),
      growthEdges: await unsealStringList(data.growthEdges),
      values: await unsealStringList(data.values),
      health: {
        sleepRhythm: await unsealText(rawHealth.sleepRhythm, 120),
        waterTarget: await unsealText(rawHealth.waterTarget, 80),
        dietaryPrefs: await unsealText(rawHealth.dietaryPrefs, 120),
        energyPatterns: await unsealText(rawHealth.energyPatterns, 120),
      },
      tastes: {
        foods: (await unsealStringList(rawTastes.foods)).slice(0, 8),
        music: (await unsealStringList(rawTastes.music)).slice(0, 8),
        movies: (await unsealStringList(rawTastes.movies)).slice(0, 8),
        hobbies: (await unsealStringList(rawTastes.hobbies)).slice(0, 8),
        commStyle: await unsealText(rawTastes.commStyle, 100),
        petPeeves: (await unsealStringList(rawTastes.petPeeves)).slice(0, 8),
      },
      keyPeople: (await unsealStringList(data.keyPeople)).slice(0, 6),
      recentContext: (await unsealStringList(data.recentContext)).slice(0, 5),
      updatedAt: tsToIso(data.updatedAt, ''),
    };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'permission-denied') {
      return null;
    }
    console.warn('[SIVAM] loadUserPersonaCloud warning:', err);
    return null;
  }
}

export async function saveUserPersonaCloud(uid: string, persona: UserPersonaFile): Promise<boolean> {
  try {
    const packedLifestyle = clampPersonaList([
      ...(persona.favoriteSongs || []).slice(0, 4).map((s) => `[FavSong] ${s}`),
      ...(persona.likes || []).slice(0, 4).map((s) => `[Like] ${s}`),
      ...(persona.dislikes || []).slice(0, 2).map((s) => `[Dislike] ${s}`),
      ...(persona.lifestyle || []),
    ]);
    const packedGoals = clampPersonaList([
      ...(persona.dreams || []).slice(0, 5).map((s) => `[Dream] ${s}`),
      ...(persona.goals || []).slice(0, 8),
    ]);

    const h = persona.health || {
      sleepRhythm: '',
      waterTarget: '',
      dietaryPrefs: '',
      energyPatterns: '',
    };
    const t = persona.tastes || {
      foods: [],
      music: [],
      movies: [],
      hobbies: [],
      commStyle: '',
      petPeeves: [],
    };

    await setDoc(doc(firestoreDb, 'users', uid, 'userPersona', 'profile'), {
      ownerId: uid,
      summary: await sealText(persona.summary, 280, 1200),
      situation: await sealStringList(persona.situation),
      lifestyle: await sealStringList(packedLifestyle),
      career: await sealStringList(persona.career),
      goals: await sealStringList(packedGoals),
      insecurities: await sealStringList(persona.insecurities),
      strengths: await sealStringList(persona.strengths),
      growthEdges: await sealStringList(persona.growthEdges),
      values: await sealStringList(persona.values),
      health: {
        sleepRhythm: await sealText(h.sleepRhythm, 120, 500),
        waterTarget: await sealText(h.waterTarget, 80, 500),
        dietaryPrefs: await sealText(h.dietaryPrefs, 120, 500),
        energyPatterns: await sealText(h.energyPatterns, 120, 500),
      },
      tastes: {
        foods: await sealStringList(t.foods || [], 8, 80),
        music: await sealStringList(t.music || [], 8, 80),
        movies: await sealStringList(t.movies || [], 8, 80),
        hobbies: await sealStringList(t.hobbies || [], 8, 80),
        commStyle: await sealText(t.commStyle || '', 100, 400),
        petPeeves: await sealStringList(t.petPeeves || [], 8, 80),
      },
      keyPeople: await sealStringList(persona.keyPeople || [], 6, 100),
      recentContext: await sealStringList(persona.recentContext || [], 5, 140),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'permission-denied') {
      return false;
    }
    console.warn('[SIVAM] saveUserPersonaCloud warning:', err);
    return false;
  }
}

export function normalizeEmail(raw?: string | null): string {
  return (raw || '').trim().toLowerCase();
}

export class DuplicateEmailError extends Error {
  readonly code = 'auth/duplicate-email';
  constructor(
    message = 'This email is already registered. Duplicate emails cannot be registered — please log in instead.'
  ) {
    super(message);
    this.name = 'DuplicateEmailError';
  }
}

const VALID_EMAIL_ID_REGEX = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;

export async function hasExistingUserAccountCloud(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(firestoreDb, 'users', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

/**
 * Atomically verifies and claims ownership of /registeredEmails/{normalizedEmail}
 * so no duplicate email can ever be registered across multiple accounts.
 */
export async function claimEmailRegistrationCloud(
  uid: string,
  rawEmail: string
): Promise<{ status: 'claimed' | 'owned' | 'duplicate' | 'skipped' }> {
  const normalized = normalizeEmail(rawEmail);
  if (!normalized || normalized.length > 200 || !VALID_EMAIL_ID_REGEX.test(normalized)) {
    return { status: 'skipped' };
  }
  const emailRef = doc(firestoreDb, 'registeredEmails', normalized);
  try {
    const snap = await getDoc(emailRef);
    if (snap.exists()) {
      const ownerId = typeof snap.data()?.ownerId === 'string' ? snap.data().ownerId : '';
      return ownerId === uid ? { status: 'owned' } : { status: 'duplicate' };
    }
    await setDoc(emailRef, {
      ownerId: uid,
      createdAt: serverTimestamp(),
    });
    return { status: 'claimed' };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    // Re-check in case a concurrent registration just claimed this email
    if (code === 'permission-denied') {
      try {
        const retrySnap = await getDoc(emailRef);
        if (retrySnap.exists()) {
          const ownerId =
            typeof retrySnap.data()?.ownerId === 'string' ? retrySnap.data().ownerId : '';
          return ownerId === uid ? { status: 'owned' } : { status: 'duplicate' };
        }
      } catch {
        // Ignore if /registeredEmails rule has not yet been published to manual project
      }
      return { status: 'skipped' };
    }
    return { status: 'skipped' };
  }
}

export function createEmptySivamDb(params: {
  name: string;
  email: string;
}): SivamDatabase {
  const defaultCountry = detectDefaultCountryCode();
  const cleanEmail = normalizeEmail(params.email);
  return {
    profile: {
      name: clampStr(params.name || cleanEmail.split('@')[0] || 'Friend', 120),
      email: clampStr(cleanEmail, 200),
      adultConfirmed: false,
      disclosureAcceptedAt: null,
      countryCode: defaultCountry,
      preferredLanguage: 'ta-IN',
      onboardingCompleted: false,
    },
    settings: {
      voiceName: 'Zephyr',
      speechLanguage: 'ta-IN',
      conversationMode: 'ta',
      micLanguage: 'ta-IN',
      avatarStyle: 'sivam_rive',
      speakResponses: true,
      memoryEnabled: true,
      askPermissionBeforeAdvice: true,
      reducedMotion: false,
      uiTheme: getStoredSivamThemeId(),
      customRivUrl: '',
      customGlbUrl: '',
    },
    memories: [],
    moodCheckIns: [],
    journalEntries: [],
    practiceSessions: [],
    nextSteps: [],
    messages: [],
  };
}

export async function loadSivamWorkspaceCloud(params: {
  uid: string;
  email: string;
  displayName: string;
}): Promise<SivamDatabase> {
  const { uid, displayName } = params;
  const email = normalizeEmail(params.email);
  const userPath = `users/${uid}`;
  const userRef = doc(firestoreDb, 'users', uid);

  // Enforce unique email ownership lock across accounts
  const emailLock = await claimEmailRegistrationCloud(uid, email);
  if (emailLock.status === 'duplicate') {
    throw new DuplicateEmailError(
      'This email is already registered under another account. Duplicate emails cannot be registered — please log in with your original sign-in method.'
    );
  }

  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  const primaryAdmin = isAdminEmail(email);

  if (!userSnap.exists()) {
    const initial = createEmptySivamDb({
      name: displayName || email.split('@')[0] || 'Friend',
      email,
    });
    initial.profile.role = primaryAdmin ? 'admin' : 'member';
    initial.profile.activated = primaryAdmin;
    initial.profile.disabled = false;
    initial.profile.activationCodeUsed = primaryAdmin ? 'BOOTSTRAP' : null;
    try {
      await setDoc(userRef, {
        ownerId: uid,
        name: initial.profile.name,
        email: initial.profile.email,
        adultConfirmed: initial.profile.adultConfirmed,
        disclosureAcceptedAt: null,
        countryCode: initial.profile.countryCode,
        preferredLanguage: initial.profile.preferredLanguage,
        onboardingCompleted: initial.profile.onboardingCompleted,
        voiceName: initial.settings.voiceName,
        speechLanguage: initial.settings.speechLanguage,
        avatarStyle:
          initial.settings.avatarStyle === 'sivam_rive' ||
          initial.settings.avatarStyle === 'sivam_curly' ||
          initial.settings.avatarStyle === 'sivam_anu' ||
          initial.settings.avatarStyle === 'sivam_lux' ||
          initial.settings.avatarStyle === 'sivam_bob' ||
          initial.settings.avatarStyle === 'sivam_3d'
            ? 'minimal_boy'
            : initial.settings.avatarStyle,
        speakResponses: initial.settings.speakResponses,
        memoryEnabled: initial.settings.memoryEnabled,
        askPermissionBeforeAdvice: initial.settings.askPermissionBeforeAdvice,
        role: initial.profile.role,
        activated: initial.profile.activated,
        disabled: false,
        activationCodeUsed: initial.profile.activationCodeUsed,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userPath);
    }
    return initial;
  }

  const u = userSnap.data() as Record<string, unknown>;

  // Parse remote vault metadata (if user has set a Privacy Passphrase or auto vault)
  const rawVault = u.vaultMeta as Partial<VaultMetadata> | null | undefined;
  const remoteVaultMeta: VaultMetadata | null =
    rawVault &&
    typeof rawVault === 'object' &&
    rawVault.version === 1 &&
    (rawVault.mode === 'passphrase' || rawVault.mode === 'auto') &&
    typeof rawVault.saltB64 === 'string' &&
    typeof rawVault.verifier === 'string'
      ? {
          version: 1,
          mode: rawVault.mode,
          saltB64: rawVault.saltB64,
          iterations:
            typeof rawVault.iterations === 'number' && rawVault.iterations >= 100_000
              ? rawVault.iterations
              : 210_000,
          verifier: rawVault.verifier,
          updatedAt: typeof rawVault.updatedAt === 'string' ? rawVault.updatedAt : '',
        }
      : null;

  await sivamVault.initForUser(uid, remoteVaultMeta);

  const activated = primaryAdmin ? true : Boolean(u.activated);
  const role: 'member' | 'admin' = primaryAdmin
    ? 'admin'
    : u.role === 'admin'
    ? 'admin'
    : 'member';
  const disabled = primaryAdmin ? false : Boolean(u.disabled);
  const existingCodeUsed =
    typeof u.activationCodeUsed === 'string' && u.activationCodeUsed ? u.activationCodeUsed : null;
  const resolvedCodeUsed = existingCodeUsed || (primaryAdmin ? 'BOOTSTRAP' : null);

  if (
    primaryAdmin &&
    (u.role !== 'admin' || u.activated !== true || u.disabled === true || !existingCodeUsed)
  ) {
    void updateDoc(userRef, {
      role: 'admin',
      activated: true,
      disabled: false,
      activationCodeUsed: resolvedCodeUsed,
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  }

  const validCountries = new Set<CountryCode>(['IN', 'US', 'UK', 'CA', 'AU', 'SG', 'MY', 'AE', 'EU', 'INTL']);
  const countryCode: CountryCode = validCountries.has(u.countryCode as CountryCode)
    ? (u.countryCode as CountryCode)
    : detectDefaultCountryCode();

  const profile: UserProfile = {
    name: clampStr(u.name || displayName || 'Friend', 120),
    email: clampStr(u.email || email, 200),
    adultConfirmed: Boolean(u.adultConfirmed),
    disclosureAcceptedAt: typeof u.disclosureAcceptedAt === 'string' ? u.disclosureAcceptedAt : null,
    countryCode,
    preferredLanguage:
      u.preferredLanguage === 'en-US' ||
      u.preferredLanguage === 'en-IN' ||
      u.preferredLanguage === 'ta-IN'
        ? u.preferredLanguage
        : 'ta-IN',
    onboardingCompleted: Boolean(u.onboardingCompleted),
    role,
    activated,
    disabled,
    activationCodeUsed: resolvedCodeUsed,
  };

  const resolvedAvatarStyle: AvatarStyle = (() => {
    let localPref: string | null = null;
    try {
      localPref = window.localStorage.getItem('sivam_preferred_avatar_v1');
    } catch {
      // ignore storage access issues
    }
    if (u.avatarStyle === 'minimal_boy' || !u.avatarStyle) {
      if (
        localPref === 'sivam_curly' ||
        localPref === 'sivam_anu' ||
        localPref === 'sivam_lux' ||
        localPref === 'sivam_bob' ||
        localPref === 'minimal_boy' ||
        localPref === 'sivam_rive'
      ) {
        return localPref;
      }
      return 'sivam_rive';
    }
    return u.avatarStyle === 'handsome_boy' ||
      u.avatarStyle === 'cute_robot' ||
      u.avatarStyle === 'holo_blob' ||
      u.avatarStyle === 'sivam_rive' ||
      u.avatarStyle === 'sivam_curly' ||
      u.avatarStyle === 'sivam_anu' ||
      u.avatarStyle === 'sivam_lux' ||
      u.avatarStyle === 'sivam_bob' ||
      u.avatarStyle === 'sivam_3d'
      ? (u.avatarStyle as AvatarStyle)
      : 'sivam_rive';
  })();

  const resolvedSpeechLanguage: CompanionSettings['speechLanguage'] =
    u.speechLanguage === 'ta-IN' || u.speechLanguage === 'en-IN' || u.speechLanguage === 'en-US'
      ? u.speechLanguage
      : (() => {
          let localMode: string | null = null;
          try {
            localMode = window.localStorage.getItem('sivam_preferred_conv_mode_v1');
          } catch {
            // ignore
          }
          if (u.speechLanguage === 'auto' && (localMode === 'auto' || localMode === 'tanglish')) {
            return 'auto';
          }
          return 'ta-IN';
        })();

  const resolvedConvMode: CompanionSettings['conversationMode'] = (() => {
    if (resolvedSpeechLanguage === 'ta-IN') return 'ta';
    if (resolvedSpeechLanguage === 'en-IN' || resolvedSpeechLanguage === 'en-US') return 'en';
    let localMode: string | null = null;
    try {
      localMode = window.localStorage.getItem('sivam_preferred_conv_mode_v1');
    } catch {
      // ignore
    }
    if (localMode === 'tanglish') return 'tanglish';
    if (localMode === 'auto') return 'auto';
    return 'ta';
  })();

  const resolvedPersonaCalibration: PersonaCalibration = (() => {
    const raw = u.personaCalibration as Partial<PersonaCalibration> | undefined;
    if (
      raw &&
      typeof raw === 'object' &&
      typeof raw.momWarmth === 'number' &&
      typeof raw.friendHype === 'number' &&
      typeof raw.playfulWit === 'number' &&
      typeof raw.chiefDirectness === 'number'
    ) {
      return {
        momWarmth: Math.max(0, Math.min(100, Math.round(raw.momWarmth))),
        friendHype: Math.max(0, Math.min(100, Math.round(raw.friendHype))),
        playfulWit: Math.max(0, Math.min(100, Math.round(raw.playfulWit))),
        chiefDirectness: Math.max(0, Math.min(100, Math.round(raw.chiefDirectness))),
      };
    }
    try {
      const localRaw = window.localStorage.getItem('sivam_persona_calibration_v1');
      if (localRaw) {
        const parsed = JSON.parse(localRaw) as Partial<PersonaCalibration>;
        if (
          typeof parsed.momWarmth === 'number' &&
          typeof parsed.friendHype === 'number' &&
          typeof parsed.playfulWit === 'number' &&
          typeof parsed.chiefDirectness === 'number'
        ) {
          return {
            momWarmth: Math.max(0, Math.min(100, Math.round(parsed.momWarmth))),
            friendHype: Math.max(0, Math.min(100, Math.round(parsed.friendHype))),
            playfulWit: Math.max(0, Math.min(100, Math.round(parsed.playfulWit))),
            chiefDirectness: Math.max(0, Math.min(100, Math.round(parsed.chiefDirectness))),
          };
        }
      }
    } catch {
      // ignore storage issues
    }
    return { ...DEFAULT_PERSONA_CALIBRATION };
  })();

  const settings: CompanionSettings = {
    voiceName: resolveEffectiveVoiceName(
      clampStr(u.voiceName || 'Puck', 40),
      resolvedAvatarStyle
    ),
    speechLanguage: resolvedSpeechLanguage,
    conversationMode: resolvedConvMode,
    micLanguage: resolvedConvMode === 'en' || resolvedConvMode === 'tanglish' ? 'en-IN' : 'ta-IN',
    avatarStyle: resolvedAvatarStyle,
    speakResponses: u.speakResponses !== false,
    memoryEnabled: u.memoryEnabled !== false,
    askPermissionBeforeAdvice: u.askPermissionBeforeAdvice !== false,
    reducedMotion: Boolean(u.reducedMotion),
    uiTheme: getStoredSivamThemeId(),
    personaCalibration: resolvedPersonaCalibration,
    customRivUrl: typeof u.customRivUrl === 'string' ? clampStr(u.customRivUrl, 500) : '',
    customGlbUrl: typeof u.customGlbUrl === 'string' ? clampStr(u.customGlbUrl, 500) : '',
  };

  if (disabled) {
    return {
      profile,
      settings,
      memories: [],
      moodCheckIns: [],
      journalEntries: [],
      practiceSessions: [],
      nextSteps: [],
      vaultMeta: remoteVaultMeta ?? sivamVault.getMeta(),
      messages: [],
    };
  }

  const loadSubcollection = async (sub: string, cap: number, optional = false) => {
    const colPath = `users/${uid}/${sub}`;
    try {
      const q = query(collection(firestoreDb, 'users', uid, sub), where('ownerId', '==', uid), limit(cap));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }));
    } catch (err) {
      if (optional && (err as { code?: string })?.code === 'permission-denied') {
        return [];
      }
      handleFirestoreError(err, OperationType.LIST, colPath);
    }
  };

  const [
    memDocs,
    moodDocs,
    journalDocs,
    practiceDocs,
    msgDocs,
    pillarDocs,
    questDocs,
    winDocs,
    microLogDocs,
    dailyTrackerDocs,
    cloudPersona,
  ] = await Promise.all([
    loadSubcollection('memories', 100),
    loadSubcollection('moodCheckIns', 150),
    loadSubcollection('journalEntries', 150),
    loadSubcollection('practiceSessions', 150),
    loadSubcollection('messages', MAX_CLOUD_MESSAGES),
    loadSubcollection('pillars', 40, true),
    loadSubcollection('quests', 150, true),
    loadSubcollection('wins', 150, true),
    loadSubcollection('microLogs', 200, true),
    loadSubcollection('dailyTrackers', 120, true),
    loadUserPersonaCloud(uid),
  ]);

  const memories: MemoryItem[] = (
    await Promise.all(
      memDocs.map(async ({ id, data }) => ({
        id,
        text: await unsealText(data.text, 280),
        category:
          data.category === 'boundary' ||
          data.category === 'coping' ||
          data.category === 'context' ||
          data.category === 'goal' ||
          data.category === 'health' ||
          data.category === 'taste'
            ? (data.category as MemoryCategory)
            : ('preference' as MemoryCategory),
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      }))
    )
  ).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const moodCheckIns: MoodCheckIn[] = (
    await Promise.all(
      moodDocs.map(async ({ id, data }) => ({
        id,
        emotion: String(data.emotion || 'calm') as MoodEmotion,
        intensity: Math.max(1, Math.min(10, Number(data.intensity) || 5)),
        note: await unsealText(data.note, 600),
        tags: Array.isArray(data.tags) ? data.tags.map((t) => clampStr(t, 32)).filter(Boolean).slice(0, 4) : [],
        createdAt: tsToIso(data.createdAt),
      }))
    )
  ).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const journalEntries: JournalEntry[] = (
    await Promise.all(
      journalDocs.map(async ({ id, data }) => ({
        id,
        title: await unsealText(data.title, 140, 'Private Reflection'),
        content: await unsealText(data.content, 6000),
        moodEmotion: typeof data.moodEmotion === 'string' ? (data.moodEmotion as MoodEmotion) : null,
        moodIntensity: typeof data.moodIntensity === 'number' ? data.moodIntensity : null,
        entryType:
          data.entryType === 'auto_story' ||
          data.entryType === 'receipt' ||
          data.entryType === 'weekly_highlight' ||
          data.entryType === 'happy_moment' ||
          data.entryType === 'hard_lesson'
            ? (data.entryType as JournalEntry['entryType'])
            : 'freeform',
        aiReflection: data.aiReflection ? await unsealText(data.aiReflection, 1200) : undefined,
        followUpQuestions: Array.isArray(data.followUpQuestions)
          ? (
              await Promise.all(data.followUpQuestions.slice(0, 5).map((q) => unsealText(q, 260)))
            ).filter(Boolean)
          : [],
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      }))
    )
  ).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const practiceSessions: PracticeSessionRecord[] = practiceDocs
    .map(({ id, data }) => ({
      id,
      exerciseId: clampStr(data.exerciseId, 80),
      exerciseTitle: clampStr(data.exerciseTitle, 140),
      category: String(data.category || 'grounding') as ExerciseCategory,
      durationMinutes: Math.max(1, Math.min(60, Number(data.durationMinutes) || 3)),
      reflectionNote: clampStr(data.reflectionNote, 1200),
      beforeMood: typeof data.beforeMood === 'string' ? (data.beforeMood as MoodEmotion) : null,
      afterFeeling: typeof data.afterFeeling === 'string' ? clampStr(data.afterFeeling, 200) : undefined,
      completedAt: typeof data.completedAt === 'string' ? data.completedAt : tsToIso(data.createdAt),
    }))
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt));

  const messages: TranscriptEntry[] = (
    await Promise.all(
      msgDocs.map(async ({ id, data }) => ({
        id,
        role:
          data.role === 'user' || data.role === 'system'
            ? (data.role as 'user' | 'system')
            : ('assistant' as const),
        text: await unsealText(data.text, 6000),
        timestamp: tsToIso(data.createdAt),
        mode: data.mode === 'practice' ? ('practice' as const) : ('reflect' as const),
        toolsUsed: Array.isArray(data.toolsUsed)
          ? data.toolsUsed.map((t) => clampStr(t, 80)).filter(Boolean).slice(0, 10)
          : undefined,
        crisisFlag: Boolean(data.crisisFlag),
      }))
    )
  ).sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  const pillars: LifePillar[] | undefined =
    pillarDocs.length > 0
      ? await Promise.all(
          pillarDocs.map(async ({ id, data }) => {
            const goalsRaw = Array.isArray(data.goals) ? data.goals : [];
            const goals = await Promise.all(
              goalsRaw.slice(0, 25).map(async (g) => {
                const obj = (g && typeof g === 'object' ? g : {}) as Record<string, unknown>;
                return {
                  id: clampStr(obj.id || id, 80),
                  title: await unsealText(obj.title, 200, 'Step'),
                  completed: Boolean(obj.completed),
                  source: obj.source === 'agentic' ? ('agentic' as const) : ('manual' as const),
                  createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
                };
              })
            );
            return {
              id,
              name: clampStr(data.name || id, 80),
              intention: await unsealText(data.intention, 320),
              focusAreas: Array.isArray(data.focusAreas)
                ? data.focusAreas.map((f) => clampStr(f, 80)).filter(Boolean).slice(0, 10)
                : [],
              isCore: Boolean(data.isCore),
              archived: Boolean(data.archived),
              goals,
              createdAt: tsToIso(data.createdAt),
            };
          })
        )
      : undefined;

  const rhythmTasks: RhythmTask[] | undefined =
    questDocs.length > 0
      ? (
          await Promise.all(
            questDocs.map(async ({ id, data }) => ({
              id,
              title: await unsealText(data.title, 220, 'Step'),
              flow:
                data.flow === 'morning' || data.flow === 'afternoon' || data.flow === 'evening'
                  ? (data.flow as RhythmFlow)
                  : ('anytime' as RhythmFlow),
              pillar: clampStr(data.pillar || 'mind', 80),
              completed: Boolean(data.completed),
              source: data.source === 'agentic' ? ('agentic' as const) : ('manual' as const),
              queueStatus: data.queueStatus === 'pending_review' ? ('pending_review' as const) : ('approved' as const),
              scheduledDay: data.scheduledDay === 'tomorrow' ? ('tomorrow' as const) : ('today' as const),
              scheduledTime: typeof data.scheduledTime === 'string' ? data.scheduledTime : undefined,
              snoozeCount: typeof data.snoozeCount === 'number' ? data.snoozeCount : 0,
              createdAt: tsToIso(data.createdAt),
            }))
          )
        ).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      : undefined;

  const resilienceReceipts: ResilienceReceipt[] | undefined =
    winDocs.length > 0
      ? (
          await Promise.all(
            winDocs.map(async ({ id, data }) => ({
              id,
              title: await unsealText(data.title, 200, 'Win'),
              context: await unsealText(data.context, 600),
              pillar: clampStr(data.pillar || 'mind', 80),
              date: typeof data.date === 'string' ? data.date : tsToIso(data.createdAt),
              source:
                data.source === 'chat' || data.source === 'task'
                  ? (data.source as 'chat' | 'task')
                  : ('manual' as const),
            }))
          )
        ).sort((a, b) => b.date.localeCompare(a.date))
      : undefined;

  const microLogs: MicroLogEntry[] | undefined =
    microLogDocs.length > 0
      ? (
          await Promise.all(
            microLogDocs.map(async ({ id, data }) => {
              const kindStr = String(data.kind || 'habit');
              const kind: MicroLogKind =
                kindStr === 'expense' ||
                kindStr === 'water' ||
                kindStr === 'sleep' ||
                kindStr === 'workout' ||
                kindStr === 'nutrition'
                  ? kindStr
                  : 'habit';
              return {
                id,
                kind,
                summary: await unsealText(data.summary, 280, 'Logged item'),
                amountInr: typeof data.amountInr === 'number' ? data.amountInr : null,
                quantity: typeof data.quantity === 'number' ? data.quantity : null,
                unit: typeof data.unit === 'string' ? clampStr(data.unit, 24) : null,
                loggedDate:
                  typeof data.loggedDate === 'string' && data.loggedDate
                    ? clampStr(data.loggedDate, 16)
                    : tsToIso(data.createdAt).slice(0, 10),
                source:
                  data.source === 'chat' || data.source === 'voice'
                    ? (data.source as 'chat' | 'voice')
                    : ('manual' as const),
                createdAt: tsToIso(data.createdAt),
              };
            })
          )
        ).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      : undefined;

  const dailyTrackers: Record<string, DailyTrackerEntry> | undefined =
    dailyTrackerDocs.length > 0
      ? Object.fromEntries(
          await Promise.all(
            dailyTrackerDocs.map(async ({ id, data }) => {
              const dateKey =
                typeof data.loggedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.loggedDate)
                  ? data.loggedDate
                  : /^\d{4}-\d{2}-\d{2}$/.test(id)
                  ? id
                  : new Date().toISOString().slice(0, 10);
              const mealsRaw = Array.isArray(data.meals) ? data.meals.slice(0, 12) : [];
              const meals = (
                await Promise.all(mealsRaw.map((m) => unsealText(m, 200)))
              ).filter(Boolean);
              const entry: DailyTrackerEntry = {
                loggedDate: dateKey,
                sleepTime: typeof data.sleepTime === 'string' ? clampStr(data.sleepTime, 16) : '',
                wakeTime: typeof data.wakeTime === 'string' ? clampStr(data.wakeTime, 16) : '',
                waterLiters:
                  typeof data.waterLiters === 'number' && Number.isFinite(data.waterLiters)
                    ? Math.max(0, Math.min(30, Number(data.waterLiters.toFixed(2))))
                    : 0,
                meals,
                exercise: await unsealText(data.exercise, 240),
                updatedAt: tsToIso(data.updatedAt),
              };
              return [dateKey, entry] as const;
            })
          )
        )
      : undefined;

  return {
    profile,
    settings,
    memories,
    moodCheckIns,
    journalEntries,
    practiceSessions,
    nextSteps: [],
    userPersona: cloudPersona ?? undefined,
    pillars,
    rhythmTasks,
    resilienceReceipts,
    microLogs,
    dailyTrackers,
    vaultMeta: remoteVaultMeta ?? sivamVault.getMeta(),
    messages,
  };
}

export async function updateProfileCloud(uid: string, profile: Partial<UserProfile>): Promise<void> {
  const path = `users/${uid}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (profile.name !== undefined) payload.name = clampStr(profile.name, 120) || 'Friend';
  if (profile.email !== undefined) payload.email = clampStr(profile.email, 200);
  if (profile.adultConfirmed !== undefined) payload.adultConfirmed = Boolean(profile.adultConfirmed);
  if (profile.disclosureAcceptedAt !== undefined) {
    payload.disclosureAcceptedAt = profile.disclosureAcceptedAt
      ? clampStr(profile.disclosureAcceptedAt, 40)
      : null;
  }
  if (profile.countryCode !== undefined) payload.countryCode = profile.countryCode;
  if (profile.preferredLanguage !== undefined) payload.preferredLanguage = profile.preferredLanguage;
  if (profile.onboardingCompleted !== undefined) payload.onboardingCompleted = Boolean(profile.onboardingCompleted);

  try {
    await updateDoc(doc(firestoreDb, 'users', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateSettingsCloud(
  uid: string,
  settings: Partial<CompanionSettings> & { countryCode?: CountryCode; preferredLanguage?: UserProfile['preferredLanguage'] }
): Promise<void> {
  const path = `users/${uid}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (settings.voiceName !== undefined) payload.voiceName = clampStr(settings.voiceName, 40) || 'Zephyr';
  if (settings.conversationMode !== undefined) {
    try {
      window.localStorage.setItem('sivam_preferred_conv_mode_v1', settings.conversationMode);
    } catch {
      // ignore storage access issues
    }
  }
  if (settings.speechLanguage !== undefined) payload.speechLanguage = settings.speechLanguage;
  if (settings.avatarStyle !== undefined) {
    try {
      window.localStorage.setItem('sivam_preferred_avatar_v1', settings.avatarStyle);
    } catch {
      // ignore storage access issues
    }
    payload.avatarStyle =
      settings.avatarStyle === 'sivam_rive' ||
      settings.avatarStyle === 'sivam_curly' ||
      settings.avatarStyle === 'sivam_anu' ||
      settings.avatarStyle === 'sivam_lux' ||
      settings.avatarStyle === 'sivam_bob' ||
      settings.avatarStyle === 'sivam_3d'
        ? 'minimal_boy'
        : settings.avatarStyle;
  }
  if (settings.speakResponses !== undefined) payload.speakResponses = Boolean(settings.speakResponses);
  if (settings.memoryEnabled !== undefined) payload.memoryEnabled = Boolean(settings.memoryEnabled);
  if (settings.askPermissionBeforeAdvice !== undefined) {
    payload.askPermissionBeforeAdvice = Boolean(settings.askPermissionBeforeAdvice);
  }
  if (settings.personaCalibration !== undefined) {
    const cleanCal: PersonaCalibration = {
      momWarmth: Math.max(0, Math.min(100, Math.round(Number(settings.personaCalibration.momWarmth) || 0))),
      friendHype: Math.max(0, Math.min(100, Math.round(Number(settings.personaCalibration.friendHype) || 0))),
      playfulWit: Math.max(0, Math.min(100, Math.round(Number(settings.personaCalibration.playfulWit) || 0))),
      chiefDirectness: Math.max(0, Math.min(100, Math.round(Number(settings.personaCalibration.chiefDirectness) || 0))),
    };
    payload.personaCalibration = cleanCal;
    try {
      window.localStorage.setItem('sivam_persona_calibration_v1', JSON.stringify(cleanCal));
    } catch {
      // ignore storage access issues
    }
  }
  if (settings.countryCode !== undefined) payload.countryCode = settings.countryCode;
  if (settings.preferredLanguage !== undefined) payload.preferredLanguage = settings.preferredLanguage;

  try {
    await updateDoc(doc(firestoreDb, 'users', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveVaultMetadataCloud(
  uid: string,
  meta: VaultMetadata
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(firestoreDb, 'users', uid), {
      vaultMeta: {
        version: 1,
        mode: meta.mode,
        saltB64: clampStr(meta.saltB64, 120),
        iterations: Math.max(100_000, Math.round(meta.iterations)),
        verifier: clampStr(meta.verifier, 400),
        updatedAt: clampStr(meta.updatedAt || new Date().toISOString(), 60),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'permission-denied') {
      // Soft fallback if rules haven't been republished yet; local vaultMeta stays intact
      return;
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function createMemoryCloud(uid: string, item: MemoryItem): Promise<void> {
  const docId = safeId(item.id, 'mem');
  const path = `users/${uid}/memories/${docId}`;
  const docRef = doc(firestoreDb, 'users', uid, 'memories', docId);
  const sealedText = await sealText(item.text, 280, 1200);
  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        text: sealedText,
        category: item.category,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ownerId: uid,
        text: sealedText,
        category: item.category,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateMemoryCloud(
  uid: string,
  memoryId: string,
  patch: { text: string; category: MemoryCategory }
): Promise<void> {
  const docId = safeId(memoryId, 'mem');
  const path = `users/${uid}/memories/${docId}`;
  try {
    await updateDoc(doc(firestoreDb, 'users', uid, 'memories', docId), {
      text: await sealText(patch.text, 280, 1200),
      category: patch.category,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMemoryCloud(uid: string, memoryId: string): Promise<void> {
  const docId = safeId(memoryId, 'mem');
  const path = `users/${uid}/memories/${docId}`;
  try {
    await deleteDoc(doc(firestoreDb, 'users', uid, 'memories', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createMoodCheckInCloud(uid: string, entry: MoodCheckIn): Promise<void> {
  const docId = safeId(entry.id, 'mood');
  const path = `users/${uid}/moodCheckIns/${docId}`;
  try {
    await setDoc(doc(firestoreDb, 'users', uid, 'moodCheckIns', docId), {
      ownerId: uid,
      emotion: entry.emotion,
      intensity: Math.max(1, Math.min(10, Math.round(entry.intensity))),
      note: await sealText(entry.note, 600, 1600),
      tags: entry.tags.map((t) => clampStr(t, 32)).filter(Boolean).slice(0, 4),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteMoodCheckInCloud(uid: string, moodId: string): Promise<void> {
  const docId = safeId(moodId, 'mood');
  const path = `users/${uid}/moodCheckIns/${docId}`;
  try {
    await deleteDoc(doc(firestoreDb, 'users', uid, 'moodCheckIns', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createJournalEntryCloud(uid: string, entry: JournalEntry): Promise<void> {
  const docId = safeId(entry.id, 'journal');
  const path = `users/${uid}/journalEntries/${docId}`;
  const docRef = doc(firestoreDb, 'users', uid, 'journalEntries', docId);
  try {
    const sealedQuestions = sivamVault.isUnlocked()
      ? await Promise.all(
          entry.followUpQuestions
            .map((q) => clampStr(q, 260))
            .filter(Boolean)
            .slice(0, 5)
            .map((q) => sivamVault.encryptField(q))
        )
      : entry.followUpQuestions.map((q) => clampStr(q, 260)).filter(Boolean).slice(0, 5);
    const sealedTitle = (await sealText(entry.title || 'Private Reflection', 140, 600)) || 'Private Reflection';
    const sealedContent = (await sealText(entry.content || 'Private note', 6000, 16000)) || 'Private note';
    const moodIntensity =
      typeof entry.moodIntensity === 'number'
        ? Math.max(1, Math.min(10, Math.round(entry.moodIntensity)))
        : null;
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        title: sealedTitle,
        content: sealedContent,
        moodEmotion: entry.moodEmotion ?? null,
        moodIntensity,
        followUpQuestions: sealedQuestions,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ownerId: uid,
        title: sealedTitle,
        content: sealedContent,
        moodEmotion: entry.moodEmotion ?? null,
        moodIntensity,
        followUpQuestions: sealedQuestions,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateJournalEntryCloud(
  uid: string,
  entry: JournalEntry
): Promise<void> {
  const docId = safeId(entry.id, 'journal');
  const path = `users/${uid}/journalEntries/${docId}`;
  try {
    const sealedQuestions = sivamVault.isUnlocked()
      ? await Promise.all(
          entry.followUpQuestions
            .map((q) => clampStr(q, 260))
            .filter(Boolean)
            .slice(0, 5)
            .map((q) => sivamVault.encryptField(q))
        )
      : entry.followUpQuestions.map((q) => clampStr(q, 260)).filter(Boolean).slice(0, 5);
    await updateDoc(doc(firestoreDb, 'users', uid, 'journalEntries', docId), {
      title: await sealText(entry.title || 'Private Reflection', 140, 600),
      content: await sealText(entry.content, 6000, 16000),
      moodEmotion: entry.moodEmotion ?? null,
      moodIntensity:
        typeof entry.moodIntensity === 'number'
          ? Math.max(1, Math.min(10, Math.round(entry.moodIntensity)))
          : null,
      followUpQuestions: sealedQuestions,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteJournalEntryCloud(uid: string, entryId: string): Promise<void> {
  const docId = safeId(entryId, 'journal');
  const path = `users/${uid}/journalEntries/${docId}`;
  try {
    await deleteDoc(doc(firestoreDb, 'users', uid, 'journalEntries', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function upsertPillarCloud(uid: string, pillar: LifePillar): Promise<void> {
  const docId = safeId(pillar.id, 'pillar');
  const docRef = doc(firestoreDb, 'users', uid, 'pillars', docId);
  try {
    const sealedGoals = await Promise.all(
      (pillar.goals || []).slice(0, 25).map(async (g) => ({
        id: safeId(g.id, 'goal'),
        title: await sealText(g.title, 200, 600),
        completed: Boolean(g.completed),
        source: g.source === 'agentic' ? 'agentic' : 'manual',
        createdAt: clampStr(g.createdAt || new Date().toISOString(), 40),
      }))
    );
    const mutableFields = {
      name: clampStr(pillar.name, 80),
      intention: await sealText(pillar.intention || '', 320, 1200),
      focusAreas: (pillar.focusAreas || []).map((f) => clampStr(f, 80)).filter(Boolean).slice(0, 10),
      isCore: Boolean(pillar.isCore),
      archived: Boolean(pillar.archived),
      goals: sealedGoals,
      updatedAt: serverTimestamp(),
    };
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, mutableFields);
    } else {
      await setDoc(docRef, {
        ownerId: uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    if ((err as { code?: string })?.code === 'permission-denied') return;
    console.warn('[SIVAM] upsertPillarCloud warning:', err);
  }
}

export async function upsertQuestCloud(uid: string, task: RhythmTask): Promise<void> {
  const docId = safeId(task.id, 'quest');
  const docRef = doc(firestoreDb, 'users', uid, 'quests', docId);
  try {
    const mutableFields = {
      title: (await sealText(task.title, 220, 700)) || 'Quest step',
      flow: task.flow,
      pillar: clampStr(task.pillar || 'mind', 80),
      completed: Boolean(task.completed),
      source: task.source === 'agentic' ? 'agentic' : 'manual',
      queueStatus: task.queueStatus === 'pending_review' ? 'pending_review' : 'approved',
      scheduledDay: task.scheduledDay === 'tomorrow' ? 'tomorrow' : 'today',
      scheduledTime: task.scheduledTime ? clampStr(task.scheduledTime, 16) : null,
      snoozeCount: typeof task.snoozeCount === 'number' ? task.snoozeCount : 0,
      updatedAt: serverTimestamp(),
    };
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, mutableFields);
    } else {
      await setDoc(docRef, {
        ownerId: uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    if ((err as { code?: string })?.code === 'permission-denied') return;
    console.warn('[SIVAM] upsertQuestCloud warning:', err);
  }
}

export async function deleteQuestCloud(uid: string, taskId: string): Promise<void> {
  const docId = safeId(taskId, 'quest');
  try {
    await deleteDoc(doc(firestoreDb, 'users', uid, 'quests', docId));
  } catch (err) {
    if ((err as { code?: string })?.code === 'permission-denied') return;
    console.warn('[SIVAM] deleteQuestCloud warning:', err);
  }
}

export async function createWinCloud(uid: string, win: ResilienceReceipt): Promise<void> {
  const docId = safeId(win.id, 'win');
  const docRef = doc(firestoreDb, 'users', uid, 'wins', docId);
  try {
    const sealedTitle = (await sealText(win.title, 200, 600)) || 'Win';
    const sealedContext = await sealText(win.context, 600, 1600);
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        title: sealedTitle,
        context: sealedContext,
      });
    } else {
      await setDoc(docRef, {
        ownerId: uid,
        title: sealedTitle,
        context: sealedContext,
        pillar: clampStr(win.pillar || 'mind', 80),
        date: clampStr(win.date || new Date().toISOString(), 40),
        source: win.source === 'chat' || win.source === 'task' ? win.source : 'manual',
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    if ((err as { code?: string })?.code === 'permission-denied') return;
    console.warn('[SIVAM] createWinCloud warning:', err);
  }
}

export async function deleteWinCloud(uid: string, winId: string): Promise<void> {
  const docId = safeId(winId, 'win');
  try {
    await deleteDoc(doc(firestoreDb, 'users', uid, 'wins', docId));
  } catch (err) {
    if ((err as { code?: string })?.code === 'permission-denied') return;
    console.warn('[SIVAM] deleteWinCloud warning:', err);
  }
}

export async function createMicroLogCloud(uid: string, entry: MicroLogEntry): Promise<void> {
  const docId = safeId(entry.id, 'mlog');
  try {
    const sealedSummary = (await sealText(entry.summary || 'Logged item', 260, 600)) || 'Logged item';
    const payload: Record<string, unknown> = {
      ownerId: uid,
      kind: entry.kind,
      summary: sealedSummary,
      loggedDate: clampStr(entry.loggedDate || new Date().toISOString().slice(0, 10), 16),
      source: entry.source === 'chat' || entry.source === 'voice' ? entry.source : 'manual',
      createdAt: serverTimestamp(),
    };
    if (typeof entry.amountInr === 'number' && Number.isFinite(entry.amountInr)) {
      payload.amountInr = Math.max(0, Math.min(10_000_000, Math.round(entry.amountInr)));
    }
    if (typeof entry.quantity === 'number' && Number.isFinite(entry.quantity)) {
      payload.quantity = Math.max(0, Math.min(10_000, Number(entry.quantity)));
    }
    if (typeof entry.unit === 'string' && entry.unit.trim()) {
      payload.unit = clampStr(entry.unit, 24);
    }
    await setDoc(doc(firestoreDb, 'users', uid, 'microLogs', docId), payload);
  } catch (err) {
    if ((err as { code?: string })?.code === 'permission-denied') return;
    console.warn('[SIVAM] createMicroLogCloud warning:', err);
  }
}

export async function deleteMicroLogCloud(uid: string, logId: string): Promise<void> {
  const docId = safeId(logId, 'mlog');
  try {
    await deleteDoc(doc(firestoreDb, 'users', uid, 'microLogs', docId));
  } catch (err) {
    if ((err as { code?: string })?.code === 'permission-denied') return;
    console.warn('[SIVAM] deleteMicroLogCloud warning:', err);
  }
}

export async function upsertDailyTrackerCloud(uid: string, entry: DailyTrackerEntry): Promise<void> {
  const dateId = /^\d{4}-\d{2}-\d{2}$/.test(entry.loggedDate)
    ? entry.loggedDate
    : new Date().toISOString().slice(0, 10);
  const path = `users/${uid}/dailyTrackers/${dateId}`;
  const docRef = doc(firestoreDb, 'users', uid, 'dailyTrackers', dateId);
  try {
    const sealedMeals = await Promise.all(
      (entry.meals || [])
        .map((m) => clampStr(m, 180))
        .filter(Boolean)
        .slice(0, 12)
        .map((m) => sealText(m, 180, 500))
    );
    const mutableFields = {
      sleepTime: entry.sleepTime ? clampStr(entry.sleepTime, 16) : '',
      wakeTime: entry.wakeTime ? clampStr(entry.wakeTime, 16) : '',
      waterLiters:
        typeof entry.waterLiters === 'number' && Number.isFinite(entry.waterLiters)
          ? Math.max(0, Math.min(30, Number(entry.waterLiters.toFixed(2))))
          : 0,
      meals: sealedMeals.filter(Boolean),
      exercise: await sealText(entry.exercise || '', 240, 600),
      updatedAt: serverTimestamp(),
    };
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, mutableFields);
    } else {
      await setDoc(docRef, {
        ownerId: uid,
        loggedDate: dateId,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteDailyTrackerCloud(uid: string, loggedDate: string): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(loggedDate)) return;
  try {
    await deleteDoc(doc(firestoreDb, 'users', uid, 'dailyTrackers', loggedDate));
  } catch (err) {
    if ((err as { code?: string })?.code === 'permission-denied') return;
    console.warn('[SIVAM] deleteDailyTrackerCloud warning:', err);
  }
}

export async function createPracticeSessionCloud(
  uid: string,
  record: PracticeSessionRecord
): Promise<void> {
  const docId = safeId(record.id, 'practice');
  const path = `users/${uid}/practiceSessions/${docId}`;
  try {
    await setDoc(doc(firestoreDb, 'users', uid, 'practiceSessions', docId), {
      ownerId: uid,
      exerciseId: clampStr(record.exerciseId, 80),
      exerciseTitle: clampStr(record.exerciseTitle, 140),
      category: record.category,
      durationMinutes: Math.max(1, Math.min(60, Math.round(record.durationMinutes))),
      reflectionNote: await sealText(record.reflectionNote, 1200, 3200),
      beforeMood: record.beforeMood ?? null,
      afterFeeling: record.afterFeeling ? clampStr(record.afterFeeling, 200) : null,
      completedAt: clampStr(record.completedAt, 40),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function appendMessageCloud(uid: string, entry: TranscriptEntry): Promise<void> {
  const docId = safeId(entry.id, 'msg');
  const path = `users/${uid}/messages/${docId}`;
  const sealedText = (await sealText(entry.text || '...', 6000, 16000)) || '...';
  const payload: Record<string, unknown> = {
    ownerId: uid,
    role: entry.role,
    text: sealedText,
    mode: entry.mode === 'practice' ? 'practice' : 'reflect',
    crisisFlag: Boolean(entry.crisisFlag),
    createdAt: serverTimestamp(),
  };
  if (entry.toolsUsed && entry.toolsUsed.length > 0) {
    payload.toolsUsed = entry.toolsUsed.map((t) => clampStr(t, 80)).slice(0, 10);
  }
  try {
    await setDoc(doc(firestoreDb, 'users', uid, 'messages', docId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

async function deleteSubcollectionDocsCloud(uid: string, sub: string): Promise<number> {
  let deleted = 0;
  for (let round = 0; round < 20; round++) {
    const q = query(collection(firestoreDb, 'users', uid, sub), where('ownerId', '==', uid), limit(250));
    const snap = await getDocs(q);
    if (snap.empty) break;
    const batch = writeBatch(firestoreDb);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    deleted += snap.docs.length;
    if (snap.docs.length < 250) break;
  }
  return deleted;
}

export async function clearMessagesCloud(
  uid: string
): Promise<{ deletedCount: number; error?: string }> {
  try {
    const deletedCount = await deleteSubcollectionDocsCloud(uid, 'messages');
    return { deletedCount };
  } catch (err) {
    console.warn('[SIVAM] clearMessagesCloud failed', err);
    return {
      deletedCount: 0,
      error: err instanceof Error ? err.message : 'Could not clear cloud messages.',
    };
  }
}

export async function clearAllMemoriesCloud(
  uid: string
): Promise<{ deletedCount: number; error?: string }> {
  let deletedCount = 0;
  let error: string | undefined;
  try {
    deletedCount = await deleteSubcollectionDocsCloud(uid, 'memories');
  } catch (err) {
    console.warn('[SIVAM] clearAllMemoriesCloud memories wipe failed', err);
    error = err instanceof Error ? err.message : 'Could not clear cloud memories.';
  }
  try {
    await deleteDoc(doc(firestoreDb, 'users', uid, 'userPersona', 'profile'));
  } catch {
    // Ignore if userPersona/profile doc does not exist
  }
  return { deletedCount, error };
}

export async function deleteAllUserDataCloud(
  uid: string
): Promise<{ deletedCount: number; errors: string[] }> {
  const subcollections = [
    'memories',
    'moodCheckIns',
    'journalEntries',
    'practiceSessions',
    'messages',
    'pillars',
    'quests',
    'wins',
    'microLogs',
    'dailyTrackers',
  ];
  let deletedCount = 0;
  const errors: string[] = [];

  for (const sub of subcollections) {
    try {
      deletedCount += await deleteSubcollectionDocsCloud(uid, sub);
    } catch (err) {
      if ((err as { code?: string })?.code === 'permission-denied') continue;
      console.warn(`[SIVAM] deleteAllUserDataCloud failed for ${sub}`, err);
      errors.push(`${sub}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  try {
    await deleteDoc(doc(firestoreDb, 'users', uid, 'userPersona', 'profile'));
  } catch {
    // Ignore if doc does not exist
  }

  return { deletedCount, errors };
}

/**
 * Re-encrypts cloud & local sensitive documents under the current active key
 * (used when the user sets/rotates their Privacy Passphrase in Settings).
 */
export async function syncEncryptedWorkspaceSnapshotCloud(
  uid: string,
  db: SivamDatabase
): Promise<void> {
  if (!uid || !sivamVault.isUnlocked()) return;
  const tasks: Array<Promise<unknown>> = [];
  if (db.vaultMeta) {
    tasks.push(saveVaultMetadataCloud(uid, db.vaultMeta));
  }
  for (const m of db.memories.slice(0, 60)) {
    tasks.push(createMemoryCloud(uid, m));
  }
  for (const j of db.journalEntries.slice(0, 60)) {
    tasks.push(createJournalEntryCloud(uid, j));
  }
  for (const w of (db.resilienceReceipts || []).slice(0, 60)) {
    tasks.push(createWinCloud(uid, w));
  }
  for (const p of (db.pillars || []).slice(0, 20)) {
    tasks.push(upsertPillarCloud(uid, p));
  }
  for (const q of (db.rhythmTasks || []).slice(0, 80)) {
    tasks.push(upsertQuestCloud(uid, q));
  }
  for (const tracker of Object.values(db.dailyTrackers || {}).slice(0, 90)) {
    tasks.push(upsertDailyTrackerCloud(uid, tracker));
  }
  if (db.userPersona) {
    tasks.push(saveUserPersonaCloud(uid, db.userPersona));
  }
  await Promise.allSettled(tasks);
}

/**
 * Redeems an Admin-issued Activation Code from /activationCodes/{codeId} (atomic single/limited-use check),
 * or ANBU00 to submit a pending access request (activated: false, role: 'member' until Admin approves).
 * Hardcoded privilege bypass codes are removed — admin elevation requires verified bootstrap admin or an
 * explicit single-use atomic Admin Invite document in /activationCodes.
 */
export async function redeemActivationCodeCloud(params: {
  uid: string;
  email: string;
  displayName: string;
  rawCode: string;
}): Promise<{
  ok: boolean;
  code?: string;
  role?: 'member' | 'admin';
  pendingApproval?: boolean;
  billingSubscription?: UserBillingSubscription;
  error?: string;
}> {
  const code = normalizeActivationCode(params.rawCode);
  if (!code || code.length < 4 || code.length > 32 || !/^[A-Z0-9-]+$/.test(code)) {
    return {
      ok: false,
      error: 'Please enter a valid activation or trial code (or ANBU00 to request access).',
    };
  }

  const userRef = doc(firestoreDb, 'users', params.uid);
  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch {
    userSnap = null;
  }

  if (userSnap?.exists()) {
    const existingData = userSnap.data() as Record<string, unknown>;
    if (existingData.disabled === true) {
      return {
        ok: false,
        error: 'Your account has been disabled by an administrator. Contact your admin to restore access.',
      };
    }
    if (existingData.activated === true) {
      // Allow already-activated users to apply Pro/3-day trial codes via server endpoint
      const billingAttempt = await redeemBillingCodeApi(code, { alreadyRedeemedCodeDoc: true }).catch(
        () => null
      );
      if (billingAttempt?.ok && billingAttempt.subscription) {
        return {
          ok: true,
          code: billingAttempt.code || code,
          role:
            billingAttempt.grantedRole ||
            (existingData.role === 'admin' ? 'admin' : 'member'),
          pendingApproval: false,
          billingSubscription: billingAttempt.subscription,
        };
      }
      return {
        ok: true,
        code: typeof existingData.activationCodeUsed === 'string' ? existingData.activationCodeUsed : code,
        role: existingData.role === 'admin' ? 'admin' : 'member',
        pendingApproval: false,
      };
    }
  }

  const isPendingRequest = code === REQUEST_ACCESS_ACTIVATION_CODE;
  const isSelfServeTrial = code === TRIAL_3DAY_ACTIVATION_CODE;
  const grantsImmediateActivation = !isPendingRequest;

  const codeRef = doc(firestoreDb, 'activationCodes', code);
  let codeSnap = null;
  if (!isPendingRequest) {
    try {
      codeSnap = await getDoc(codeRef);
    } catch (err) {
      if (!isSelfServeTrial) {
        console.error('[SIVAM] activation code lookup failed', err);
        return { ok: false, error: 'Could not verify that activation code right now. Please try again.' };
      }
      codeSnap = null;
    }
  }

  let grantedRole: 'member' | 'admin' = 'member';
  let incrementCodeDoc = false;
  let usedCount = 0;
  let codeDurationDays = isSelfServeTrial ? 3 : 0;

  if (codeSnap && codeSnap.exists()) {
    const codeData = codeSnap.data() as Record<string, unknown>;
    const isActive = codeData.active === true;
    const maxUses = Number(codeData.maxUses) || 1;
    usedCount = Number(codeData.usedCount) || 0;
    codeDurationDays =
      typeof codeData.durationDays === 'number' && Number.isFinite(codeData.durationDays)
        ? Math.max(0, Math.min(3650, Math.round(codeData.durationDays)))
        : isSelfServeTrial
        ? 3
        : 0;
    if (isSelfServeTrial) {
      // ANBU03 is self-serve and does not require admin activation permission
      incrementCodeDoc = isActive && usedCount < maxUses;
    } else {
      if (!isActive) {
        return { ok: false, error: 'This activation code has been revoked or paused by the admin.' };
      }
      if (usedCount >= maxUses) {
        return { ok: false, error: 'This activation code has already reached its usage limit.' };
      }
      incrementCodeDoc = true;
      // Security: admin role grants strictly require single-use atomic code (maxUses === 1 && usedCount === 0)
      if (codeData.grantsRole === 'admin' && maxUses === 1 && usedCount === 0) {
        grantedRole = 'admin';
      }
    }
  } else if (!isPendingRequest && !isSelfServeTrial) {
    // Delegate Admin Pro code to server-side verification
    const serverRedeem = await redeemBillingCodeApi(code).catch((err) => ({
      ok: false as const,
      error: err instanceof Error ? err.message : 'Unable to verify activation code.',
    }));
    if (serverRedeem.ok && serverRedeem.subscription) {
      return {
        ok: true,
        code: serverRedeem.code || code,
        role: serverRedeem.grantedRole || 'member',
        pendingApproval: false,
        billingSubscription: serverRedeem.subscription,
      };
    }
    return {
      ok: false,
      error: serverRedeem.error || 'Invalid or revoked code. Enter an active activation key.',
    };
  }

  const batch = writeBatch(firestoreDb);

  if (incrementCodeDoc && grantsImmediateActivation) {
    batch.update(codeRef, {
      usedCount: usedCount + 1,
      lastUsedBy: params.uid,
      updatedAt: serverTimestamp(),
    });
  }

  if (userSnap?.exists()) {
    batch.update(userRef, {
      activated: grantsImmediateActivation,
      role: grantedRole,
      disabled: false,
      activationCodeUsed: code,
      updatedAt: serverTimestamp(),
    });
  } else {
    const initial = createEmptySivamDb({
      name: params.displayName || params.email.split('@')[0] || 'Friend',
      email: params.email,
    });
    batch.set(userRef, {
      ownerId: params.uid,
      name: initial.profile.name,
      email: initial.profile.email,
      adultConfirmed: true,
      disclosureAcceptedAt: new Date().toISOString(),
      countryCode: initial.profile.countryCode,
      preferredLanguage: initial.profile.preferredLanguage,
      onboardingCompleted: true,
      voiceName: initial.settings.voiceName,
      speechLanguage: initial.settings.speechLanguage,
      avatarStyle: 'minimal_boy',
      speakResponses: initial.settings.speakResponses,
      memoryEnabled: initial.settings.memoryEnabled,
      askPermissionBeforeAdvice: initial.settings.askPermissionBeforeAdvice,
      role: grantedRole,
      activated: grantsImmediateActivation,
      disabled: false,
      activationCodeUsed: code,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    let billingSubscription: UserBillingSubscription | undefined;
    if (
      grantsImmediateActivation &&
      (code === TRIAL_3DAY_ACTIVATION_CODE || grantedRole === 'admin' || codeDurationDays > 0)
    ) {
      const syncBilling = await redeemBillingCodeApi(code, { alreadyRedeemedCodeDoc: true }).catch(
        () => null
      );
      if (syncBilling?.ok && syncBilling.subscription) {
        billingSubscription = syncBilling.subscription;
      }
    }
    return {
      ok: true,
      code,
      role: grantedRole,
      pendingApproval: isPendingRequest,
      billingSubscription,
    };
  } catch (err) {
    console.error('[SIVAM] activation commit failed', err);
    return {
      ok: false,
      error: 'Could not process that activation code. It may have been revoked or already used.',
    };
  }
}

function mapActivationCodeDoc(d: { id: string; data: () => Record<string, unknown> }): ActivationCodeRecord {
  const data = d.data();
  const codeStr = clampStr(data.code || d.id, 32);
  const durationDays =
    typeof data.durationDays === 'number' && Number.isFinite(data.durationDays)
      ? Math.max(0, Math.min(3650, Math.round(data.durationDays)))
      : codeStr === TRIAL_3DAY_ACTIVATION_CODE
      ? 3
      : null;
  return {
    code: codeStr,
    label: clampStr(data.label || '', 80),
    createdBy: clampStr(data.createdBy || '', 128),
    active: data.active === true,
    maxUses: Math.max(1, Number(data.maxUses) || 1),
    usedCount: Math.max(0, Number(data.usedCount) || 0),
    grantsRole: data.grantsRole === 'admin' ? ('admin' as const) : ('member' as const),
    durationDays,
    lastUsedBy: typeof data.lastUsedBy === 'string' ? data.lastUsedBy : null,
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export async function listActivationCodesCloud(): Promise<ActivationCodeRecord[]> {
  if (!auth.currentUser) return [];
  const path = 'activationCodes';
  try {
    const q = query(collection(firestoreDb, 'activationCodes'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapActivationCodeDoc({ id: d.id, data: () => d.data() as Record<string, unknown> }))
      .sort((a, b) => {
        if (a.code === TRIAL_3DAY_ACTIVATION_CODE) return -1;
        if (b.code === TRIAL_3DAY_ACTIVATION_CODE) return 1;
        return b.createdAt.localeCompare(a.createdAt);
      });
  } catch (err) {
    if (!auth.currentUser) return [];
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

/**
 * Ensures ANBU03 (3-day Pro trial) exists in /activationCodes and automatically
 * revokes all pre-existing codes the first time Admin initializes the new key policy.
 */
export async function ensureAnbu03AndRevokeLegacyOnceCloud(
  adminUid: string
): Promise<ActivationCodeRecord[]> {
  if (!auth.currentUser || auth.currentUser.uid !== adminUid) return [];
  const path = 'activationCodes';
  try {
    const snap = await getDocs(query(collection(firestoreDb, 'activationCodes'), limit(100)));
    if (!auth.currentUser || auth.currentUser.uid !== adminUid) return [];
    const hasAnbu03 = snap.docs.some((d) => d.id.toUpperCase() === TRIAL_3DAY_ACTIVATION_CODE);
    if (!hasAnbu03) {
      const batch = writeBatch(firestoreDb);
      for (const docSnap of snap.docs) {
        if (docSnap.data()?.active === true) {
          batch.update(docSnap.ref, {
            active: false,
            updatedAt: serverTimestamp(),
          });
        }
      }
      batch.set(doc(firestoreDb, 'activationCodes', TRIAL_3DAY_ACTIVATION_CODE), {
        code: TRIAL_3DAY_ACTIVATION_CODE,
        label: '3-Day Pro Trial Access (ANBU03)',
        createdBy: adminUid,
        active: true,
        maxUses: 500,
        usedCount: 0,
        grantsRole: 'member',
        durationDays: 3,
        lastUsedBy: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      void adminRevokeOtherCodesApi([TRIAL_3DAY_ACTIVATION_CODE]).catch(() => undefined);
    }
    return await listActivationCodesCloud();
  } catch (err) {
    if (!auth.currentUser) return [];
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/**
 * Admin-only: revokes (pauses) all activation codes except keepCodes (defaults to ['ANBU03'])
 * and ensures ANBU03 is active for 3-day trial redemption.
 */
export async function revokeOtherActivationCodesCloud(
  adminUid: string,
  keepCodes: string[] = [TRIAL_3DAY_ACTIVATION_CODE]
): Promise<ActivationCodeRecord[]> {
  const path = 'activationCodes';
  const keepSet = new Set(keepCodes.map((c) => normalizeActivationCode(c)).filter(Boolean));
  keepSet.add(TRIAL_3DAY_ACTIVATION_CODE);

  try {
    const snap = await getDocs(query(collection(firestoreDb, 'activationCodes'), limit(100)));
    const batch = writeBatch(firestoreDb);
    let hasAnbu03 = false;
    for (const docSnap of snap.docs) {
      const codeId = docSnap.id.toUpperCase();
      if (codeId === TRIAL_3DAY_ACTIVATION_CODE) {
        hasAnbu03 = true;
        if (docSnap.data()?.active !== true) {
          batch.update(docSnap.ref, {
            active: true,
            label: '3-Day Pro Trial Access (ANBU03)',
            updatedAt: serverTimestamp(),
          });
        }
      } else if (!keepSet.has(codeId) && docSnap.data()?.active !== false) {
        batch.update(docSnap.ref, {
          active: false,
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (!hasAnbu03) {
      batch.set(doc(firestoreDb, 'activationCodes', TRIAL_3DAY_ACTIVATION_CODE), {
        code: TRIAL_3DAY_ACTIVATION_CODE,
        label: '3-Day Pro Trial Access (ANBU03)',
        createdBy: adminUid,
        active: true,
        maxUses: 500,
        usedCount: 0,
        grantsRole: 'member',
        durationDays: 3,
        lastUsedBy: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    void adminRevokeOtherCodesApi(Array.from(keepSet)).catch(() => undefined);
    return await listActivationCodesCloud();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function createActivationCodeCloud(params: {
  adminUid: string;
  customCode?: string;
  label?: string;
  maxUses?: number;
  grantsRole?: 'member' | 'admin';
  durationDays?: number | null;
}): Promise<ActivationCodeRecord> {
  const code = params.customCode
    ? normalizeActivationCode(params.customCode)
    : generateActivationCodeString();
  if (!code || code.length < 4 || code.length > 32) {
    throw new Error('Activation code must be 4–32 uppercase letters, numbers, or dashes.');
  }
  const maxUses = Math.max(1, Math.min(1000, Math.round(params.maxUses || 1)));
  const label = clampStr(
    params.label || (code === TRIAL_3DAY_ACTIVATION_CODE ? '3-Day Pro Trial Access (ANBU03)' : 'Member Invite'),
    80
  );
  const grantsRole: 'member' | 'admin' = params.grantsRole === 'admin' ? 'admin' : 'member';
  const durationDays =
    typeof params.durationDays === 'number' && Number.isFinite(params.durationDays)
      ? Math.max(0, Math.min(3650, Math.round(params.durationDays)))
      : code === TRIAL_3DAY_ACTIVATION_CODE
      ? 3
      : null;
  const path = `activationCodes/${code}`;
  const codeDocRef = doc(firestoreDb, 'activationCodes', code);
  try {
    const existingSnap = await getDoc(codeDocRef);
    if (existingSnap.exists()) {
      throw new Error(`Activation key ${code} already exists. Enter a different key name or delete the existing one.`);
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('already exists')) {
      throw err;
    }
  }
  try {
    await setDoc(codeDocRef, {
      code,
      label,
      createdBy: params.adminUid,
      active: true,
      maxUses,
      usedCount: 0,
      grantsRole,
      ...(durationDays !== null ? { durationDays } : {}),
      lastUsedBy: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const nowIso = new Date().toISOString();
    return {
      code,
      label,
      createdBy: params.adminUid,
      active: true,
      maxUses,
      usedCount: 0,
      grantsRole,
      durationDays,
      lastUsedBy: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleActivationCodeCloud(code: string, active: boolean): Promise<void> {
  const cleanCode = normalizeActivationCode(code);
  const path = `activationCodes/${cleanCode}`;
  try {
    await updateDoc(doc(firestoreDb, 'activationCodes', cleanCode), {
      active: Boolean(active),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteActivationCodeCloud(code: string): Promise<void> {
  const cleanCode = normalizeActivationCode(code);
  const path = `activationCodes/${cleanCode}`;
  try {
    await deleteDoc(doc(firestoreDb, 'activationCodes', cleanCode));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/**
 * Admin-only: lists registered user accounts so the Admin can inspect and enable/disable access.
 */
export async function listAllUsersCloud(): Promise<AdminUserRecord[]> {
  if (!auth.currentUser) return [];
  const path = 'users';
  try {
    const q = query(collection(firestoreDb, 'users'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        const email = clampStr(data.email || '', 200);
        const primaryAdmin = isAdminEmail(email);
        const codeUsed =
          typeof data.activationCodeUsed === 'string' && data.activationCodeUsed
            ? data.activationCodeUsed
            : primaryAdmin
            ? 'BOOTSTRAP'
            : null;
        return {
          uid: d.id,
          name: clampStr(data.name || email.split('@')[0] || 'Friend', 120),
          email,
          role: primaryAdmin || data.role === 'admin' ? ('admin' as const) : ('member' as const),
          activated: primaryAdmin ? true : Boolean(data.activated),
          disabled: primaryAdmin ? false : Boolean(data.disabled),
          activationCodeUsed: codeUsed,
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    if (!auth.currentUser) return [];
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

/**
 * Admin-only: enables/disables a user's access or updates their activation/role status.
 */
export async function updateUserAccessCloud(
  targetUid: string,
  patch: {
    disabled?: boolean;
    activated?: boolean;
    role?: 'member' | 'admin';
    activationCodeUsed?: string | null;
  }
): Promise<void> {
  const cleanUid = safeId(targetUid, 'user');
  const path = `users/${cleanUid}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.disabled !== undefined) payload.disabled = Boolean(patch.disabled);
  if (patch.activated !== undefined) payload.activated = Boolean(patch.activated);
  if (patch.role !== undefined) payload.role = patch.role === 'admin' ? 'admin' : 'member';
  if (patch.activationCodeUsed !== undefined) {
    payload.activationCodeUsed = patch.activationCodeUsed
      ? normalizeActivationCode(patch.activationCodeUsed)
      : null;
  }
  try {
    await updateDoc(doc(firestoreDb, 'users', cleanUid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

/**
 * Admin-only: completely deletes another user's subcollections, email reservation,
 * and /users/{uid} workspace document (cannot delete the primary bootstrap admin).
 */
export async function deleteUserByAdminCloud(
  targetUid: string,
  targetEmail?: string
): Promise<void> {
  const cleanUid = safeId(targetUid, 'user');
  const normEmail = normalizeEmail(targetEmail);
  if (isAdminEmail(normEmail)) {
    throw new Error('The primary bootstrap admin account cannot be deleted.');
  }

  // Delete subcollections BEFORE deleting the parent /users/{uid} doc so rules can verify target exists
  await deleteAllUserDataCloud(cleanUid);

  if (normEmail) {
    try {
      await deleteDoc(doc(firestoreDb, 'registeredEmails', normEmail));
    } catch (err) {
      if ((err as { code?: string })?.code !== 'permission-denied') {
        console.warn('[SIVAM] deleteUserByAdminCloud email registry cleanup warning', err);
      }
    }
  }

  const userPath = `users/${cleanUid}`;
  try {
    await deleteDoc(doc(firestoreDb, 'users', cleanUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, userPath);
  }
}

/**
 * Subscribes to the current signed-in user's root doc so Admin enable/disable or role changes
 * take effect in real time without needing a manual page refresh.
 */
export function subscribeUserAccessCloud(
  uid: string,
  onChange: (access: {
    activated: boolean;
    disabled: boolean;
    role: 'member' | 'admin';
    activationCodeUsed: string | null;
  }) => void,
  email?: string | null
): () => void {
  const userRef = doc(firestoreDb, 'users', uid);
  const primaryAdmin = isAdminEmail(email);
  return onSnapshot(
    userRef,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Record<string, unknown>;
      const codeUsed =
        typeof data.activationCodeUsed === 'string' && data.activationCodeUsed
          ? data.activationCodeUsed
          : primaryAdmin
          ? 'BOOTSTRAP'
          : null;
      onChange({
        activated: primaryAdmin ? true : Boolean(data.activated),
        disabled: primaryAdmin ? false : Boolean(data.disabled),
        role: primaryAdmin || data.role === 'admin' ? 'admin' : 'member',
        activationCodeUsed: codeUsed,
      });
    },
    (err) => {
      console.warn('[SIVAM] user access listener warning:', err);
    }
  );
}

export const DEFAULT_MAINTENANCE_MESSAGE =
  "The page you're looking for doesn't exist or is temporarily unavailable.";

/**
 * Subscribes in real time to /appConfig/maintenance so when an Admin turns on 404 Maintenance Mode
 * during development, every non-admin user's screen immediately switches to a 404 screen (and restores
 * automatically once turned off).
 */
export function subscribeMaintenanceModeCloud(
  onChange: (state: { enabled: boolean; message: string; updatedBy: string; updatedAt: string }) => void
): () => void {
  const ref = doc(firestoreDb, 'appConfig', 'maintenance');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onChange({
          enabled: false,
          message: DEFAULT_MAINTENANCE_MESSAGE,
          updatedBy: '',
          updatedAt: '',
        });
        return;
      }
      const data = snap.data() as Record<string, unknown>;
      onChange({
        enabled: data.enabled === true,
        message: clampStr(data.message || DEFAULT_MAINTENANCE_MESSAGE, 240) || DEFAULT_MAINTENANCE_MESSAGE,
        updatedBy: clampStr(data.updatedBy || '', 128),
        updatedAt: tsToIso(data.updatedAt, ''),
      });
    },
    () => {
      // Fail open to normal app if /appConfig/maintenance rule has not yet been published
      onChange({
        enabled: false,
        message: DEFAULT_MAINTENANCE_MESSAGE,
        updatedBy: '',
        updatedAt: '',
      });
    }
  );
}

/**
 * Admin-only: toggles global 404 Maintenance Mode for all non-admin users.
 */
export async function updateMaintenanceModeCloud(params: {
  adminUid: string;
  enabled: boolean;
  message?: string;
}): Promise<{ enabled: boolean; message: string; updatedBy: string; updatedAt: string }> {
  const path = 'appConfig/maintenance';
  const cleanMsg = clampStr(params.message ?? DEFAULT_MAINTENANCE_MESSAGE, 240);
  try {
    await setDoc(doc(firestoreDb, 'appConfig', 'maintenance'), {
      enabled: Boolean(params.enabled),
      message: cleanMsg || DEFAULT_MAINTENANCE_MESSAGE,
      updatedBy: safeId(params.adminUid, 'admin'),
      updatedAt: serverTimestamp(),
    });
    return {
      enabled: Boolean(params.enabled),
      message: cleanMsg || DEFAULT_MAINTENANCE_MESSAGE,
      updatedBy: safeId(params.adminUid, 'admin'),
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'permission-denied') {
      throw new Error(
        'Firestore denied writing /appConfig/maintenance. Please publish the updated firestore.rules in Firebase Console → Security tab first.'
      );
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/**
 * Real-time listener for /users/{uid}/billing/subscription so Pro upgrades,
 * trial starts, webhook updates, and cancellations reflect instantaneously.
 */
export function subscribeBillingSubscriptionCloud(
  uid: string,
  onChange: (sub: UserBillingSubscription) => void
): () => void {
  const ref = doc(firestoreDb, 'users', uid, 'billing', 'subscription');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        // Avoid clobbering server-hydrated billing state when Firestore billing doc does not exist yet
        return;
      }
      const raw = snap.data() as Record<string, unknown>;
      const plan = raw.plan === 'pro' ? 'pro' : 'free';
      const status =
        raw.status === 'trialing' ||
        raw.status === 'active' ||
        raw.status === 'past_due' ||
        raw.status === 'canceled' ||
        raw.status === 'free'
          ? raw.status
          : plan === 'pro'
          ? 'active'
          : 'free';
      const billingCycle =
        raw.billingCycle === 'monthly' || raw.billingCycle === 'yearly'
          ? raw.billingCycle
          : null;
      const todayUtc = getTodayUtcDateString();
      const rawLastDate =
        typeof raw.lastMessageDate === 'string' && raw.lastMessageDate.length === 10
          ? raw.lastMessageDate
          : todayUtc;
      const dailyMessageCount =
        rawLastDate === todayUtc &&
        typeof raw.dailyMessageCount === 'number' &&
        Number.isFinite(raw.dailyMessageCount)
          ? Math.max(0, Math.floor(raw.dailyMessageCount))
          : 0;

      onChange({
        plan,
        status,
        billingCycle,
        subscriptionId:
          typeof raw.subscriptionId === 'string' && raw.subscriptionId
            ? raw.subscriptionId
            : null,
        customerId:
          typeof raw.customerId === 'string' && raw.customerId ? raw.customerId : null,
        promoCode:
          typeof raw.promoCode === 'string' && raw.promoCode ? raw.promoCode : null,
        hasUsedTrial: Boolean(raw.hasUsedTrial),
        cancelAtCycleEnd: Boolean(raw.cancelAtCycleEnd),
        trialEndsAt:
          typeof raw.trialEndsAt === 'string' && raw.trialEndsAt
            ? raw.trialEndsAt
            : tsToIso(raw.trialEndsAt, '') || null,
        currentPeriodEnd:
          typeof raw.currentPeriodEnd === 'string' && raw.currentPeriodEnd
            ? raw.currentPeriodEnd
            : tsToIso(raw.currentPeriodEnd, '') || null,
        graceUntil:
          typeof raw.graceUntil === 'string' && raw.graceUntil
            ? raw.graceUntil
            : tsToIso(raw.graceUntil, '') || null,
        dailyMessageCount,
        lastMessageDate: todayUtc,
        updatedAt: tsToIso(raw.updatedAt, new Date().toISOString()),
      });
    },
    (err) => {
      console.warn('[SIVAM] billing subscription listener warning:', err);
    }
  );
}
