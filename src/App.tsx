import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  MessageCircleHeart,
  Compass,
  ListChecks,
  BookOpen,
  Settings,
  ShieldAlert,
  Cloud,
  Bell,
  X,
} from 'lucide-react';
import { auth, ensureLocalAuthPersistence, googleProvider } from './firebase';
import type {
  AgenticActionNotice,
  AssistantState,
  AvatarEmotion,
  CompanionMode,
  CompanionSettings,
  CopingExercise,
  CountryCode,
  CrisisAssessment,
  DailyAnchor,
  JournalEntry,
  LifePillar,
  MemoryCategory,
  MemoryItem,
  MoodCheckIn,
  NavPage,
  NextStepSuggestion,
  PillarFocusItem,
  PracticeSessionRecord,
  ReminderTone,
  ResilienceReceipt,
  RhythmFlow,
  RhythmTask,
  SivamDatabase,
  SivamMoodMode,
  TranscriptEntry,
  UserFeelingPreset,
  UserProfile,
} from './types';
import {
  appendMessageCloud,
  createJournalEntryCloud,
  createMemoryCloud,
  createMoodCheckInCloud,
  createPracticeSessionCloud,
  deleteAllUserDataCloud,
  deleteJournalEntryCloud,
  deleteMemoryCloud,
  deleteMoodCheckInCloud,
  loadSivamWorkspaceCloud,
  safeId,
  updateJournalEntryCloud,
  updateMemoryCloud,
  updateProfileCloud,
  updateSettingsCloud,
} from './services/sivamFirestore';
import {
  clearLocalSivamEntries,
  loadLocalSivamWorkspace,
  saveLocalSivamWorkspace,
} from './services/localWorkspace';
import {
  askSivamBrain,
  buildSivamSystemPrompt,
  executeSivamTool,
  type SivamToolContext,
} from './services/sivamBrain';
import {
  buildAnbuPersonaReply,
  buildReminderNudgeCopy,
  DEFAULT_CHECKIN_SCHEDULE,
  DEFAULT_CORE_PILLARS,
  detectAutonomousActions,
  detectPersonaMood,
  getTodayIsoDate,
  normalizePillarId,
  USER_FEELING_PRESETS,
} from './services/anbuAgent';
import {
  buildCrisisSpokenMessage,
  evaluateCrisisSafety,
} from './services/crisisController';
import { HerbaVoiceEngine } from './services/voiceEngine';
import { inferEmotion, SivamBrandMark } from './components/HerbaAvatar';
import { OptionalSignInModal } from './components/SivamAuthGate';
import { CrisisSafetyOverlay } from './components/CrisisSafetyOverlay';
import { PracticeRunnerModal } from './components/PracticeRunnerModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { CompanionHomePage } from './pages/CompanionHomePage';
import { LifePillarsPage } from './pages/LifePillarsPage';
import { RhythmTasksPage } from './pages/RhythmTasksPage';
import { JournalPage } from './pages/JournalPage';
import { ProgressPage } from './pages/ProgressPage';
import { ExercisesPage } from './pages/ExercisesPage';
import { PrivacyMemoryPage } from './pages/PrivacyMemoryPage';
import { SivamSettingsPage } from './pages/SivamSettingsPage';
import { HelpSafetyPage } from './pages/HelpSafetyPage';

const NAV_ITEMS: Array<{
  id: NavPage;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'home', label: 'Anbu', shortLabel: 'Anbu', icon: MessageCircleHeart },
  { id: 'pillars', label: 'Life Pillars', shortLabel: 'Pillars', icon: Compass },
  { id: 'rhythm', label: 'Rhythm & Tasks', shortLabel: 'Rhythm', icon: ListChecks },
  { id: 'journal', label: 'Journal & Story', shortLabel: 'Journal', icon: BookOpen },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

function friendlyAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/popup-closed-by-user') return 'Sign-in window was closed before completing.';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Incorrect email or password. Please double-check and try again.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (code === 'auth/weak-password') {
    return 'Please choose a password with at least 6 characters.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts right now. Please pause a moment and try again.';
  }
  return err instanceof Error ? err.message : 'Unable to sign in right now. Please try again.';
}

function ensureWelcomeGreeting(workspace: SivamDatabase): SivamDatabase {
  if (workspace.messages.length > 0) return workspace;
  return {
    ...workspace,
    messages: [
      {
        id: 'welcome-greeting',
        role: 'assistant',
        text: "Welcome home to Anbu. You don't have to filter or perform here—vent in English, தமிழ், or Tanglish, ask for a reality check, or drop a reminder like “Remind me to call the bank tomorrow” and I'll quietly handle it.",
        timestamp: new Date().toISOString(),
        mode: 'reflect',
        personaMood: 0,
      },
    ],
  };
}

export function App() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [signInModalOpen, setSignInModalOpen] = useState(false);

  // Instant local-first private workspace — zero forced account creation!
  const [db, setDb] = useState<SivamDatabase>(() =>
    ensureWelcomeGreeting(loadLocalSivamWorkspace())
  );

  const [activePage, setActivePage] = useState<NavPage>('home');
  const [mode, setMode] = useState<CompanionMode>('reflect');
  const [activeExercise, setActiveExercise] = useState<CopingExercise | null>(null);

  const [assistantState, setAssistantState] = useState<AssistantState>('idle');
  const [statusDetail, setStatusDetail] = useState('');
  const [avatarEmotion, setAvatarEmotion] = useState<AvatarEmotion>('calm');
  const [selectedMoodMode, setSelectedMoodMode] = useState<SivamMoodMode>(0);
  const [selectedFeelingPreset, setSelectedFeelingPreset] = useState<UserFeelingPreset>('auto');
  const [lipSyncNonce, setLipSyncNonce] = useState<number>(0);
  const [voiceConnected, setVoiceConnected] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);
  const [liveDraftText, setLiveDraftText] = useState('');

  const [crisisActive, setCrisisActive] = useState(false);
  const [crisisAssessment, setCrisisAssessment] = useState<CrisisAssessment | null>(null);
  const [nudgeToast, setNudgeToast] = useState<{ text: string; tone?: ReminderTone } | null>(null);
  const firedNudgeKeysRef = useRef<Set<string>>(new Set());

  const selectedMoodRef = useRef<SivamMoodMode>(selectedMoodMode);
  selectedMoodRef.current = selectedMoodMode;
  const selectedFeelingRef = useRef<UserFeelingPreset>(selectedFeelingPreset);
  selectedFeelingRef.current = selectedFeelingPreset;

  const handleChangeFeelingPreset = useCallback((preset: UserFeelingPreset) => {
    setSelectedFeelingPreset(preset);
    const meta = USER_FEELING_PRESETS.find((p) => p.id === preset);
    if (meta && meta.mappedMood !== null) {
      setSelectedMoodMode(meta.mappedMood);
    }
  }, []);

  const dbRef = useRef<SivamDatabase>(db);
  dbRef.current = db;
  const authUserRef = useRef<User | null>(null);
  authUserRef.current = authUser;
  const modeRef = useRef<CompanionMode>(mode);
  modeRef.current = mode;
  const activeExerciseRef = useRef<CopingExercise | null>(activeExercise);
  activeExerciseRef.current = activeExercise;

  const chatHistoryRef = useRef<Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>>([]);
  const chatAbortRef = useRef<AbortController | null>(null);
  const voiceRef = useRef<HerbaVoiceEngine | null>(null);
  const fallbackAudioLevelRef = useRef<number>(0);

  // Always persist private local workspace automatically
  useEffect(() => {
    saveLocalSivamWorkspace(db);
  }, [db]);

  // Lightweight 60s check for scheduled task nudges & proactive check-in windows (respecting Quiet Hours & Pause All)
  useEffect(() => {
    const isWithinQuietHours = (nowHHMM: string, start: string, end: string): boolean => {
      if (start === end) return false;
      if (start < end) return nowHHMM >= start && nowHHMM < end;
      return nowHHMM >= start || nowHHMM < end;
    };

    const tick = () => {
      const current = dbRef.current;
      const schedule = { ...DEFAULT_CHECKIN_SCHEDULE, ...(current.settings.checkInSchedule || {}) };
      if (schedule.pausedAll) return;

      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      if (schedule.quietHoursEnabled && isWithinQuietHours(hhmm, schedule.quietStart, schedule.quietEnd)) {
        return;
      }

      const dayKey = getTodayIsoDate(0);
      const pillars = current.pillars || DEFAULT_CORE_PILLARS;

      // 1. Check scheduled today tasks
      for (const task of current.rhythmTasks || []) {
        if (
          task.completed ||
          task.queueStatus === 'pending_review' ||
          (task.scheduledDay || 'today') !== 'today' ||
          !task.scheduledTime ||
          task.scheduledTime !== hhmm
        ) {
          continue;
        }
        const fireKey = `task-${task.id}-${dayKey}-${hhmm}`;
        if (!firedNudgeKeysRef.current.has(fireKey)) {
          firedNudgeKeysRef.current.add(fireKey);
          const pName =
            pillars.find((p) => p.id === normalizePillarId(task.pillar))?.name || task.pillar;
          const copy = buildReminderNudgeCopy(task, pName);
          setNudgeToast({ text: copy, tone: task.reminderTone || 'mom_care' });
          return;
        }
      }

      // 2. Check proactive check-in windows
      const windows: Array<{ enabled: boolean; time: string; key: string; text: string }> = [
        {
          enabled: schedule.morningEnabled,
          time: schedule.morningTime,
          key: 'morning',
          text: 'Good morning, friend. Take a slow sip of water and pick just 1–2 gentle priorities for today.',
        },
        {
          enabled: schedule.afternoonEnabled,
          time: schedule.afternoonTime,
          key: 'afternoon',
          text: 'Soft afternoon check-in: drop your shoulders, hydrate, and notice one thing you already handled today.',
        },
        {
          enabled: schedule.eveningEnabled,
          time: schedule.eveningTime,
          key: 'evening',
          text: 'Evening wind-down: ready to weave today’s 3-sentence story and park anything unfinished for tomorrow?',
        },
      ];
      for (const w of windows) {
        if (!w.enabled || w.time !== hhmm) continue;
        const fireKey = `checkin-${w.key}-${dayKey}`;
        if (!firedNudgeKeysRef.current.has(fireKey)) {
          firedNudgeKeysRef.current.add(fireKey);
          setNudgeToast({ text: w.text, tone: 'mom_care' });
          return;
        }
      }
    };

    const id = window.setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);

  // Persist & append a transcript message locally + optionally to Firestore if signed in
  const pushTranscriptMessage = useCallback(
    (msg: Omit<TranscriptEntry, 'id' | 'timestamp'>, persist = true) => {
      const entry: TranscriptEntry = {
        ...msg,
        id: safeId(`msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, 'msg'),
        timestamp: new Date().toISOString(),
        mode: msg.mode || modeRef.current,
      };
      setDb((prev) => ({
        ...prev,
        messages: [...prev.messages, entry].slice(-80),
      }));
      const uid = authUserRef.current?.uid;
      if (persist && uid) {
        void appendMessageCloud(uid, entry).catch((err) =>
          console.error('[SIVAM] appendMessage cloud sync failed', err)
        );
      }
      return entry;
    },
    []
  );

  // Separate Crisis Safety Takeover Controller
  const triggerCrisisIntervention = useCallback(
    (sourceText: string, matchedReason?: string | null) => {
      chatAbortRef.current?.abort();
      chatAbortRef.current = null;
      setChatBusy(false);

      voiceRef.current?.stopAll();
      setVoiceConnected(false);
      setMicMuted(false);
      setLiveDraftText('');
      setAssistantState('crisis');
      setStatusDetail('Human support first');
      setAvatarEmotion('caring');

      const assessment: CrisisAssessment = {
        triggered: true,
        severity: 'imminent',
        category: 'self_harm',
        matchedReason: matchedReason || 'Possible severe distress or immediate safety concern',
        triggeredAt: new Date().toISOString(),
        sourceText: sourceText.slice(0, 300),
      };
      setCrisisAssessment(assessment);
      setCrisisActive(true);

      const currentDb = dbRef.current;
      const country = currentDb.profile.countryCode || 'IN';
      const spokenMessage = buildCrisisSpokenMessage(country);

      pushTranscriptMessage(
        {
          role: 'system',
          text: spokenMessage,
          crisisFlag: true,
        },
        true
      );

      if (currentDb.settings.speakResponses) {
        window.setTimeout(() => {
          void voiceRef.current?.speakText(
            spokenMessage,
            currentDb.settings.voiceName || 'Zephyr',
            currentDb.settings.speechLanguage || 'auto'
          );
        }, 250);
      }
    },
    [pushTranscriptMessage]
  );

  // Data CRUD callbacks (Local-first + optional Firestore cloud sync when signed in)
  const handleUpdateProfile = useCallback(async (patch: Partial<UserProfile>) => {
    const uid = authUserRef.current?.uid;
    setDb((prev) => ({ ...prev, profile: { ...prev.profile, ...patch } }));
    if (uid) {
      await updateProfileCloud(uid, patch);
    }
  }, []);

  const handleUpdateSettings = useCallback(async (patch: Partial<CompanionSettings>) => {
    const uid = authUserRef.current?.uid;
    setDb((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
    if (patch.speakResponses !== undefined) {
      voiceRef.current?.setSpeakerMuted(!patch.speakResponses);
    }
    if (uid) {
      await updateSettingsCloud(uid, patch);
    }
  }, []);

  const handleLogMood = useCallback(
    async (entry: Omit<MoodCheckIn, 'id' | 'createdAt'>): Promise<MoodCheckIn> => {
      const saved: MoodCheckIn = {
        ...entry,
        id: safeId(`mood-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, 'mood'),
        createdAt: new Date().toISOString(),
      };
      setDb((prev) => ({ ...prev, moodCheckIns: [saved, ...prev.moodCheckIns] }));
      const uid = authUserRef.current?.uid;
      if (uid) {
        await createMoodCheckInCloud(uid, saved);
      }
      return saved;
    },
    []
  );

  const handleDeleteMood = useCallback(async (id: string) => {
    setDb((prev) => ({
      ...prev,
      moodCheckIns: prev.moodCheckIns.filter((m) => m.id !== id),
    }));
    const uid = authUserRef.current?.uid;
    if (uid) {
      await deleteMoodCheckInCloud(uid, id);
    }
  }, []);

  const handleCreateJournal = useCallback(
    async (entry: Omit<JournalEntry, 'id' | 'createdAt' | 'updatedAt'>): Promise<JournalEntry> => {
      const now = new Date().toISOString();
      const saved: JournalEntry = {
        ...entry,
        id: safeId(`journal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, 'journal'),
        createdAt: now,
        updatedAt: now,
      };
      setDb((prev) => ({ ...prev, journalEntries: [saved, ...prev.journalEntries] }));
      const uid = authUserRef.current?.uid;
      if (uid) {
        await createJournalEntryCloud(uid, saved);
      }
      return saved;
    },
    []
  );

  const handleUpdateJournal = useCallback(async (entry: JournalEntry) => {
    setDb((prev) => ({
      ...prev,
      journalEntries: prev.journalEntries.map((j) => (j.id === entry.id ? entry : j)),
    }));
    const uid = authUserRef.current?.uid;
    if (uid) {
      await updateJournalEntryCloud(uid, entry);
    }
  }, []);

  const handleDeleteJournal = useCallback(async (id: string) => {
    setDb((prev) => ({
      ...prev,
      journalEntries: prev.journalEntries.filter((j) => j.id !== id),
    }));
    const uid = authUserRef.current?.uid;
    if (uid) {
      await deleteJournalEntryCloud(uid, id);
    }
  }, []);

  const handleCompletePractice = useCallback(
    async (record: Omit<PracticeSessionRecord, 'id' | 'completedAt'>) => {
      const saved: PracticeSessionRecord = {
        ...record,
        id: safeId(`practice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, 'practice'),
        completedAt: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        practiceSessions: [saved, ...prev.practiceSessions],
      }));
      const uid = authUserRef.current?.uid;
      if (uid) {
        await createPracticeSessionCloud(uid, saved);
      }
      pushTranscriptMessage(
        {
          role: 'system',
          text: `Completed "${saved.exerciseTitle}" (${saved.durationMinutes} min) and saved to your personal timeline.`,
          mode: 'practice',
        },
        true
      );
    },
    [pushTranscriptMessage]
  );

  // 5-Step SIVAM Loop — Next Step Suggestion Controls (Accept, Change, Skip, Complete, Save, Delete)
  const handleOfferNextStep = useCallback(
    (step: { title: string; detail: string; exerciseId?: string | null }): NextStepSuggestion => {
      const now = new Date().toISOString();
      const created: NextStepSuggestion = {
        id: safeId(`step-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, 'step'),
        title: step.title.trim().slice(0, 100),
        detail: step.detail.trim().slice(0, 420),
        status: 'offered',
        saved: false,
        exerciseId: step.exerciseId || null,
        createdAt: now,
        updatedAt: now,
      };
      setDb((prev) => ({
        ...prev,
        nextSteps: [created, ...(prev.nextSteps || [])].slice(0, 50),
      }));
      return created;
    },
    []
  );

  const handleAcceptStep = useCallback((id: string) => {
    const now = new Date().toISOString();
    setDb((prev) => ({
      ...prev,
      nextSteps: prev.nextSteps.map((s) =>
        s.id === id ? { ...s, status: 'accepted', updatedAt: now } : s
      ),
    }));
  }, []);

  const handleChangeStep = useCallback((id: string, title: string, detail: string) => {
    const now = new Date().toISOString();
    setDb((prev) => ({
      ...prev,
      nextSteps: prev.nextSteps.map((s) =>
        s.id === id
          ? { ...s, title: title.slice(0, 100), detail: detail.slice(0, 420), updatedAt: now }
          : s
      ),
    }));
  }, []);

  const handleSkipStep = useCallback((id: string) => {
    const now = new Date().toISOString();
    setDb((prev) => ({
      ...prev,
      nextSteps: prev.nextSteps.map((s) =>
        s.id === id ? { ...s, status: 'skipped', updatedAt: now } : s
      ),
    }));
  }, []);

  const handleCompleteStep = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      const target = dbRef.current.nextSteps.find((s) => s.id === id);
      setDb((prev) => ({
        ...prev,
        nextSteps: prev.nextSteps.map((s) =>
          s.id === id ? { ...s, status: 'completed', updatedAt: now } : s
        ),
      }));
      if (target) {
        pushTranscriptMessage(
          {
            role: 'system',
            text: `Marked small next step complete: "${target.title}".`,
          },
          true
        );
      }
    },
    [pushTranscriptMessage]
  );

  const handleToggleSaveStep = useCallback((id: string) => {
    const now = new Date().toISOString();
    setDb((prev) => ({
      ...prev,
      nextSteps: prev.nextSteps.map((s) =>
        s.id === id ? { ...s, saved: !s.saved, updatedAt: now } : s
      ),
    }));
  }, []);

  const handleDeleteStep = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      nextSteps: prev.nextSteps.filter((s) => s.id !== id),
    }));
  }, []);

  const handleAddMemory = useCallback(
    async (
      text: string,
      category: MemoryCategory
    ): Promise<{ ok: boolean; reason?: string; item?: MemoryItem }> => {
      if (!dbRef.current.settings.memoryEnabled) {
        return { ok: false, reason: 'Memory is currently turned off.' };
      }
      const now = new Date().toISOString();
      const item: MemoryItem = {
        id: safeId(`mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, 'mem'),
        text: text.trim().slice(0, 240),
        category,
        createdAt: now,
        updatedAt: now,
      };
      setDb((prev) => ({ ...prev, memories: [item, ...prev.memories] }));
      const uid = authUserRef.current?.uid;
      if (uid) {
        await createMemoryCloud(uid, item);
      }
      return { ok: true, item };
    },
    []
  );

  const handleUpdateMemory = useCallback(
    async (id: string, text: string, category: MemoryCategory) => {
      const now = new Date().toISOString();
      setDb((prev) => ({
        ...prev,
        memories: prev.memories.map((m) =>
          m.id === id ? { ...m, text: text.trim().slice(0, 240), category, updatedAt: now } : m
        ),
      }));
      const uid = authUserRef.current?.uid;
      if (uid) {
        await updateMemoryCloud(uid, id, { text, category });
      }
    },
    []
  );

  const handleDeleteMemory = useCallback(async (id: string) => {
    setDb((prev) => ({
      ...prev,
      memories: prev.memories.filter((m) => m.id !== id),
    }));
    const uid = authUserRef.current?.uid;
    if (uid) {
      await deleteMemoryCloud(uid, id);
    }
  }, []);

  const handleForgetMemoryByKeyword = useCallback(async (keyword: string) => {
    const q = keyword.trim().toLowerCase();
    const current = dbRef.current.memories || [];
    const matches = current.filter((m) => m.text.toLowerCase().includes(q));
    if (matches.length === 0) return { removedCount: 0, removedTexts: [] };
    const removeIds = new Set(matches.map((m) => m.id));
    setDb((prev) => ({
      ...prev,
      memories: prev.memories.filter((m) => !removeIds.has(m.id)),
    }));
    const uid = authUserRef.current?.uid;
    if (uid) {
      await Promise.all(matches.map((m) => deleteMemoryCloud(uid, m.id)));
    }
    return { removedCount: matches.length, removedTexts: matches.map((m) => m.text) };
  }, []);

  const handleForgetAllMemories = useCallback(async () => {
    const current = dbRef.current.memories || [];
    setDb((prev) => ({ ...prev, memories: [] }));
    const uid = authUserRef.current?.uid;
    if (uid) {
      await Promise.all(current.map((m) => deleteMemoryCloud(uid, m.id)));
    }
  }, []);

  const handleTogglePinMemory = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      memories: prev.memories.map((m) => (m.id === id ? { ...m, pinned: !m.pinned } : m)),
    }));
  }, []);

  const handleExportAllData = useCallback(() => {
    const current = dbRef.current;
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'SIVAM (Anbe - SIVAM)',
      disclaimer:
        'Personal self-logged reflections, life pillars, rhythm tasks, receipts of resilience, and editable memories. Not a clinical record or diagnosis.',
      data: current,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `anbe-sivam-export-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, []);

  const handleExportMarkdown = useCallback(() => {
    const current = dbRef.current;
    const lines: string[] = [
      `# Anbe — SIVAM Personal Story & Export`,
      `Exported: ${new Date().toLocaleString()}`,
      `Name: ${current.profile.name || 'Friend'}`,
      '',
      '## Life Pillars',
      ...(current.pillars || DEFAULT_CORE_PILLARS).map(
        (p) =>
          `### ${p.name}${p.isCore ? ' (Core)' : ' (Custom)'}${p.archived ? ' [Archived]' : ''}\n${p.intention}\n${p.goals
            .map((g) => `- [${g.completed ? 'x' : ' '}] ${g.title}`)
            .join('\n')}`
      ),
      '',
      '## Living Story & Journal Entries',
      ...current.journalEntries.map(
        (j) =>
          `### ${j.title} (${j.createdAt.slice(0, 10)})\n${j.moodEmotion ? `_Mood: ${j.moodEmotion}_\n` : ''}${j.content}`
      ),
      '',
      '## Receipts of Resilience Vault',
      ...(current.resilienceReceipts || []).map(
        (r) => `- **${r.title}** (${r.date} · ${r.pillar}): ${r.context}`
      ),
      '',
      '## Core Memory Ledger',
      ...current.memories.map((m) => `- ${m.pinned ? '[PINNED] ' : ''}(${m.category}) ${m.text}`),
      '',
      '## Rhythm & Tasks',
      ...(current.rhythmTasks || []).map(
        (t) => `- [${t.completed ? 'x' : ' '}] ${t.title} (${t.flow} · ${t.pillar})`
      ),
    ];

    const blob = new Blob([lines.join('\n\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `anbe-sivam-story-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, []);

  const handleClearChatHistory = useCallback(() => {
    chatHistoryRef.current = [];
    setDb((prev) => ensureWelcomeGreeting({ ...prev, messages: [] }));
  }, []);

  const handleDeleteAllData = useCallback(async () => {
    const uid = authUserRef.current?.uid;
    if (uid) {
      await deleteAllUserDataCloud(uid);
    }
    chatHistoryRef.current = [];
    setDb((prev) => ensureWelcomeGreeting(clearLocalSivamEntries(prev)));
  }, []);

  // --- Life Pillars CRUD (Core + Custom Pillars + Goals + Steps) ---
  const handleAddPillar = useCallback(
    (input: { name: string; intention: string; focusAreas: string[] }) => {
      const baseSlug = normalizePillarId(input.name);
      const existingIds = new Set((dbRef.current.pillars || []).map((p) => p.id));
      const id = existingIds.has(baseSlug) ? `${baseSlug}_${Date.now().toString(36).slice(-4)}` : baseSlug;
      const created: LifePillar = {
        id,
        name: input.name.trim().slice(0, 48),
        intention: input.intention.trim().slice(0, 220),
        focusAreas: input.focusAreas,
        isCore: false,
        archived: false,
        goals: [],
        createdAt: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        pillars: [...(prev.pillars || DEFAULT_CORE_PILLARS), created],
      }));
    },
    []
  );

  const handleUpdatePillar = useCallback(
    (
      pillarId: string,
      patch: { name?: string; intention?: string; focusAreas?: string[] }
    ) => {
      setDb((prev) => ({
        ...prev,
        pillars: (prev.pillars || DEFAULT_CORE_PILLARS).map((p) =>
          p.id === pillarId
            ? {
                ...p,
                name: p.isCore ? p.name : patch.name ? patch.name.slice(0, 48) : p.name,
                intention: patch.intention !== undefined ? patch.intention.slice(0, 220) : p.intention,
                focusAreas: patch.focusAreas ?? p.focusAreas,
              }
            : p
        ),
      }));
    },
    []
  );

  const handleToggleArchivePillar = useCallback((pillarId: string) => {
    setDb((prev) => ({
      ...prev,
      pillars: (prev.pillars || DEFAULT_CORE_PILLARS).map((p) =>
        p.id === pillarId && !p.isCore ? { ...p, archived: !p.archived } : p
      ),
    }));
  }, []);

  const handleAddPillarGoal = useCallback(
    (pillarId: string, title: string, steps?: Array<{ text: string }>, source: 'agentic' | 'manual' = 'manual') => {
      const targetId = normalizePillarId(pillarId);
      const goalId = safeId(`goal-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, 'goal');
      setDb((prev) => ({
        ...prev,
        pillars: (prev.pillars || DEFAULT_CORE_PILLARS).map((p) =>
          p.id === targetId
            ? {
                ...p,
                goals: [
                  {
                    id: goalId,
                    title: title.trim().slice(0, 140),
                    completed: false,
                    steps: steps?.map((s, idx) => ({
                      id: `${goalId}-s${idx}`,
                      text: s.text.trim(),
                      done: false,
                    })),
                    source,
                    createdAt: new Date().toISOString(),
                  },
                  ...p.goals,
                ].slice(0, 5),
              }
            : p
        ),
      }));
      return goalId;
    },
    []
  );

  const handleTogglePillarGoal = useCallback((pillarId: string, goalId: string) => {
    setDb((prev) => ({
      ...prev,
      pillars: (prev.pillars || DEFAULT_CORE_PILLARS).map((p) =>
        p.id === pillarId
          ? {
              ...p,
              goals: p.goals.map((g) => (g.id === goalId ? { ...g, completed: !g.completed } : g)),
            }
          : p
      ),
    }));
  }, []);

  const handleTogglePillarGoalStep = useCallback(
    (pillarId: string, goalId: string, stepId: string) => {
      setDb((prev) => ({
        ...prev,
        pillars: (prev.pillars || DEFAULT_CORE_PILLARS).map((p) =>
          p.id === pillarId
            ? {
                ...p,
                goals: p.goals.map((g) =>
                  g.id === goalId
                    ? {
                        ...g,
                        steps: (g.steps || []).map((st) =>
                          st.id === stepId ? { ...st, done: !st.done } : st
                        ),
                      }
                    : g
                ),
              }
            : p
        ),
      }));
    },
    []
  );

  const handleDeletePillarGoal = useCallback((pillarId: string, goalId: string) => {
    setDb((prev) => ({
      ...prev,
      pillars: (prev.pillars || DEFAULT_CORE_PILLARS).map((p) =>
        p.id === pillarId ? { ...p, goals: p.goals.filter((g) => g.id !== goalId) } : p
      ),
    }));
  }, []);

  // --- Receipts of Resilience CRUD ---
  const handleAddReceipt = useCallback(
    (input: { title: string; context: string; pillar: string; source?: ResilienceReceipt['source'] }) => {
      const receipt: ResilienceReceipt = {
        id: safeId(`receipt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, 'receipt'),
        title: input.title.trim().slice(0, 120),
        context: input.context.trim().slice(0, 320),
        pillar: normalizePillarId(input.pillar),
        date: getTodayIsoDate(0),
        source: input.source || 'manual',
      };
      setDb((prev) => ({
        ...prev,
        resilienceReceipts: [receipt, ...(prev.resilienceReceipts || [])].slice(0, 100),
      }));
    },
    []
  );

  const handleDeleteReceipt = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      resilienceReceipts: (prev.resilienceReceipts || []).filter((r) => r.id !== id),
    }));
  }, []);

  // --- Rhythm & Tasks + Daily Anchors + Life Pillar Sync Handlers ---
  const handleAddRhythmTask = useCallback(
    (
      title: string,
      flow: RhythmFlow = 'afternoon',
      pillar: RhythmTask['pillar'] = 'career',
      source: RhythmTask['source'] = 'manual',
      extras?: Partial<Pick<RhythmTask, 'queueStatus' | 'reminderTone' | 'scheduledDay' | 'scheduledTime'>>
    ): RhythmTask => {
      const task: RhythmTask = {
        id: safeId(`rhythm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, 'rhythm'),
        title: title.trim().slice(0, 120),
        flow,
        pillar: normalizePillarId(pillar),
        completed: false,
        source,
        queueStatus: extras?.queueStatus || (source === 'agentic' ? 'pending_review' : 'approved'),
        reminderTone: extras?.reminderTone || 'mom_care',
        scheduledDay: extras?.scheduledDay || 'today',
        scheduledTime: extras?.scheduledTime,
        snoozeCount: 0,
        createdAt: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        rhythmTasks: [task, ...(prev.rhythmTasks || [])],
      }));
      return task;
    },
    []
  );

  const handleUpdateRhythmTask = useCallback((id: string, patch: Partial<RhythmTask>) => {
    setDb((prev) => ({
      ...prev,
      rhythmTasks: (prev.rhythmTasks || []).map((t) =>
        t.id === id
          ? {
              ...t,
              ...patch,
              pillar: patch.pillar ? normalizePillarId(patch.pillar) : t.pillar,
            }
          : t
      ),
    }));
  }, []);

  const handleApproveQueuedTask = useCallback((id: string, patch?: Partial<RhythmTask>) => {
    setDb((prev) => ({
      ...prev,
      rhythmTasks: (prev.rhythmTasks || []).map((t) =>
        t.id === id
          ? {
              ...t,
              ...(patch || {}),
              pillar: patch?.pillar ? normalizePillarId(patch.pillar) : t.pillar,
              queueStatus: 'approved',
            }
          : t
      ),
    }));
  }, []);

  const handleSnoozeRhythmTask = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      rhythmTasks: (prev.rhythmTasks || []).map((t) =>
        t.id === id ? { ...t, snoozeCount: (t.snoozeCount || 0) + 1 } : t
      ),
    }));
  }, []);

  const handleAddDailyAnchor = useCallback(
    (input: { title: string; pillar: string; frequency: 'daily' | 'weekly' }) => {
      const anchor: DailyAnchor = {
        id: safeId(`anchor-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, 'anchor'),
        title: input.title.trim().slice(0, 120),
        pillar: normalizePillarId(input.pillar),
        frequency: input.frequency,
        completedDates: [],
        createdAt: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        dailyAnchors: [...(prev.dailyAnchors || []), anchor],
      }));
    },
    []
  );

  const handleToggleAnchorDate = useCallback((anchorId: string, isoDate: string) => {
    setDb((prev) => ({
      ...prev,
      dailyAnchors: (prev.dailyAnchors || []).map((a) => {
        if (a.id !== anchorId) return a;
        const exists = a.completedDates.includes(isoDate);
        return {
          ...a,
          completedDates: exists
            ? a.completedDates.filter((d) => d !== isoDate)
            : [...a.completedDates, isoDate],
        };
      }),
    }));
  }, []);

  const handleDeleteDailyAnchor = useCallback((anchorId: string) => {
    setDb((prev) => ({
      ...prev,
      dailyAnchors: (prev.dailyAnchors || []).filter((a) => a.id !== anchorId),
    }));
  }, []);

  const handleAddPillarFocus = useCallback(
    (
      pillar: PillarFocusItem['pillar'],
      focus: string,
      source: PillarFocusItem['source'] = 'manual'
    ): PillarFocusItem => {
      const normPillar = normalizePillarId(pillar);
      const goalId = handleAddPillarGoal(normPillar, focus, undefined, source);
      const item: PillarFocusItem = {
        id: goalId,
        pillar: normPillar,
        focus: focus.trim().slice(0, 120),
        source,
        createdAt: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        pillarFocuses: [item, ...(prev.pillarFocuses || [])].slice(0, 30),
      }));
      return item;
    },
    [handleAddPillarGoal]
  );

  // Build Tool Context for both live voice & text chat
  const buildToolContext = useCallback(
    (onCapturedAction?: (action: AgenticActionNotice) => void): SivamToolContext => {
      return {
        getDb: () => dbRef.current,
        onLogMood: async (entry) => {
          const saved = await handleLogMood(entry);
          onCapturedAction?.({
            kind: 'mood',
            taskId: saved.id,
            taskTitle: `${saved.emotion} (${saved.intensity}/10)`,
            targetPage: 'progress',
            undone: false,
          });
          return saved;
        },
        onSaveJournal: async (entry) => {
          const saved = await handleCreateJournal(entry);
          onCapturedAction?.({
            kind: 'journal',
            taskId: saved.id,
            taskTitle: saved.title,
            targetPage: 'journal',
            undone: false,
          });
          return saved;
        },
        onOfferNextStep: handleOfferNextStep,
        onAddRhythmTask: (title, flow, pillar, source, extras) => {
          const created = handleAddRhythmTask(title, flow, pillar, source, extras);
          onCapturedAction?.({
            kind: 'task',
            taskId: created.id,
            taskTitle: created.title,
            flow: created.flow,
            pillar: created.pillar,
            targetPage: 'rhythm',
            undone: false,
          });
          return created;
        },
        onAddPillarFocus: (pillar, focus, source) => {
          const created = handleAddPillarFocus(pillar, focus, source);
          onCapturedAction?.({
            kind: 'pillar',
            taskId: created.id,
            taskTitle: created.focus,
            pillar: created.pillar,
            targetPage: 'pillars',
            undone: false,
          });
          return created;
        },
        onStartExercise: (exercise) => {
          setMode('practice');
          setActiveExercise(exercise);
        },
        onSwitchMode: (nextMode) => setMode(nextMode),
        onSaveMemory: handleAddMemory,
        onForgetMemory: handleForgetMemoryByKeyword,
        onNavigate: (page) => setActivePage(page),
        onUpdateSettings: (patch) => {
          void handleUpdateSettings(patch);
        },
      };
    },
    [
      handleLogMood,
      handleCreateJournal,
      handleOfferNextStep,
      handleAddRhythmTask,
      handleAddPillarFocus,
      handleAddMemory,
      handleForgetMemoryByKeyword,
      handleUpdateSettings,
    ]
  );

  const handleToggleRhythmTask = useCallback((id: string) => {
    const target = (dbRef.current.rhythmTasks || []).find((t) => t.id === id);
    const becomingComplete = Boolean(target && !target.completed);
    setDb((prev) => {
      const nextTasks = (prev.rhythmTasks || []).map((t) =>
        t.id === id ? { ...t, completed: !t.completed } : t
      );
      if (!becomingComplete || !target) {
        return { ...prev, rhythmTasks: nextTasks };
      }
      const alreadyReceipted = (prev.resilienceReceipts || []).some(
        (r) => r.title === target.title && r.date === getTodayIsoDate(0)
      );
      const nextReceipts = alreadyReceipted
        ? prev.resilienceReceipts || []
        : [
            {
              id: safeId(`receipt-task-${Date.now()}`, 'receipt'),
              title: target.title,
              context: `Completed in your ${target.flow} rhythm.`,
              pillar: normalizePillarId(target.pillar),
              date: getTodayIsoDate(0),
              source: 'task' as const,
            },
            ...(prev.resilienceReceipts || []),
          ].slice(0, 100);
      return {
        ...prev,
        rhythmTasks: nextTasks,
        resilienceReceipts: nextReceipts,
      };
    });
  }, []);

  const handleDeleteRhythmTask = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      rhythmTasks: (prev.rhythmTasks || []).filter((t) => t.id !== id),
    }));
  }, []);

  const handleUndoAgenticTask = useCallback((itemId: string, messageId: string) => {
    const hadMood = dbRef.current.moodCheckIns.some((m) => m.id === itemId);
    setDb((prev) => ({
      ...prev,
      rhythmTasks: (prev.rhythmTasks || []).filter((t) => t.id !== itemId),
      pillarFocuses: (prev.pillarFocuses || []).filter((f) => f.id !== itemId),
      pillars: (prev.pillars || DEFAULT_CORE_PILLARS).map((p) => ({
        ...p,
        goals: p.goals.filter((g) => g.id !== itemId),
      })),
      journalEntries: prev.journalEntries.filter((j) => j.id !== itemId),
      moodCheckIns: prev.moodCheckIns.filter((m) => m.id !== itemId),
      messages: prev.messages.map((m) =>
        m.id === messageId && m.agenticAction
          ? { ...m, agenticAction: { ...m.agenticAction, undone: true } }
          : m
      ),
    }));
    if (hadMood) {
      const uid = authUserRef.current?.uid;
      if (uid) {
        void deleteMoodCheckInCloud(uid, itemId);
      }
    }
  }, []);

  // Text & Fallback Voice Chat Handler with Automatic Persona Adaptation, Autonomous Action Extraction & 3s Lip-Sync
  const handleSendMessage = useCallback(
    async (rawText: string, forcedMood?: SivamMoodMode) => {
      const cleaned = rawText.trim();
      if (!cleaned) return;
      voiceRef.current?.unlockAudio();

      // 1. Separate deterministic Crisis Safety Controller runs FIRST (Tele-MANAS 14416 / global helplines)
      const safety = evaluateCrisisSafety(cleaned);
      pushTranscriptMessage({ role: 'user', text: cleaned }, true);

      if (safety.triggered) {
        triggerCrisisIntervention(cleaned, safety.matchedReason);
        return;
      }

      const currentDb = dbRef.current;

      // 2. Automatic Adaptive Persona Shift based on message context
      const nextMood: SivamMoodMode =
        forcedMood !== undefined
          ? forcedMood
          : detectPersonaMood(cleaned, selectedMoodRef.current);
      setSelectedMoodMode(nextMood);

      // 3. Autonomous Conversational Action Detection (Task / Life Pillar / Resilience Win across Core + Custom Pillars)
      const extracted = detectAutonomousActions(cleaned, currentDb.pillars);
      let agenticAction: AgenticActionNotice | undefined;

      if (extracted.task) {
        const addedTask = handleAddRhythmTask(
          extracted.task.title,
          extracted.task.flow,
          extracted.task.pillar,
          'agentic',
          {
            queueStatus: 'pending_review',
            scheduledDay: extracted.task.scheduledDay || 'today',
            scheduledTime: extracted.task.scheduledTime,
          }
        );
        agenticAction = {
          kind: 'task',
          taskId: addedTask.id,
          taskTitle: addedTask.title,
          flow: addedTask.flow,
          pillar: addedTask.pillar,
          targetPage: 'rhythm',
          undone: false,
        };
      } else if (extracted.pillarFocus) {
        const addedPillar = handleAddPillarFocus(
          extracted.pillarFocus.pillar,
          extracted.pillarFocus.focus,
          'agentic'
        );
        agenticAction = {
          kind: 'pillar',
          taskId: addedPillar.id,
          taskTitle: addedPillar.focus,
          pillar: addedPillar.pillar,
          targetPage: 'pillars',
          undone: false,
        };
      } else if (extracted.resilienceWin) {
        handleAddReceipt({
          title: extracted.resilienceWin.title,
          context: extracted.resilienceWin.content,
          pillar: extracted.resilienceWin.pillar,
          source: 'chat',
        });
        const savedWin = await handleCreateJournal({
          title: extracted.resilienceWin.title,
          content: extracted.resilienceWin.content,
          moodEmotion: 'hopeful',
          moodIntensity: 7,
          linkedPillars: [extracted.resilienceWin.pillar],
          followUpQuestions: ['What strength helped you pull this off?'],
          entryType: 'receipt',
        });
        agenticAction = {
          kind: 'journal',
          taskId: savedWin.id,
          taskTitle: savedWin.title,
          targetPage: 'journal',
          undone: false,
        };
      }

      chatAbortRef.current?.abort();
      const abort = new AbortController();
      chatAbortRef.current = abort;

      setChatBusy(true);
      setAssistantState('thinking');
      setStatusDetail('Listening closely');
      setAvatarEmotion('thinking');

      const deliverReply = async (replyText: string, toolsUsed?: string[]) => {
        pushTranscriptMessage(
          {
            role: 'assistant',
            text: replyText,
            personaMood: nextMood,
            agenticAction,
            toolsUsed: toolsUsed && toolsUsed.length > 0 ? toolsUsed : undefined,
          },
          true
        );

        setAvatarEmotion(inferEmotion(replyText));
        // Trigger 3-second lip-sync animation immediately
        setLipSyncNonce((n) => n + 1);

        if (currentDb.settings.speakResponses && voiceRef.current) {
          setAssistantState('speaking');
          try {
            await voiceRef.current.speakText(
              replyText,
              currentDb.settings.voiceName || 'Zephyr',
              currentDb.settings.speechLanguage || 'auto',
              {
                rate: currentDb.settings.voiceRate ?? 1.0,
                pitch: currentDb.settings.voicePitch ?? 1.0,
              }
            );
          } catch {
            // graceful silent fallback when browser audio isn't unlocked
          }
        }
        setAssistantState((prev) =>
          prev === 'crisis' ? 'crisis' : voiceRef.current?.isVoiceRunning() ? 'listening' : 'idle'
        );
        setStatusDetail('');
      };

      try {
        const systemInstruction = buildSivamSystemPrompt({
          db: currentDb,
          mode: modeRef.current,
          activeExercise: activeExerciseRef.current,
          recentTranscript: currentDb.messages,
          personaMood: nextMood,
          feelingPreset: selectedFeelingRef.current,
        });

        const result = await askSivamBrain({
          userText: cleaned,
          history: chatHistoryRef.current,
          systemInstruction,
          toolCtx: buildToolContext((captured) => {
            if (!agenticAction) {
              agenticAction = captured;
            }
          }),
          signal: abort.signal,
        });

        if (abort.signal.aborted) return;

        if (result.crisisTriggered) {
          triggerCrisisIntervention(cleaned, 'Immediate distress detected by safety check');
          return;
        }

        chatHistoryRef.current = result.updatedHistory;
        await deliverReply(result.replyText, result.toolsUsed);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        const fallbackReply = buildAnbuPersonaReply({
          userText: cleaned,
          mood: nextMood,
          db: currentDb,
          capturedTask: extracted.task,
          capturedPillar: extracted.pillarFocus,
          capturedWin: extracted.resilienceWin,
        });
        await deliverReply(fallbackReply);
      } finally {
        setChatBusy(false);
      }
    },
    [
      pushTranscriptMessage,
      triggerCrisisIntervention,
      buildToolContext,
      handleAddRhythmTask,
      handleAddPillarFocus,
      handleAddReceipt,
      handleCreateJournal,
    ]
  );

  const sendMessageRef = useRef(handleSendMessage);
  sendMessageRef.current = handleSendMessage;
  const triggerCrisisRef = useRef(triggerCrisisIntervention);
  triggerCrisisRef.current = triggerCrisisIntervention;
  const buildToolContextRef = useRef(buildToolContext);
  buildToolContextRef.current = buildToolContext;

  // Initialize preserved INBA Voice Engine once
  useEffect(() => {
    const engine = new HerbaVoiceEngine({
      onStateChange: (state, detail) => {
        setAssistantState((prev) => (prev === 'crisis' && state !== 'idle' ? 'crisis' : state));
        setStatusDetail(detail || '');
        if (state === 'idle' || state === 'error') {
          setVoiceConnected(engine.isVoiceRunning());
        } else if (state === 'listening' || state === 'speaking' || state === 'muted') {
          setVoiceConnected(true);
        }
      },
      onUserTranscript: (text) => {
        const cleaned = text.trim();
        if (!cleaned) return;
        const safety = evaluateCrisisSafety(cleaned);
        setSelectedMoodMode(detectPersonaMood(cleaned, selectedMoodRef.current));
        pushTranscriptMessage({ role: 'user', text: cleaned }, true);
        if (safety.triggered) {
          triggerCrisisRef.current(cleaned, safety.matchedReason);
        }
      },
      onAssistantTranscript: (text, isFinal) => {
        const cleaned = text.trim();
        if (!cleaned) return;
        setAvatarEmotion(inferEmotion(cleaned));
        if (!isFinal) {
          setLiveDraftText(cleaned);
          return;
        }
        setLiveDraftText('');
        pushTranscriptMessage({ role: 'assistant', text: cleaned }, true);
      },
      onLiveToolCall: async (calls) => {
        const ctx = buildToolContextRef.current();
        const responses: Array<{ id?: string; name: string; response: Record<string, unknown> }> = [];
        for (const call of calls) {
          const out = await executeSivamTool(call.name, call.args || {}, ctx);
          responses.push({ id: call.id, name: call.name, response: out });
        }
        return responses;
      },
      onFallbackUserUtterance: (text) => {
        void sendMessageRef.current(text);
      },
      onError: (message) => {
        pushTranscriptMessage({ role: 'system', text: message }, false);
      },
      onSessionNotice: (message) => {
        pushTranscriptMessage({ role: 'system', text: message }, false);
      },
      onCrisisDetected: (transcriptText) => {
        triggerCrisisRef.current(transcriptText, 'Possible severe distress detected during live voice');
      },
    });
    engine.setSpeakerMuted(!dbRef.current.settings.speakResponses);
    voiceRef.current = engine;
    return () => {
      engine.stopAll();
      voiceRef.current = null;
    };
  }, [pushTranscriptMessage]);

  // Optional Firebase Cloud Sync subscription (never blocks instant local entry!)
  useEffect(() => {
    void ensureLocalAuthPersistence();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (!user) return;
      setSignInModalOpen(false);
      try {
        const cloud = await loadSivamWorkspaceCloud({
          uid: user.uid,
          email: user.email || '',
          displayName: user.displayName || '',
        });
        const local = dbRef.current;
        const mergedProfile: UserProfile = {
          ...cloud.profile,
          adultConfirmed: cloud.profile.adultConfirmed || local.profile.adultConfirmed,
          onboardingCompleted: cloud.profile.onboardingCompleted || local.profile.onboardingCompleted,
          disclosureAcceptedAt:
            cloud.profile.disclosureAcceptedAt || local.profile.disclosureAcceptedAt,
          countryCode: cloud.profile.countryCode || local.profile.countryCode,
        };
        if (mergedProfile.adultConfirmed && !cloud.profile.adultConfirmed) {
          void updateProfileCloud(user.uid, {
            adultConfirmed: true,
            onboardingCompleted: true,
            disclosureAcceptedAt: mergedProfile.disclosureAcceptedAt || new Date().toISOString(),
            countryCode: mergedProfile.countryCode,
          });
        }
        const merged: SivamDatabase = ensureWelcomeGreeting({
          ...cloud,
          profile: mergedProfile,
          nextSteps: local.nextSteps || [],
        });
        setDb(merged);
        voiceRef.current?.setSpeakerMuted(!merged.settings.speakResponses);
      } catch (err) {
        console.error('[SIVAM] optional cloud sync load failed', err);
      }
    });
    return () => unsub();
  }, []);

  // Optional Auth Actions
  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthBusy(true);
    try {
      await ensureLocalAuthPersistence();
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(friendlyAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthBusy(true);
    try {
      await ensureLocalAuthPersistence();
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setAuthError(friendlyAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailSignUp = async (name: string, email: string, password: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthBusy(true);
    try {
      await ensureLocalAuthPersistence();
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (name) {
        await updateProfile(cred.user, { displayName: name });
      }
    } catch (err) {
      setAuthError(friendlyAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePasswordReset = async (email: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthBusy(true);
    try {
      await sendPasswordResetEmail(auth, email);
      setAuthNotice('Password reset link sent. Please check your inbox.');
    } catch (err) {
      setAuthError(friendlyAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  // Voice Controls
  const handleStartVoice = async () => {
    const currentDb = dbRef.current;
    if (!voiceRef.current) return;
    voiceRef.current.unlockAudio();
    const systemInstruction = buildSivamSystemPrompt({
      db: currentDb,
      mode: modeRef.current,
      activeExercise: activeExerciseRef.current,
      recentTranscript: currentDb.messages,
    });
    setMicMuted(false);
    const result = await voiceRef.current.startVoice({
      preferLive: true,
      systemInstruction,
      voiceName: currentDb.settings.voiceName || 'Zephyr',
      speechLanguage: currentDb.settings.micLanguage || currentDb.settings.speechLanguage || 'en-IN',
    });
    setVoiceConnected(result !== 'failed');
  };

  const handleStopVoice = () => {
    voiceRef.current?.stopAll();
    setVoiceConnected(false);
    setMicMuted(false);
    setLiveDraftText('');
    setAssistantState('idle');
    setStatusDetail('');
  };

  const handleChangeMode = useCallback((nextMode: CompanionMode) => {
    setMode(nextMode);
    modeRef.current = nextMode;
    if (voiceRef.current?.isVoiceRunning()) {
      const currentDb = dbRef.current;
      voiceRef.current.stopAll();
      setLiveDraftText('');
      const systemInstruction = buildSivamSystemPrompt({
        db: currentDb,
        mode: nextMode,
        activeExercise: activeExerciseRef.current,
        recentTranscript: currentDb.messages,
      });
      void voiceRef.current
        .startVoice({
          preferLive: true,
          systemInstruction,
          voiceName: currentDb.settings.voiceName || 'Zephyr',
          speechLanguage: currentDb.settings.speechLanguage || 'auto',
        })
        .then((res) => setVoiceConnected(res !== 'failed'));
    }
  }, []);

  const handleToggleMicMute = () => {
    const next = !micMuted;
    setMicMuted(next);
    voiceRef.current?.setMicMuted(next);
  };

  const handleToggleSpeakResponses = () => {
    void handleUpdateSettings({ speakResponses: !db.settings.speakResponses });
  };

  const handleInterrupt = () => {
    chatAbortRef.current?.abort();
    setChatBusy(false);
    voiceRef.current?.interrupt();
    setAssistantState(voiceConnected ? 'listening' : 'idle');
  };

  const completedCountsByExerciseId = useMemo(() => {
    const counts: Record<string, number> = {};
    (db.practiceSessions || []).forEach((p) => {
      counts[p.exerciseId] = (counts[p.exerciseId] || 0) + 1;
    });
    return counts;
  }, [db.practiceSessions]);

  const audioLevelRef = voiceRef.current?.audioLevelRef || fallbackAudioLevelRef;
  const openRhythmCount = (db.rhythmTasks || []).filter((t) => !t.completed).length;

  return (
    <div className="h-screen w-screen sivam-shell-bg flex flex-col md:flex-row md:p-3 md:gap-3 overflow-hidden">
      {/* DESKTOP LEFT NAVIGATION RAIL — HerbaRAJ-Inspired Floating Rounded Sidebar (Coastal Calm) */}
      <aside className="hidden md:flex w-60 shrink-0 sivam-nav-rail rounded-3xl border border-sanctuary-mist/15 flex-col justify-between p-4 text-sanctuary-light">
        <div className="space-y-5 overflow-y-auto pr-0.5">
          {/* Brand Header */}
          <div className="flex items-center justify-between gap-2 px-1.5 pt-0.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <SivamBrandMark size={34} />
              <div className="min-w-0">
                <p className="text-sm font-extrabold tracking-[0.14em] text-sanctuary-light truncate">
                  SIVAM
                </p>
                <p className="text-[11px] text-sanctuary-mist/80 truncate">
                  Anbe Companion
                </p>
              </div>
            </div>
            {openRhythmCount > 0 && (
              <button
                type="button"
                onClick={() => setActivePage('rhythm')}
                title={`${openRhythmCount} open items in Rhythm & Tasks`}
                className="h-6 min-w-6 px-1.5 rounded-full bg-white/10 hover:bg-white/18 border border-sanctuary-mist/20 text-[11px] font-mono tabular-nums text-sanctuary-dew flex items-center justify-center transition cursor-pointer shrink-0"
              >
                {openRhythmCount}
              </button>
            )}
          </div>

          {/* Primary 5-Page Navigation Links */}
          <nav className="space-y-1.5" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActivePage(item.id)}
                  className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition cursor-pointer ${
                    active
                      ? 'sivam-active-nav text-sanctuary-light font-semibold border border-sanctuary-mist/25 shadow-sm'
                      : 'text-sanctuary-mist/85 hover:text-sanctuary-light hover:bg-white/6'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Profile & Safety Cards (matching HerbaRAJ sidebar bottom stack) */}
        <div className="space-y-2.5 pt-3">
          {authUser ? (
            <button
              type="button"
              onClick={() => setActivePage('settings')}
              className="w-full rounded-2xl bg-black/15 hover:bg-black/22 border border-sanctuary-mist/15 px-3.5 py-3 text-left transition cursor-pointer"
            >
              <p className="text-xs font-bold text-sanctuary-light truncate">
                {db.profile.name || authUser.displayName || 'Friend'}
              </p>
              <p className="text-[11px] text-sanctuary-mist/75 truncate mt-0.5">
                Anbe — SIVAM Sanctuary
              </p>
              <p className="text-[10px] text-sanctuary-dew/85 mt-1.5 inline-flex items-center gap-1">
                <Cloud className="w-3 h-3 shrink-0" />
                <span>Cloud sync active</span>
              </p>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSignInModalOpen(true)}
              className="w-full rounded-2xl bg-black/15 hover:bg-black/22 border border-sanctuary-mist/15 px-3.5 py-3 text-left transition cursor-pointer"
            >
              <p className="text-xs font-bold text-sanctuary-light truncate">
                {db.profile.name || 'Friend'}
              </p>
              <p className="text-[11px] text-sanctuary-mist/75 truncate mt-0.5">
                Anbe — SIVAM Sanctuary
              </p>
              <p className="text-[10px] text-sanctuary-dew/85 mt-1.5 inline-flex items-center gap-1">
                <Cloud className="w-3 h-3 shrink-0" />
                <span>Private on device · Sign in</span>
              </p>
            </button>
          )}

          <div className="rounded-2xl bg-black/15 border border-sanctuary-mist/15 p-3 space-y-2">
            <p className="text-[10px] leading-relaxed text-sanctuary-mist/80">
              AI emotional-support companion — not a therapist, doctor, or emergency service.
            </p>
            <button
              type="button"
              onClick={() => {
                setCrisisAssessment(null);
                setCrisisActive(true);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-sanctuary-amber/20 hover:bg-sanctuary-amber/30 border border-sanctuary-amber/45 text-sanctuary-light px-3 py-2 text-xs font-semibold transition cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-sanctuary-sand" />
              <span>Urgent Crisis Help</span>
            </button>
          </div>
        </div>
      </aside>

      {/* MOBILE TOP BAR */}
      <header className="md:hidden h-12 shrink-0 sivam-nav-rail border-b border-white/10 px-3 flex items-center justify-between gap-2 text-sanctuary-light">
        <div className="flex items-center gap-2 min-w-0">
          <SivamBrandMark size={26} />
          <span className="text-xs font-extrabold tracking-[0.16em] text-sanctuary-light whitespace-nowrap">
            S I V A M
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!authUser && (
            <button
              type="button"
              onClick={() => setSignInModalOpen(true)}
              className="rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-sanctuary-light transition cursor-pointer whitespace-nowrap"
            >
              Sign in
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setCrisisAssessment(null);
              setCrisisActive(true);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-sanctuary-amber/25 border border-sanctuary-amber/45 px-2.5 py-1 text-[11px] font-semibold text-sanctuary-light cursor-pointer whitespace-nowrap"
          >
            <ShieldAlert className="w-3 h-3" />
            <span>Help</span>
          </button>
        </div>
      </header>

      {/* MAIN WORKSPACE CONTENT */}
      <main
        className={`flex-1 min-w-0 min-h-0 overflow-hidden ${
          activePage !== 'home' ? 'md:rounded-3xl md:border md:border-sanctuary-mist/15' : ''
        }`}
      >
        {activePage === 'home' && (
          <CompanionHomePage
            db={db}
            mode={mode}
            onChangeMode={handleChangeMode}
            assistantState={assistantState}
            statusDetail={statusDetail}
            avatarEmotion={avatarEmotion}
            selectedMoodMode={selectedMoodMode}
            onChangeMoodMode={(m) => {
              setSelectedMoodMode(m);
              setSelectedFeelingPreset('auto');
            }}
            selectedFeelingPreset={selectedFeelingPreset}
            onChangeFeelingPreset={handleChangeFeelingPreset}
            lipSyncNonce={lipSyncNonce}
            onTriggerLipSync={() => setLipSyncNonce((n) => n + 1)}
            audioLevelRef={audioLevelRef}
            voiceConnected={voiceConnected}
            micMuted={micMuted}
            isBusy={chatBusy}
            liveDraftText={liveDraftText}
            transcript={db.messages}
            onStartVoice={handleStartVoice}
            onStopVoice={handleStopVoice}
            onToggleMicMute={handleToggleMicMute}
            onToggleSpeakResponses={handleToggleSpeakResponses}
            onInterrupt={handleInterrupt}
            onSendMessage={handleSendMessage}
            onUndoAgenticTask={handleUndoAgenticTask}
            onLogMood={async (entry) => {
              await handleLogMood(entry);
            }}
            onSaveMessageToJournal={async (text) => {
              await handleCreateJournal({
                title: 'Saved Reflection',
                content: text,
                moodEmotion: db.moodCheckIns[0]?.emotion ?? null,
                moodIntensity: db.moodCheckIns[0]?.intensity ?? null,
                followUpQuestions: ['What part of this feels most important to remember right now?'],
              });
            }}
            onCreateCustomStep={(title, detail) => {
              handleOfferNextStep({ title, detail });
            }}
            onAcceptStep={handleAcceptStep}
            onChangeStep={handleChangeStep}
            onSkipStep={handleSkipStep}
            onCompleteStep={handleCompleteStep}
            onToggleSaveStep={handleToggleSaveStep}
            onDeleteStep={handleDeleteStep}
            onStartExercise={(ex) => {
              setMode('practice');
              setActiveExercise(ex);
            }}
            isGuidingExercise={Boolean(activeExercise)}
            onToggleReducedMotion={() => {
              void handleUpdateSettings({ reducedMotion: !db.settings.reducedMotion });
            }}
            onNavigate={setActivePage}
            onOpenCrisisHelp={() => {
              setCrisisAssessment(null);
              setCrisisActive(true);
            }}
          />
        )}

        {activePage === 'pillars' && (
          <div className="h-full overflow-y-auto bg-[#F4F2EC] px-4 sm:px-6 lg:px-8 py-6">
            <div className="max-w-5xl mx-auto">
              <LifePillarsPage
                userName={db.profile.name || 'Friend'}
                language={db.settings.conversationMode || db.settings.speechLanguage || 'auto'}
                pillars={db.pillars || DEFAULT_CORE_PILLARS}
                tasks={db.rhythmTasks || []}
                anchors={db.dailyAnchors || []}
                receipts={db.resilienceReceipts || []}
                journals={db.journalEntries}
                moodCheckIns={db.moodCheckIns}
                onAddPillar={handleAddPillar}
                onUpdatePillar={handleUpdatePillar}
                onToggleArchivePillar={handleToggleArchivePillar}
                onAddPillarGoal={(pillarId, title, steps) => {
                  handleAddPillarGoal(pillarId, title, steps, 'manual');
                }}
                onTogglePillarGoal={handleTogglePillarGoal}
                onTogglePillarGoalStep={handleTogglePillarGoalStep}
                onDeletePillarGoal={handleDeletePillarGoal}
                onSendStepToRhythm={(title, flow, pillarId) => {
                  handleAddRhythmTask(title, flow, pillarId, 'manual', {
                    queueStatus: 'approved',
                    scheduledDay: 'today',
                  });
                }}
                onNavigate={setActivePage}
              />
            </div>
          </div>
        )}

        {activePage === 'rhythm' && (
          <div className="h-full overflow-y-auto bg-[#F4F2EC] px-4 sm:px-6 lg:px-8 py-6">
            <div className="max-w-5xl mx-auto">
              <RhythmTasksPage
                pillars={db.pillars || DEFAULT_CORE_PILLARS}
                tasks={db.rhythmTasks || []}
                anchors={db.dailyAnchors || []}
                moodCheckIns={db.moodCheckIns}
                micLanguage={db.settings.micLanguage || 'en-IN'}
                onAddTask={(title, flow, pillar, source, extras) => {
                  handleAddRhythmTask(title, flow, pillar, source, extras);
                }}
                onToggleTask={handleToggleRhythmTask}
                onUpdateTask={handleUpdateRhythmTask}
                onDeleteTask={handleDeleteRhythmTask}
                onApproveQueuedTask={handleApproveQueuedTask}
                onSnoozeTask={handleSnoozeRhythmTask}
                onAddAnchor={handleAddDailyAnchor}
                onToggleAnchorDate={handleToggleAnchorDate}
                onDeleteAnchor={handleDeleteDailyAnchor}
                onTriggerNudgeBanner={(message, tone) => {
                  setNudgeToast({ text: message, tone });
                }}
              />
            </div>
          </div>
        )}

        {activePage === 'journal' && (
          <div className="h-full overflow-y-auto bg-[#F4F2EC] px-4 sm:px-6 lg:px-8 py-6">
            <div className="max-w-5xl mx-auto">
              <JournalPage
                db={db}
                onCreateEntry={handleCreateJournal}
                onUpdateEntry={handleUpdateJournal}
                onDeleteEntry={handleDeleteJournal}
                onAddReceipt={(input) => handleAddReceipt({ ...input, source: 'manual' })}
                onDeleteReceipt={handleDeleteReceipt}
                onSaveMemory={handleAddMemory}
                onUpdateMemory={handleUpdateMemory}
                onTogglePinMemory={handleTogglePinMemory}
                onDeleteMemory={handleDeleteMemory}
                onTriggerCrisis={triggerCrisisIntervention}
              />
            </div>
          </div>
        )}

        {activePage === 'progress' && (
          <ProgressPage
            db={db}
            onLogMood={async (entry) => {
              await handleLogMood(entry);
            }}
            onDeleteMood={handleDeleteMood}
          />
        )}

        {activePage === 'exercises' && (
          <ExercisesPage
            completedCountsByExerciseId={completedCountsByExerciseId}
            onStartExercise={(ex) => {
              setMode('practice');
              setActiveExercise(ex);
            }}
          />
        )}

        {activePage === 'privacy' && (
          <PrivacyMemoryPage
            db={db}
            onToggleMemoryEnabled={(enabled) => {
              void handleUpdateSettings({ memoryEnabled: enabled });
            }}
            onAddMemory={async (text, category) => {
              await handleAddMemory(text, category);
            }}
            onUpdateMemory={handleUpdateMemory}
            onDeleteMemory={handleDeleteMemory}
            onForgetAllMemories={handleForgetAllMemories}
            onExportAllData={handleExportAllData}
            onDeleteAllData={handleDeleteAllData}
          />
        )}

        {activePage === 'settings' && (
          <div className="h-full overflow-y-auto bg-[#F4F2EC] px-4 sm:px-6 lg:px-8 py-6">
            <SivamSettingsPage
              db={db}
              isSignedIn={Boolean(authUser)}
              onUpdateProfile={handleUpdateProfile}
              onUpdateSettings={handleUpdateSettings}
              onOpenOptionalSignIn={() => setSignInModalOpen(true)}
              onSignOut={handleSignOut}
              onExportJson={handleExportAllData}
              onExportMarkdown={handleExportMarkdown}
              onClearChatHistory={handleClearChatHistory}
              onWipeMemories={handleForgetAllMemories}
              onResetAllData={handleDeleteAllData}
              onSpeakPreview={(text) => {
                voiceRef.current?.unlockAudio();
                void voiceRef.current?.speakText(
                  text,
                  db.settings.voiceName || 'Zephyr',
                  db.settings.speechLanguage || 'auto',
                  {
                    rate: db.settings.voiceRate ?? 1.0,
                    pitch: db.settings.voicePitch ?? 1.0,
                  }
                );
              }}
              onNavigate={setActivePage}
            />
          </div>
        )}

        {activePage === 'help' && (
          <HelpSafetyPage
            countryCode={db.profile.countryCode}
            onChangeCountry={(code: CountryCode) => {
              void handleUpdateProfile({ countryCode: code });
            }}
            onOpenCrisisOverlay={() => {
              setCrisisAssessment(null);
              setCrisisActive(true);
            }}
          />
        )}
      </main>

      {/* MOBILE 5-TAB BOTTOM NAVIGATION BAR */}
      <nav
        className="md:hidden h-14 shrink-0 sivam-nav-rail border-t border-white/10 px-1 grid grid-cols-5 items-center"
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActivePage(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition cursor-pointer ${
                active
                  ? 'bg-sanctuary-sand text-sanctuary-deep font-semibold'
                  : 'text-sanctuary-dew/80 hover:text-sanctuary-light'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] leading-none whitespace-nowrap">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* OPTIONAL CLOUD SYNC MODAL */}
      {signInModalOpen && (
        <OptionalSignInModal
          onClose={() => setSignInModalOpen(false)}
          onGoogleSignIn={handleGoogleSignIn}
          onEmailSignIn={handleEmailSignIn}
          onEmailSignUp={handleEmailSignUp}
          onPasswordReset={handlePasswordReset}
          authError={authError}
          authNotice={authNotice}
          busy={authBusy}
        />
      )}

      {/* INTERACTIVE GUIDED PRACTICE RUNNER */}
      {activeExercise && (
        <PracticeRunnerModal
          exercise={activeExercise}
          onClose={() => setActiveExercise(null)}
          onComplete={handleCompletePractice}
          speakEnabled={db.settings.speakResponses}
          onSpeakStep={(text) => {
            voiceRef.current?.unlockAudio();
            void voiceRef.current?.speakText(
              text,
              db.settings.voiceName || 'Zephyr',
              db.settings.speechLanguage || 'auto'
            );
          }}
        />
      )}

      {/* SEPARATE CRISIS SAFETY OVERLAY */}
      {crisisActive && (
        <CrisisSafetyOverlay
          assessment={crisisAssessment}
          countryCode={db.profile.countryCode}
          trustedContacts={db.settings.trustedContacts || []}
          onChangeCountry={(code: CountryCode) => {
            void handleUpdateProfile({ countryCode: code });
          }}
          onDismiss={() => {
            setCrisisActive(false);
            setCrisisAssessment(null);
            setAssistantState('idle');
            setStatusDetail('');
            setAvatarEmotion('calm');
          }}
        />
      )}

      {/* GENTLE IN-APP PROACTIVE NUDGE / REMINDER TOAST */}
      {nudgeToast && (
        <div className="fixed bottom-18 md:bottom-6 right-4 z-40 max-w-sm rounded-3xl border border-[#477C83]/45 bg-[#F8F4EC] shadow-xl px-4 py-3.5 flex items-start gap-3">
          <div className="w-8 h-8 rounded-2xl bg-[#477C83]/15 text-[#234653] flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4 text-[#477C83]" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#477C83]">
              Anbu Check-In
            </p>
            <p className="text-xs text-[#234653] mt-0.5 leading-relaxed">{nudgeToast.text}</p>
          </div>
          <button
            type="button"
            onClick={() => setNudgeToast(null)}
            className="p-1 text-[#668087] hover:text-[#234653]"
            aria-label="Dismiss check-in"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}

export default App;
