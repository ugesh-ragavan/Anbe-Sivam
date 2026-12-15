import type {
  CheckInSchedule,
  DailyAnchor,
  LifePillar,
  PersonaCalibration,
  ResilienceReceipt,
  SivamDatabase,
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
import { DEFAULT_KID_MODE_CONFIG, normalizeKidModeConfig } from './kidMode';

const LOCAL_STORAGE_KEY = 'sivam_local_workspace_v1';
const AVATAR_RIVE_MIGRATED_KEY = 'sivam_avatar_rive_default_v1';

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
    updatedAt: '',
  };
}

function sanitizePersonaList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = String(item ?? '').replace(/\s+/g, ' ').trim().slice(0, 180);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 12) break;
  }
  return out;
}

export function normalizeUserPersona(raw?: Partial<UserPersonaFile> | null): UserPersonaFile {
  const base = createEmptyUserPersona();
  if (!raw || typeof raw !== 'object') return base;
  return {
    summary: typeof raw.summary === 'string' ? raw.summary.replace(/\s+/g, ' ').trim().slice(0, 320) : '',
    likes: sanitizePersonaList(raw.likes),
    dislikes: sanitizePersonaList(raw.dislikes),
    dreams: sanitizePersonaList(raw.dreams),
    favoriteSongs: sanitizePersonaList(raw.favoriteSongs),
    situation: sanitizePersonaList(raw.situation),
    lifestyle: sanitizePersonaList(raw.lifestyle),
    career: sanitizePersonaList(raw.career),
    goals: sanitizePersonaList(raw.goals),
    insecurities: sanitizePersonaList(raw.insecurities),
    strengths: sanitizePersonaList(raw.strengths),
    growthEdges: sanitizePersonaList(raw.growthEdges),
    values: sanitizePersonaList(raw.values),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt.slice(0, 40) : '',
  };
}

export function hasUserPersonaContent(persona?: UserPersonaFile | null): boolean {
  if (!persona) return false;
  if (persona.summary.trim()) return true;
  return USER_PERSONA_SECTIONS.some((sec) => persona[sec].length > 0);
}

function mergeCorePillars(existing?: LifePillar[]): LifePillar[] {
  const list = Array.isArray(existing) ? existing : [];
  const byId = new Map<string, LifePillar>();
  // Ensure the 3 core pillars (Career, Health, Mind) are always present & anchored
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
        focusAreas: Array.isArray(item.focusAreas) && item.focusAreas.length > 0 ? item.focusAreas : existingCore.focusAreas,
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

export function loadLocalSivamWorkspace(): SivamDatabase {
  const fallback = createEmptySivamDb({ name: '', email: '' });
  fallback.profile.adultConfirmed = true;
  fallback.profile.onboardingCompleted = true;
  fallback.settings.themePreference = 'dark';
  fallback.settings.conversationMode = 'auto';
  fallback.settings.micLanguage = 'en-IN';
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
  fallback.userPersona = createEmptyUserPersona();

  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SivamDatabase>;
    const mergedSettings = {
      ...fallback.settings,
      ...(parsed.settings || {}),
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
    if (!window.localStorage.getItem(AVATAR_RIVE_MIGRATED_KEY)) {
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
    // Migrate legacy pillarFocuses into pillar goals if needed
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
      messages: Array.isArray(parsed.messages) ? parsed.messages.slice(-80) : [],
    };
  } catch {
    return fallback;
  }
}

export function saveLocalSivamWorkspace(db: SivamDatabase): void {
  if (typeof window === 'undefined') return;
  try {
    // Privacy guarantee: NEVER persist user photos/screenshots to localStorage (temp memory only)
    const sanitized: SivamDatabase = {
      ...db,
      messages: Array.isArray(db.messages)
        ? db.messages.slice(-80).map((m) => {
            if (!m.imagePreviewUrl) return m;
            const { imagePreviewUrl: _stripped, ...rest } = m;
            return rest;
          })
        : [],
    };
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // ignore storage quota errors gracefully
  }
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
    messages: [],
  };
  saveLocalSivamWorkspace(cleared);
  return cleared;
}
