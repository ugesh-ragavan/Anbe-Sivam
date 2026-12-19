import type {
  CheckInSchedule,
  CompanionSettings,
  DailyAnchor,
  DailyTrackerEntry,
  LifePillar,
  MicroLogEntry,
  PersonaCalibration,
  ResilienceReceipt,
  SivamDatabase,
  SongMoodAffinity,
  UserPersonaFile,
  UserPersonaSection,
} from '../types';
import { createEmptySivamDb } from './sivamFirestore';
import {
  DEFAULT_CHECKIN_SCHEDULE,
  DEFAULT_CORE_PILLARS,
  DEFAULT_DAILY_ANCHORS,
  DEFAULT_PERSONA_CALIBRATION,
  INITIAL_RESILIENCE_RECEIPTS,
  INITIAL_RHYTHM_TASKS,
  normalizePillarId,
  resolveEffectiveVoiceName,
} from './anbuAgent';
import {
  DEFAULT_KID_MODE_CONFIG,
  normalizeKidModeConfig,
} from './kidMode';
import {
  decryptJsonWithKey,
  encryptJsonWithKey,
  isEncryptedEnvelope,
  sivamVault,
} from './cryptoVault';

const LOCAL_STORAGE_KEY = 'sivam_local_workspace_v1';
const AVATAR_RIVE_MIGRATED_KEY = 'sivam_avatar_rive_default_v1';

export interface EncryptedLocalWorkspacePayload {
  __encryptedVault: true;
  version: 1;
  profile: SivamDatabase['profile'];
  settings: SivamDatabase['settings'];
  vaultMeta?: SivamDatabase['vaultMeta'];
  sealed: string; // enc:v1:... AES-256-GCM ciphertext of sensitive personal reflections & history
}

interface SensitiveLocalSlice {
  memories: SivamDatabase['memories'];
  moodCheckIns: SivamDatabase['moodCheckIns'];
  journalEntries: SivamDatabase['journalEntries'];
  practiceSessions: SivamDatabase['practiceSessions'];
  nextSteps: SivamDatabase['nextSteps'];
  userPersona: SivamDatabase['userPersona'];
  pillars: SivamDatabase['pillars'];
  rhythmTasks: SivamDatabase['rhythmTasks'];
  dailyAnchors: SivamDatabase['dailyAnchors'];
  resilienceReceipts: SivamDatabase['resilienceReceipts'];
  pillarFocuses: SivamDatabase['pillarFocuses'];
  microLogs: MicroLogEntry[];
  dailyTrackers: Record<string, DailyTrackerEntry>;
  songAffinities: SongMoodAffinity[];
  messages: SivamDatabase['messages'];
}

export const USER_PERSONA_SECTIONS: UserPersonaSection[] = [
  'likes',
  'dislikes',
  'dreams',
  'favoriteSongs',
  'situation',
  'lifestyle',
  'career',
  'goals',
  'insecurities',
  'strengths',
  'growthEdges',
  'values',
  'keyPeople',
  'recentContext',
];

export function createEmptyUserPersona(): UserPersonaFile {
  return {
    summary: '',
    likes: [],
    dislikes: [],
    dreams: [],
    favoriteSongs: [],
    situation: [],
    lifestyle: [],
    career: [],
    goals: [],
    insecurities: [],
    strengths: [],
    growthEdges: [],
    values: [],
    health: {
      sleepRhythm: '',
      waterTarget: '',
      dietaryPrefs: '',
      energyPatterns: '',
    },
    tastes: {
      foods: [],
      music: [],
      movies: [],
      hobbies: [],
      commStyle: '',
      petPeeves: [],
    },
    keyPeople: [],
    recentContext: [],
    updatedAt: '',
  };
}

function sanitizePersonaList(raw: unknown, maxItems = 12, maxLen = 180): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = String(item ?? '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

function sanitizeShortField(raw: unknown, maxLen = 120): string {
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, maxLen) : '';
}

export function normalizeUserPersona(raw?: Partial<UserPersonaFile> | null): UserPersonaFile {
  const base = createEmptyUserPersona();
  if (!raw || typeof raw !== 'object') return base;
  const rawHealth = (raw.health && typeof raw.health === 'object' ? raw.health : {}) as Record<string, unknown>;
  const rawTastes = (raw.tastes && typeof raw.tastes === 'object' ? raw.tastes : {}) as Record<string, unknown>;
  return {
    summary: sanitizeShortField(raw.summary, 280),
    likes: sanitizePersonaList(raw.likes),
    dislikes: sanitizePersonaList(raw.dislikes),
    dreams: sanitizePersonaList(raw.dreams),
    favoriteSongs: sanitizePersonaList(raw.favoriteSongs),
    situation: sanitizePersonaList(raw.situation),
    lifestyle: sanitizePersonaList(raw.lifestyle),
    career: sanitizePersonaList(raw.career),
    goals: sanitizePersonaList(raw.goals, 8, 120),
    insecurities: sanitizePersonaList(raw.insecurities),
    strengths: sanitizePersonaList(raw.strengths),
    growthEdges: sanitizePersonaList(raw.growthEdges),
    values: sanitizePersonaList(raw.values),
    health: {
      sleepRhythm: sanitizeShortField(rawHealth.sleepRhythm, 120),
      waterTarget: sanitizeShortField(rawHealth.waterTarget, 80),
      dietaryPrefs: sanitizeShortField(rawHealth.dietaryPrefs, 120),
      energyPatterns: sanitizeShortField(rawHealth.energyPatterns, 120),
    },
    tastes: {
      foods: sanitizePersonaList(rawTastes.foods, 8, 80),
      music: sanitizePersonaList(rawTastes.music, 8, 80),
      movies: sanitizePersonaList(rawTastes.movies, 8, 80),
      hobbies: sanitizePersonaList(rawTastes.hobbies, 8, 80),
      commStyle: sanitizeShortField(rawTastes.commStyle, 100),
      petPeeves: sanitizePersonaList(rawTastes.petPeeves, 8, 80),
    },
    keyPeople: sanitizePersonaList(raw.keyPeople, 6, 100),
    recentContext: sanitizePersonaList(raw.recentContext, 5, 140),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt.slice(0, 40) : '',
  };
}

export function hasUserPersonaContent(persona?: UserPersonaFile | null): boolean {
  if (!persona) return false;
  if (persona.summary.trim()) return true;
  if (USER_PERSONA_SECTIONS.some((sec) => (persona[sec] || []).length > 0)) return true;
  if (persona.health) {
    const h = persona.health;
    if (h.sleepRhythm || h.waterTarget || h.dietaryPrefs || h.energyPatterns) return true;
  }
  if (persona.tastes) {
    const t = persona.tastes;
    if (
      t.commStyle ||
      t.foods.length > 0 ||
      t.music.length > 0 ||
      t.movies.length > 0 ||
      t.hobbies.length > 0 ||
      t.petPeeves.length > 0
    ) {
      return true;
    }
  }
  return false;
}

export function mergeCorePillars(existing?: LifePillar[]): LifePillar[] {
  const list = Array.isArray(existing) ? existing : [];
  const byId = new Map<string, LifePillar>();
  for (const core of DEFAULT_CORE_PILLARS) {
    byId.set(core.id, { ...core, goals: [...core.goals], focusAreas: [...core.focusAreas] });
  }
  for (const item of list) {
    if (!item || !item.id) continue;
    const normId = normalizePillarId(item.id);
    const existingCore = byId.get(normId);
    if (existingCore) {
      byId.set(normId, {
        ...existingCore,
        ...item,
        id: existingCore.id,
        name: existingCore.name,
        isCore: true,
        archived: false,
        goals: Array.isArray(item.goals) ? item.goals : existingCore.goals,
        focusAreas:
          Array.isArray(item.focusAreas) && item.focusAreas.length > 0
            ? item.focusAreas
            : existingCore.focusAreas,
      });
    } else {
      byId.set(item.id, {
        ...item,
        isCore: false,
        goals: Array.isArray(item.goals) ? item.goals : [],
        focusAreas: Array.isArray(item.focusAreas) ? item.focusAreas : [],
      });
    }
  }
  return Array.from(byId.values());
}

function buildDefaultWorkspace(): SivamDatabase {
  const fallback = createEmptySivamDb({ name: '', email: '' });
  fallback.profile.adultConfirmed = true;
  fallback.profile.onboardingCompleted = true;
  fallback.settings.themePreference = 'dark';
  fallback.settings.conversationMode = 'ta';
  fallback.settings.speechLanguage = 'ta-IN';
  fallback.settings.micLanguage = 'ta-IN';
  fallback.settings.micInputMode = 'auto';
  fallback.settings.voiceRate = 1.0;
  fallback.settings.voicePitch = 1.0;
  fallback.settings.personaCalibration = { ...DEFAULT_PERSONA_CALIBRATION };
  fallback.settings.checkInSchedule = { ...DEFAULT_CHECKIN_SCHEDULE };
  fallback.settings.trustedContacts = [];
  fallback.settings.kidMode = { ...DEFAULT_KID_MODE_CONFIG };
  fallback.pillars = mergeCorePillars();
  fallback.rhythmTasks = INITIAL_RHYTHM_TASKS;
  fallback.dailyAnchors = DEFAULT_DAILY_ANCHORS;
  fallback.resilienceReceipts = INITIAL_RESILIENCE_RECEIPTS;
  fallback.pillarFocuses = [];
  fallback.microLogs = [];
  fallback.dailyTrackers = {};
  fallback.songAffinities = [];
  fallback.userPersona = createEmptyUserPersona();
  fallback.vaultMeta = null;
  return fallback;
}

function normalizeParsedDb(parsed: Partial<SivamDatabase>, fallback: SivamDatabase): SivamDatabase {
  const parsedConvMode = parsed.settings?.conversationMode;
  const parsedSpeechLang = parsed.settings?.speechLanguage;
  const mergedSettings: CompanionSettings = {
    ...fallback.settings,
    ...(parsed.settings || {}),
    conversationMode:
      parsedConvMode ||
      (parsedSpeechLang === 'en-IN' || parsedSpeechLang === 'en-US' ? 'en' : 'ta'),
    speechLanguage: (
      parsedSpeechLang === 'en-IN' || parsedSpeechLang === 'en-US' || parsedSpeechLang === 'ta-IN'
        ? parsedSpeechLang
        : parsedConvMode === 'auto' || parsedConvMode === 'tanglish'
        ? 'auto'
        : 'ta-IN'
    ) as CompanionSettings['speechLanguage'],
    personaCalibration: {
      ...DEFAULT_PERSONA_CALIBRATION,
      ...(parsed.settings?.personaCalibration || {}),
    } as PersonaCalibration,
    checkInSchedule: {
      ...DEFAULT_CHECKIN_SCHEDULE,
      ...(parsed.settings?.checkInSchedule || {}),
    } as CheckInSchedule,
    trustedContacts: Array.isArray(parsed.settings?.trustedContacts)
      ? parsed.settings!.trustedContacts
      : [],
    kidMode: normalizeKidModeConfig(parsed.settings?.kidMode),
  };

  if (typeof window !== 'undefined' && !window.localStorage.getItem(AVATAR_RIVE_MIGRATED_KEY)) {
    mergedSettings.avatarStyle = 'sivam_rive';
    window.localStorage.setItem(AVATAR_RIVE_MIGRATED_KEY, '1');
  }
  if (String(mergedSettings.avatarStyle || '').startsWith('sivam_female_')) {
    mergedSettings.avatarStyle = 'sivam_rive';
  }
  mergedSettings.voiceName = resolveEffectiveVoiceName(
    mergedSettings.voiceName,
    mergedSettings.avatarStyle
  );

  const migratedTasks = (
    Array.isArray(parsed.rhythmTasks) ? parsed.rhythmTasks : INITIAL_RHYTHM_TASKS
  ).map((t) => ({
    ...t,
    pillar: normalizePillarId(t.pillar),
    queueStatus: t.queueStatus || 'approved',
    reminderTone: t.reminderTone || 'mom_care',
    scheduledDay: t.scheduledDay || 'today',
    snoozeCount: typeof t.snoozeCount === 'number' ? t.snoozeCount : 0,
  }));

  const pillars = mergeCorePillars(parsed.pillars);
  const legacyFocuses = Array.isArray(parsed.pillarFocuses) ? parsed.pillarFocuses : [];
  for (const f of legacyFocuses) {
    const target = pillars.find((p) => p.id === normalizePillarId(f.pillar));
    if (target && !target.goals.some((g) => g.id === f.id || g.title === f.focus)) {
      target.goals.unshift({
        id: f.id,
        title: f.focus,
        completed: false,
        source: f.source,
        createdAt: f.createdAt,
      });
    }
  }

  const anchors: DailyAnchor[] = Array.isArray(parsed.dailyAnchors)
    ? parsed.dailyAnchors.map((a) => ({
        ...a,
        pillar: normalizePillarId(a.pillar),
        completedDates: Array.isArray(a.completedDates) ? a.completedDates : [],
      }))
    : DEFAULT_DAILY_ANCHORS;

  const receipts: ResilienceReceipt[] = Array.isArray(parsed.resilienceReceipts)
    ? parsed.resilienceReceipts.map((r) => ({
        ...r,
        pillar: normalizePillarId(r.pillar),
      }))
    : INITIAL_RESILIENCE_RECEIPTS;

  return {
    profile: {
      ...fallback.profile,
      ...(parsed.profile || {}),
      adultConfirmed: true,
      onboardingCompleted: true,
    },
    settings: mergedSettings,
    memories: Array.isArray(parsed.memories) ? parsed.memories : [],
    moodCheckIns: Array.isArray(parsed.moodCheckIns) ? parsed.moodCheckIns : [],
    journalEntries: Array.isArray(parsed.journalEntries) ? parsed.journalEntries : [],
    practiceSessions: Array.isArray(parsed.practiceSessions) ? parsed.practiceSessions : [],
    nextSteps: Array.isArray(parsed.nextSteps) ? parsed.nextSteps : [],
    userPersona: normalizeUserPersona(parsed.userPersona),
    pillars,
    rhythmTasks: migratedTasks,
    dailyAnchors: anchors,
    resilienceReceipts: receipts,
    pillarFocuses: legacyFocuses,
    microLogs: Array.isArray(parsed.microLogs) ? parsed.microLogs : [],
    dailyTrackers:
      parsed.dailyTrackers && typeof parsed.dailyTrackers === 'object' && !Array.isArray(parsed.dailyTrackers)
        ? parsed.dailyTrackers
        : {},
    songAffinities: Array.isArray(parsed.songAffinities) ? parsed.songAffinities : [],
    vaultMeta: parsed.vaultMeta ?? null,
    messages: Array.isArray(parsed.messages) ? parsed.messages.slice(-80) : [],
  };
}

/**
 * Synchronous initial workspace read used during React first paint.
 * If localStorage holds an encrypted AES-GCM vault (`__encryptedVault: true`),
 * sensitive slices start blank/locked until `loadLocalSivamWorkspaceAsync` decrypts them in RAM.
 */
export function loadLocalSivamWorkspace(): SivamDatabase {
  const fallback = buildDefaultWorkspace();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SivamDatabase> & Partial<EncryptedLocalWorkspacePayload>;
    if (parsed && parsed.__encryptedVault === true) {
      return normalizeParsedDb(
        {
          profile: parsed.profile,
          settings: parsed.settings,
          vaultMeta: parsed.vaultMeta ?? null,
          pillars: createBlankCorePillars(),
          rhythmTasks: [],
          resilienceReceipts: [],
          memories: [],
          journalEntries: [],
          moodCheckIns: [],
          microLogs: [],
          dailyTrackers: {},
          songAffinities: [],
          messages: [],
        },
        fallback
      );
    }
    return normalizeParsedDb(parsed, fallback);
  } catch {
    return fallback;
  }
}

/**
 * Async encrypted workspace loader:
 * Initializes the user's non-extractable Web Crypto key (or leaves locked if passphrase is required),
 * decrypts `__encryptedVault` payload in memory, and auto-migrates any legacy plaintext localStorage to AES-GCM.
 */
export async function loadLocalSivamWorkspaceAsync(
  uid = 'local_workspace',
  keyOverride?: CryptoKey | null
): Promise<{ db: SivamDatabase; locked: boolean }> {
  const fallback = buildDefaultWorkspace();
  if (typeof window === 'undefined') return { db: fallback, locked: false };
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      await sivamVault.initForUser(uid);
      return { db: fallback, locked: false };
    }
    const parsed = JSON.parse(raw) as Partial<SivamDatabase> & Partial<EncryptedLocalWorkspacePayload>;
    if (parsed && parsed.__encryptedVault === true && isEncryptedEnvelope(parsed.sealed)) {
      const initRes = keyOverride
        ? { unlocked: true, needsPassphrase: false, meta: parsed.vaultMeta ?? null }
        : await sivamVault.initForUser(uid, parsed.vaultMeta ?? null);
      const activeKey = keyOverride ?? sivamVault.getActiveKey();
      if (!activeKey) {
        return {
          db: normalizeParsedDb(
            {
              profile: parsed.profile,
              settings: parsed.settings,
              vaultMeta: parsed.vaultMeta ?? initRes.meta ?? null,
              pillars: createBlankCorePillars(),
              rhythmTasks: [],
              resilienceReceipts: [],
            },
            fallback
          ),
          locked: true,
        };
      }
      const decryptedSlice = await decryptJsonWithKey<SensitiveLocalSlice>(parsed.sealed, activeKey);
      return {
        db: normalizeParsedDb(
          {
            profile: parsed.profile,
            settings: parsed.settings,
            vaultMeta: parsed.vaultMeta ?? initRes.meta ?? null,
            ...decryptedSlice,
          },
          fallback
        ),
        locked: false,
      };
    }

    // Legacy plaintext localStorage found -> initialize vault and upgrade immediately to AES-256-GCM
    const plainDb = normalizeParsedDb(parsed, fallback);
    await sivamVault.initForUser(uid, plainDb.vaultMeta ?? null);
    if (sivamVault.isUnlocked()) {
      await saveLocalSivamWorkspaceAsync(plainDb);
    }
    return { db: plainDb, locked: false };
  } catch {
    return { db: fallback, locked: false };
  }
}

let writeSequence = 0;
let writeQueue: Promise<void> = Promise.resolve();

function buildSanitizedSensitiveSlice(db: SivamDatabase): SensitiveLocalSlice {
  return {
    memories: Array.isArray(db.memories) ? db.memories : [],
    moodCheckIns: Array.isArray(db.moodCheckIns) ? db.moodCheckIns : [],
    journalEntries: Array.isArray(db.journalEntries) ? db.journalEntries : [],
    practiceSessions: Array.isArray(db.practiceSessions) ? db.practiceSessions : [],
    nextSteps: Array.isArray(db.nextSteps) ? db.nextSteps : [],
    userPersona: db.userPersona ?? createEmptyUserPersona(),
    pillars: Array.isArray(db.pillars) ? db.pillars : createBlankCorePillars(),
    rhythmTasks: Array.isArray(db.rhythmTasks) ? db.rhythmTasks : [],
    dailyAnchors: Array.isArray(db.dailyAnchors) ? db.dailyAnchors : DEFAULT_DAILY_ANCHORS,
    resilienceReceipts: Array.isArray(db.resilienceReceipts) ? db.resilienceReceipts : [],
    pillarFocuses: Array.isArray(db.pillarFocuses) ? db.pillarFocuses : [],
    microLogs: Array.isArray(db.microLogs) ? db.microLogs : [],
    dailyTrackers: db.dailyTrackers && typeof db.dailyTrackers === 'object' ? db.dailyTrackers : {},
    songAffinities: Array.isArray(db.songAffinities) ? db.songAffinities : [],
    messages: Array.isArray(db.messages)
      ? db.messages.slice(-80).map((m) => {
          if (!m.imagePreviewUrl) return m;
          const { imagePreviewUrl: _stripped, ...rest } = m;
          return rest;
        })
      : [],
  };
}

export async function saveLocalSivamWorkspaceAsync(
  db: SivamDatabase,
  keyOverride?: CryptoKey | null
): Promise<void> {
  if (typeof window === 'undefined') return;
  const activeKey = keyOverride ?? sivamVault.getActiveKey();
  if (!activeKey) {
    // Do NOT overwrite an existing encrypted vault with unencrypted/locked placeholder data
    const existingRaw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (existingRaw) {
      try {
        const parsed = JSON.parse(existingRaw) as Partial<EncryptedLocalWorkspacePayload>;
        if (parsed.__encryptedVault === true && isEncryptedEnvelope(parsed.sealed)) {
          return;
        }
      } catch {
        // ignore
      }
    }
    // Wait briefly for auto vault initialization so plaintext sensitive entries never touch disk
    const uid = sivamVault.getActiveUid() || 'local_workspace';
    const initRes = await sivamVault.initForUser(uid, db.vaultMeta ?? null);
    if (!initRes.unlocked) return;
  }

  const finalKey = keyOverride ?? sivamVault.getActiveKey();
  if (!finalKey) return;

  const sensitiveSlice = buildSanitizedSensitiveSlice(db);
  const sealed = await encryptJsonWithKey(sensitiveSlice, finalKey);
  const envelope: EncryptedLocalWorkspacePayload = {
    __encryptedVault: true,
    version: 1,
    profile: db.profile,
    settings: db.settings,
    vaultMeta: sivamVault.getMeta() ?? db.vaultMeta ?? null,
    sealed,
  };
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(envelope));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function saveLocalSivamWorkspace(db: SivamDatabase): void {
  if (typeof window === 'undefined') return;
  const seq = ++writeSequence;
  writeQueue = writeQueue
    .then(async () => {
      if (seq !== writeSequence) return;
      await saveLocalSivamWorkspaceAsync(db);
    })
    .catch(() => {
      // ignore background encryption queue errors
    });
}

export function createBlankCorePillars(): LifePillar[] {
  return DEFAULT_CORE_PILLARS.map((core) => ({
    ...core,
    goals: [],
    focusAreas: [...core.focusAreas],
    archived: false,
    isCore: true,
  }));
}

export function clearLocalSivamEntries(current: SivamDatabase): SivamDatabase {
  const cleared: SivamDatabase = {
    ...current,
    memories: [],
    moodCheckIns: [],
    journalEntries: [],
    practiceSessions: [],
    nextSteps: [],
    userPersona: createEmptyUserPersona(),
    pillars: createBlankCorePillars(),
    rhythmTasks: [],
    dailyAnchors: DEFAULT_DAILY_ANCHORS.map((a) => ({ ...a, completedDates: [] })),
    resilienceReceipts: [],
    pillarFocuses: [],
    microLogs: [],
    dailyTrackers: {},
    songAffinities: [],
    messages: [],
  };
  saveLocalSivamWorkspace(cleared);
  return cleared;
}

export function buildDecryptedRecoveryExportJson(db: SivamDatabase): string {
  const slice = buildSanitizedSensitiveSlice(db);
  const payload = {
    exportedAt: new Date().toISOString(),
    app: "ANBU'DEN",
    formatVersion: 1,
    warning:
      'This file contains your decrypted personal reflections, story chapters, wins, and memories. Store it safely.',
    profileName: db.profile.name,
    ...slice,
  };
  return JSON.stringify(payload, null, 2);
}
