import type {
  CheckInSchedule,
  DailyAnchor,
  LifePillar,
  PersonaCalibration,
  ResilienceReceipt,
  SivamDatabase,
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
} from './anbuAgent';

const LOCAL_STORAGE_KEY = 'sivam_local_workspace_v1';
const AVATAR_RIVE_MIGRATED_KEY = 'sivam_avatar_rive_default_v1';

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
  fallback.pillars = mergeCorePillars();
  fallback.rhythmTasks = INITIAL_RHYTHM_TASKS;
  fallback.dailyAnchors = DEFAULT_DAILY_ANCHORS;
  fallback.resilienceReceipts = INITIAL_RESILIENCE_RECEIPTS;
  fallback.pillarFocuses = [];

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
    };
    if (!window.localStorage.getItem(AVATAR_RIVE_MIGRATED_KEY)) {
      mergedSettings.avatarStyle = 'sivam_rive';
      window.localStorage.setItem(AVATAR_RIVE_MIGRATED_KEY, '1');
    }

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
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function clearLocalSivamEntries(current: SivamDatabase): SivamDatabase {
  const cleared: SivamDatabase = {
    ...current,
    memories: [],
    moodCheckIns: [],
    journalEntries: [],
    practiceSessions: [],
    nextSteps: [],
    pillars: mergeCorePillars(),
    rhythmTasks: [],
    dailyAnchors: DEFAULT_DAILY_ANCHORS.map((a) => ({ ...a, completedDates: [] })),
    resilienceReceipts: [],
    pillarFocuses: [],
    messages: [],
  };
  saveLocalSivamWorkspace(cleared);
  return cleared;
}
