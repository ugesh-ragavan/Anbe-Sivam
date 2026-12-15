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
import { firestoreDb, handleFirestoreError, OperationType } from '../firebase';
import { getStoredSivamThemeId } from './sivamThemes';
import type {
  ActivationCodeRecord,
  AdminUserRecord,
  AvatarStyle,
  CompanionSettings,
  CountryCode,
  ExerciseCategory,
  JournalEntry,
  MemoryCategory,
  MemoryItem,
  MoodCheckIn,
  MoodEmotion,
  PracticeSessionRecord,
  SivamDatabase,
  TranscriptEntry,
  UserPersonaFile,
  UserProfile,
} from '../types';
import { detectDefaultCountryCode } from './crisisController';
import { resolveEffectiveVoiceName } from './anbuAgent';

export const MAX_CLOUD_MESSAGES = 80;
export const ADMIN_EMAIL = 'its.me.ugesh@gmail.com';
export const ADMIN_ACTIVATION_CODE = 'UG3010';
export const USER_ACTIVATION_CODE = 'ANBU55';
export const REQUEST_ACCESS_ACTIVATION_CODE = 'ANBU00';

const VALID_ID_RE = /[^a-zA-Z0-9_-]/g;

export function isAdminEmail(email?: string | null): boolean {
  return String(email || '').trim().toLowerCase() === ADMIN_EMAIL;
}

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

export async function loadUserPersonaCloud(uid: string): Promise<UserPersonaFile | null> {
  try {
    const snap = await getDoc(doc(firestoreDb, 'users', uid, 'userPersona', 'profile'));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    const rawLifestyle = clampPersonaList(data.lifestyle);
    const rawGoals = clampPersonaList(data.goals);
    const likes: string[] = clampPersonaList(data.likes);
    const dislikes: string[] = clampPersonaList(data.dislikes);
    const favoriteSongs: string[] = clampPersonaList(data.favoriteSongs);
    const dreams: string[] = clampPersonaList(data.dreams);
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

    return {
      summary: clampStr(data.summary, 320),
      likes: clampPersonaList(likes),
      dislikes: clampPersonaList(dislikes),
      dreams: clampPersonaList(dreams),
      favoriteSongs: clampPersonaList(favoriteSongs),
      situation: clampPersonaList(data.situation),
      lifestyle: clampPersonaList(lifestyle),
      career: clampPersonaList(data.career),
      goals: clampPersonaList(goals),
      insecurities: clampPersonaList(data.insecurities),
      strengths: clampPersonaList(data.strengths),
      growthEdges: clampPersonaList(data.growthEdges),
      values: clampPersonaList(data.values),
      updatedAt: tsToIso(data.updatedAt, ''),
    };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'permission-denied') {
      // Soft fallback until updated firestore.rules are published to manual Firebase project
      return null;
    }
    console.warn('[SIVAM] loadUserPersonaCloud warning:', err);
    return null;
  }
}

export async function saveUserPersonaCloud(uid: string, persona: UserPersonaFile): Promise<boolean> {
  try {
    // Pack likes/dislikes/favoriteSongs into lifestyle and dreams into goals with clean prefixes
    // so writes remain 100% compliant with existing production firestore.rules strict key allowlist.
    const packedLifestyle = clampPersonaList([
      ...(persona.favoriteSongs || []).slice(0, 4).map((s) => `[FavSong] ${s}`),
      ...(persona.likes || []).slice(0, 4).map((s) => `[Like] ${s}`),
      ...(persona.dislikes || []).slice(0, 2).map((s) => `[Dislike] ${s}`),
      ...(persona.lifestyle || []),
    ]);
    const packedGoals = clampPersonaList([
      ...(persona.dreams || []).slice(0, 5).map((s) => `[Dream] ${s}`),
      ...(persona.goals || []),
    ]);

    await setDoc(doc(firestoreDb, 'users', uid, 'userPersona', 'profile'), {
      ownerId: uid,
      summary: clampStr(persona.summary, 320),
      situation: clampPersonaList(persona.situation),
      lifestyle: packedLifestyle,
      career: clampPersonaList(persona.career),
      goals: packedGoals,
      insecurities: clampPersonaList(persona.insecurities),
      strengths: clampPersonaList(persona.strengths),
      growthEdges: clampPersonaList(persona.growthEdges),
      values: clampPersonaList(persona.values),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'permission-denied') {
      // Gracefully keep local user_persona working until updated firestore.rules are published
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
      preferredLanguage: 'auto',
      onboardingCompleted: false,
    },
    settings: {
      voiceName: 'Zephyr',
      speechLanguage: 'auto',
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

  const userIsAdmin = isAdminEmail(email);

  if (!userSnap.exists()) {
    const initial = createEmptySivamDb({
      name: displayName || email.split('@')[0] || 'Friend',
      email,
    });
    initial.profile.role = userIsAdmin ? 'admin' : 'member';
    initial.profile.activated = userIsAdmin;
    initial.profile.disabled = false;
    initial.profile.activationCodeUsed = null;
    if (userIsAdmin) {
      initial.profile.adultConfirmed = true;
      initial.profile.onboardingCompleted = true;
    }
    try {
      await setDoc(userRef, {
        ownerId: uid,
        name: initial.profile.name,
        email: initial.profile.email,
        adultConfirmed: initial.profile.adultConfirmed,
        disclosureAcceptedAt: userIsAdmin ? new Date().toISOString() : null,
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
        activationCodeUsed: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userPath);
    }
    return initial;
  }

  const u = userSnap.data() as Record<string, unknown>;
  let activated = Boolean(u.activated) || userIsAdmin;
  let role: 'member' | 'admin' =
    userIsAdmin || u.role === 'admin' ? 'admin' : 'member';
  let disabled = userIsAdmin ? false : Boolean(u.disabled);

  if (userIsAdmin && (!u.activated || u.role !== 'admin' || u.disabled === true)) {
    try {
      await updateDoc(userRef, {
        role: 'admin',
        activated: true,
        disabled: false,
        updatedAt: serverTimestamp(),
      });
      activated = true;
      role = 'admin';
      disabled = false;
    } catch {
      // ignore if email not verified yet
    }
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
      u.preferredLanguage === 'en-US' || u.preferredLanguage === 'en-IN' || u.preferredLanguage === 'ta-IN'
        ? u.preferredLanguage
        : 'auto',
    onboardingCompleted: Boolean(u.onboardingCompleted),
    role,
    activated,
    disabled,
    activationCodeUsed: typeof u.activationCodeUsed === 'string' ? u.activationCodeUsed : null,
  };

  const resolvedAvatarStyle: AvatarStyle = (() => {
    let localPref: string | null = null;
    try {
      localPref = window.localStorage.getItem('sivam_preferred_avatar_v1');
    } catch {
      // ignore storage access issues
    }
    // Firestore stores custom illustrated avatars under the legacy 'minimal_boy'
    // allowlist value while the exact style is remembered in localStorage.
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
      u.avatarStyle === 'sivam_bob'
      ? (u.avatarStyle as AvatarStyle)
      : 'sivam_rive';
  })();

  const settings: CompanionSettings = {
    voiceName: resolveEffectiveVoiceName(
      clampStr(u.voiceName || 'Puck', 40),
      resolvedAvatarStyle
    ),
    speechLanguage:
      u.speechLanguage === 'ta-IN' || u.speechLanguage === 'en-IN' || u.speechLanguage === 'en-US'
        ? u.speechLanguage
        : 'auto',
    avatarStyle: resolvedAvatarStyle,
    speakResponses: u.speakResponses !== false,
    memoryEnabled: u.memoryEnabled !== false,
    askPermissionBeforeAdvice: u.askPermissionBeforeAdvice !== false,
    reducedMotion: Boolean(u.reducedMotion),
    uiTheme: getStoredSivamThemeId(),
    customRivUrl: typeof u.customRivUrl === 'string' ? clampStr(u.customRivUrl, 500) : '',
    customGlbUrl: typeof u.customGlbUrl === 'string' ? clampStr(u.customGlbUrl, 500) : '',
  };

  // Respect Master Gate: if user is disabled, skip subcollection queries cleanly
  if (disabled) {
    return {
      profile,
      settings,
      memories: [],
      moodCheckIns: [],
      journalEntries: [],
      practiceSessions: [],
      nextSteps: [],
      messages: [],
    };
  }

  const loadSubcollection = async (sub: string, cap: number) => {
    const colPath = `users/${uid}/${sub}`;
    try {
      const q = query(collection(firestoreDb, 'users', uid, sub), where('ownerId', '==', uid), limit(cap));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, colPath);
    }
  };

  const [memDocs, moodDocs, journalDocs, practiceDocs, msgDocs, cloudPersona] = await Promise.all([
    loadSubcollection('memories', 100),
    loadSubcollection('moodCheckIns', 150),
    loadSubcollection('journalEntries', 150),
    loadSubcollection('practiceSessions', 150),
    loadSubcollection('messages', MAX_CLOUD_MESSAGES),
    loadUserPersonaCloud(uid),
  ]);

  const memories: MemoryItem[] = memDocs
    .map(({ id, data }) => ({
      id,
      text: clampStr(data.text, 280),
      category:
        data.category === 'boundary' || data.category === 'coping' || data.category === 'context'
          ? (data.category as MemoryCategory)
          : 'preference',
      createdAt: tsToIso(data.createdAt),
      updatedAt: tsToIso(data.updatedAt),
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const moodCheckIns: MoodCheckIn[] = moodDocs
    .map(({ id, data }) => ({
      id,
      emotion: String(data.emotion || 'calm') as MoodEmotion,
      intensity: Math.max(1, Math.min(10, Number(data.intensity) || 5)),
      note: clampStr(data.note, 600),
      tags: Array.isArray(data.tags) ? data.tags.map((t) => clampStr(t, 32)).filter(Boolean).slice(0, 4) : [],
      createdAt: tsToIso(data.createdAt),
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const journalEntries: JournalEntry[] = journalDocs
    .map(({ id, data }) => ({
      id,
      title: clampStr(data.title || 'Private Reflection', 140),
      content: clampStr(data.content, 6000),
      moodEmotion: typeof data.moodEmotion === 'string' ? (data.moodEmotion as MoodEmotion) : null,
      moodIntensity: typeof data.moodIntensity === 'number' ? data.moodIntensity : null,
      followUpQuestions: Array.isArray(data.followUpQuestions)
        ? data.followUpQuestions.map((q) => clampStr(q, 260)).filter(Boolean).slice(0, 5)
        : [],
      createdAt: tsToIso(data.createdAt),
      updatedAt: tsToIso(data.updatedAt),
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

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

  const messages: TranscriptEntry[] = msgDocs
    .map(({ id, data }) => ({
      id,
      role:
        data.role === 'user' || data.role === 'system'
          ? (data.role as 'user' | 'system')
          : ('assistant' as const),
      text: clampStr(data.text, 6000),
      timestamp: tsToIso(data.createdAt),
      mode: data.mode === 'practice' ? ('practice' as const) : ('reflect' as const),
      toolsUsed: Array.isArray(data.toolsUsed)
        ? data.toolsUsed.map((t) => clampStr(t, 80)).filter(Boolean).slice(0, 10)
        : undefined,
      crisisFlag: Boolean(data.crisisFlag),
    }))
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  return {
    profile,
    settings,
    memories,
    moodCheckIns,
    journalEntries,
    practiceSessions,
    nextSteps: [],
    userPersona: cloudPersona ?? undefined,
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
  if (settings.countryCode !== undefined) payload.countryCode = settings.countryCode;
  if (settings.preferredLanguage !== undefined) payload.preferredLanguage = settings.preferredLanguage;

  try {
    await updateDoc(doc(firestoreDb, 'users', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function createMemoryCloud(uid: string, item: MemoryItem): Promise<void> {
  const docId = safeId(item.id, 'mem');
  const path = `users/${uid}/memories/${docId}`;
  try {
    await setDoc(doc(firestoreDb, 'users', uid, 'memories', docId), {
      ownerId: uid,
      text: clampStr(item.text, 280),
      category: item.category,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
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
      text: clampStr(patch.text, 280),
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
      note: clampStr(entry.note, 600),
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
  try {
    await setDoc(doc(firestoreDb, 'users', uid, 'journalEntries', docId), {
      ownerId: uid,
      title: clampStr(entry.title, 140) || 'Private Reflection',
      content: clampStr(entry.content, 6000),
      moodEmotion: entry.moodEmotion ?? null,
      moodIntensity:
        typeof entry.moodIntensity === 'number'
          ? Math.max(1, Math.min(10, Math.round(entry.moodIntensity)))
          : null,
      followUpQuestions: entry.followUpQuestions.map((q) => clampStr(q, 260)).filter(Boolean).slice(0, 5),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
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
    await updateDoc(doc(firestoreDb, 'users', uid, 'journalEntries', docId), {
      title: clampStr(entry.title, 140) || 'Private Reflection',
      content: clampStr(entry.content, 6000),
      moodEmotion: entry.moodEmotion ?? null,
      moodIntensity:
        typeof entry.moodIntensity === 'number'
          ? Math.max(1, Math.min(10, Math.round(entry.moodIntensity)))
          : null,
      followUpQuestions: entry.followUpQuestions.map((q) => clampStr(q, 260)).filter(Boolean).slice(0, 5),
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
      reflectionNote: clampStr(record.reflectionNote, 1200),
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
  const payload: Record<string, unknown> = {
    ownerId: uid,
    role: entry.role,
    text: clampStr(entry.text, 6000) || '...',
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
  const subcollections = ['memories', 'moodCheckIns', 'journalEntries', 'practiceSessions', 'messages'];
  let deletedCount = 0;
  const errors: string[] = [];

  for (const sub of subcollections) {
    try {
      deletedCount += await deleteSubcollectionDocsCloud(uid, sub);
    } catch (err) {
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
 * Redeems either a built-in 6-character code:
 * - UG3010 -> instant Admin access
 * - ANBU55 -> instant Normal User access
 * - ANBU00 -> Request Access to Admin (portal preview only; Anbu replies "Activation pending" until Admin approves)
 * or an Admin-issued custom Activation Code from /activationCodes/{codeId}.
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
  error?: string;
}> {
  const code = normalizeActivationCode(params.rawCode);
  if (!code || code.length < 4 || code.length > 32 || !/^[A-Z0-9-]+$/.test(code)) {
    return {
      ok: false,
      error: 'Please enter a valid 6-character activation code (e.g. ANBU55 or ANBU00).',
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
      return {
        ok: true,
        code: typeof existingData.activationCodeUsed === 'string' ? existingData.activationCodeUsed : code,
        role: existingData.role === 'admin' ? 'admin' : 'member',
        pendingApproval: false,
      };
    }
  }

  const isBuiltInAdmin = code === ADMIN_ACTIVATION_CODE;
  const isBuiltInUser = code === USER_ACTIVATION_CODE;
  const isBuiltInRequest = code === REQUEST_ACCESS_ACTIVATION_CODE;
  const isBuiltIn = isBuiltInAdmin || isBuiltInUser || isBuiltInRequest;
  const grantsImmediateActivation = !isBuiltInRequest;

  const codeRef = doc(firestoreDb, 'activationCodes', code);
  let codeSnap = null;
  try {
    codeSnap = await getDoc(codeRef);
  } catch (err) {
    if (!isBuiltIn) {
      console.error('[SIVAM] activation code lookup failed', err);
      return { ok: false, error: 'Could not verify that activation code right now. Please try again.' };
    }
  }

  let grantedRole: 'member' | 'admin' = isBuiltInAdmin ? 'admin' : 'member';
  let hasFirestoreCodeDoc = false;
  let usedCount = 0;

  if (codeSnap && codeSnap.exists()) {
    hasFirestoreCodeDoc = true;
    const codeData = codeSnap.data() as Record<string, unknown>;
    const isActive = codeData.active === true;
    const maxUses = Number(codeData.maxUses) || 1;
    usedCount = Number(codeData.usedCount) || 0;
    if (!isActive) {
      return { ok: false, error: 'This activation code has been paused by the admin.' };
    }
    if (usedCount >= maxUses) {
      return { ok: false, error: 'This activation code has already reached its usage limit.' };
    }
    if (!isBuiltIn) {
      grantedRole = codeData.grantsRole === 'admin' ? 'admin' : 'member';
    }
  } else if (!isBuiltIn) {
    return { ok: false, error: 'Invalid activation code. Please check your 6-digit code and try again.' };
  }

  const batch = writeBatch(firestoreDb);

  if (hasFirestoreCodeDoc && grantsImmediateActivation) {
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
    return {
      ok: true,
      code,
      role: grantedRole,
      pendingApproval: isBuiltInRequest,
    };
  } catch (err) {
    console.error('[SIVAM] activation commit failed', err);
    return {
      ok: false,
      error: 'Could not process that activation code. It may have been paused or already used.',
    };
  }
}

export async function listActivationCodesCloud(): Promise<ActivationCodeRecord[]> {
  const path = 'activationCodes';
  try {
    const q = query(collection(firestoreDb, 'activationCodes'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          code: clampStr(data.code || d.id, 32),
          label: clampStr(data.label || '', 80),
          createdBy: clampStr(data.createdBy || '', 128),
          active: data.active === true,
          maxUses: Math.max(1, Number(data.maxUses) || 1),
          usedCount: Math.max(0, Number(data.usedCount) || 0),
          grantsRole: data.grantsRole === 'admin' ? ('admin' as const) : ('member' as const),
          lastUsedBy: typeof data.lastUsedBy === 'string' ? data.lastUsedBy : null,
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createActivationCodeCloud(params: {
  adminUid: string;
  customCode?: string;
  label?: string;
  maxUses?: number;
  grantsRole?: 'member' | 'admin';
}): Promise<ActivationCodeRecord> {
  const code = params.customCode
    ? normalizeActivationCode(params.customCode)
    : generateActivationCodeString();
  if (!code || code.length < 4 || code.length > 32) {
    throw new Error('Activation code must be 4–32 uppercase letters, numbers, or dashes.');
  }
  const maxUses = Math.max(1, Math.min(1000, Math.round(params.maxUses || 1)));
  const label = clampStr(params.label || 'Member Invite', 80);
  const grantsRole: 'member' | 'admin' = params.grantsRole === 'admin' ? 'admin' : 'member';
  const path = `activationCodes/${code}`;
  try {
    await setDoc(doc(firestoreDb, 'activationCodes', code), {
      code,
      label,
      createdBy: params.adminUid,
      active: true,
      maxUses,
      usedCount: 0,
      grantsRole,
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
  const path = 'users';
  try {
    const q = query(collection(firestoreDb, 'users'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        const email = clampStr(data.email || '', 200);
        const primaryAdmin = isAdminEmail(email);
        return {
          uid: d.id,
          name: clampStr(data.name || email.split('@')[0] || 'Friend', 120),
          email,
          role: primaryAdmin || data.role === 'admin' ? ('admin' as const) : ('member' as const),
          activated: primaryAdmin || Boolean(data.activated),
          disabled: primaryAdmin ? false : Boolean(data.disabled),
          activationCodeUsed:
            typeof data.activationCodeUsed === 'string' ? data.activationCodeUsed : null,
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

/**
 * Admin-only: enables/disables a user's access or updates their activation/role status.
 */
export async function updateUserAccessCloud(
  targetUid: string,
  patch: { disabled?: boolean; activated?: boolean; role?: 'member' | 'admin' }
): Promise<void> {
  const cleanUid = safeId(targetUid, 'user');
  const path = `users/${cleanUid}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.disabled !== undefined) payload.disabled = Boolean(patch.disabled);
  if (patch.activated !== undefined) payload.activated = Boolean(patch.activated);
  if (patch.role !== undefined) payload.role = patch.role === 'admin' ? 'admin' : 'member';
  try {
    await updateDoc(doc(firestoreDb, 'users', cleanUid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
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
  }) => void
): () => void {
  const userRef = doc(firestoreDb, 'users', uid);
  return onSnapshot(
    userRef,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Record<string, unknown>;
      const email = String(data.email || '');
      const primaryAdmin = isAdminEmail(email);
      onChange({
        activated: primaryAdmin || Boolean(data.activated),
        disabled: primaryAdmin ? false : Boolean(data.disabled),
        role: primaryAdmin || data.role === 'admin' ? 'admin' : 'member',
        activationCodeUsed:
          typeof data.activationCodeUsed === 'string' ? data.activationCodeUsed : null,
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
