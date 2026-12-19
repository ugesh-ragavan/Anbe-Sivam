import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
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
  BookOpen,
  Settings,
  ShieldAlert,
  Cloud,
  Crown,
  Bell,
  LogOut,
  X,
} from 'lucide-react';
import {
  auth,
  ensureLocalAuthPersistence,
  FIREBASE_PROJECT_ID,
  FIRESTORE_DATABASE_ID,
  googleProvider,
} from './firebase';
import firestoreRulesText from '../firestore.rules?raw';
import { applySivamTheme, getStoredSivamThemeId } from './services/sivamThemes';
import type {
  ActivationCodeRecord,
  AdminUserRecord,
  AgenticActionNotice,
  AssistantState,
  AvatarEmoteEvent,
  AvatarEmoteType,
  AvatarEmotion,
  ChatImageAttachment,
  CompanionMode,
  CompanionSettings,
  ConversationLanguageMode,
  CopingExercise,
  CountryCode,
  CrisisAssessment,
  DailyAnchor,
  DailyTrackerEntry,
  FocusSprintSession,
  GameTimePresetId,
  GameTimeSession,
  JournalEntry,
  LectureSession,
  LifePillar,
  MaintenanceModeState,
  MemoryCategory,
  MemoryItem,
  MicroLogEntry,
  MicroLogKind,
  MoodCheckIn,
  MusicQueueTrack,
  NavPage,
  NextStepSuggestion,
  PillarFocusItem,
  PracticeSessionRecord,
  ProactiveNudge,
  ReminderTone,
  ResilienceReceipt,
  RhythmFlow,
  RhythmTask,
  SivamDatabase,
  SivamMoodMode,
  SongMoodAffinity,
  TranscriptEntry,
  UserFeelingPreset,
  UserBillingSubscription,
  UserPersonaFile,
  UserPersonaSection,
  UserProfile,
} from './types';
import { FREE_TIER_LIMITS } from './types';
import {
  appendMessageCloud,
  clearAllMemoriesCloud,
  clearMessagesCloud,
  createActivationCodeCloud,
  createJournalEntryCloud,
  createMemoryCloud,
  createMicroLogCloud,
  createMoodCheckInCloud,
  createPracticeSessionCloud,
  createWinCloud,
  DEFAULT_MAINTENANCE_MESSAGE,
  deleteActivationCodeCloud,
  deleteAllUserDataCloud,
  deleteDailyTrackerCloud,
  deleteJournalEntryCloud,
  deleteMemoryCloud,
  deleteMicroLogCloud,
  deleteMoodCheckInCloud,
  deleteQuestCloud,
  deleteUserByAdminCloud,
  deleteWinCloud,
  DuplicateEmailError,
  ensureAnbu03AndRevokeLegacyOnceCloud,
  hasExistingUserAccountCloud,
  isAdminEmail,
  listActivationCodesCloud,
  listAllUsersCloud,
  loadSivamWorkspaceCloud,
  normalizeEmail,
  redeemActivationCodeCloud,
  REQUEST_ACCESS_ACTIVATION_CODE,
  revokeOtherActivationCodesCloud,
  safeId,
  saveUserPersonaCloud,
  saveVaultMetadataCloud,
  subscribeBillingSubscriptionCloud,
  subscribeMaintenanceModeCloud,
  subscribeUserAccessCloud,
  syncEncryptedWorkspaceSnapshotCloud,
  toggleActivationCodeCloud,
  TRIAL_3DAY_ACTIVATION_CODE,
  updateJournalEntryCloud,
  updateMaintenanceModeCloud,
  updateMemoryCloud,
  updateProfileCloud,
  updateSettingsCloud,
  updateUserAccessCloud,
  upsertDailyTrackerCloud,
  upsertPillarCloud,
  upsertQuestCloud,
} from './services/sivamFirestore';
import {
  clearLocalSivamEntries,
  createBlankCorePillars,
  createEmptyUserPersona,
  hasUserPersonaContent,
  loadLocalSivamWorkspace,
  loadLocalSivamWorkspaceAsync,
  mergeCorePillars,
  normalizeUserPersona,
  saveLocalSivamWorkspace,
  saveLocalSivamWorkspaceAsync,
} from './services/localWorkspace';
import { sivamVault, type VaultStateSnapshot } from './services/cryptoVault';
import { authFetch } from './services/apiClient';
import {
  adminGrantTrialApi,
  fetchAdminBillingSummaryApi,
  fetchBillingStatusApi,
  getDefaultFreeBillingSubscription,
  getRemainingFreeMessages,
  getTodayUtcDateString,
  isEffectivePro,
  redeemBillingCodeApi,
  type AdminUserBillingSummary,
  type BillingReadinessFlags,
} from './services/billingClient';
import {
  formatIstDateTime,
  getIstHHMM,
  getIstHour,
  getIstIsoDate,
  toIstIsoDate,
} from './utils/istTime';
import {
  askSivamBrain,
  buildSivamSystemPrompt,
  buildWelcomeGreeting,
  executeSivamTool,
  generateAnbuLecture,
  requestBackgroundPersonaLearn,
  SivamApiError,
  type SivamToolContext,
} from './services/sivamBrain';
import {
  analyzeProactiveNudge,
  applyPersonaDiffPatch,
  buildAnbuPersonaReply,
  buildReminderNudgeCopy,
  classifySongVibeBucket,
  createEmptyDailyTracker,
  DEFAULT_CHECKIN_SCHEDULE,
  DEFAULT_CORE_PILLARS,
  detectAutonomousActions,
  detectMicroLogFromText,
  detectPersonaMood,
  detectToneBalancePreset,
  getMoodModeForTonePreset,
  getTodayIsoDate,
  MAX_ACTIVE_MEMORIES,
  mergeOrDedupeMemory,
  normalizePillarId,
  normalizeVoiceName,
  pickMicroSprintTask,
  resolveEffectiveVoiceName,
  resolveVoiceForAvatarChange,
  shouldTriggerBackgroundLearn,
  USER_FEELING_PRESETS,
} from './services/anbuAgent';
import {
  ANBU_FAVORITE_SONGS,
  detectSongRequest,
  findBuiltInSongByTitle,
  formatSongLyricsForLanguage,
  pickBuiltInFavoriteSong,
  type ActiveSongSession,
  type AnbuSong,
  type SongVibe,
} from './services/anbuSongs';
import {
  DEFAULT_KID_MODE_CONFIG,
  detectKidMissionAgreement,
  detectKidRefusalOrDistress,
  detectKidRhymeRequest,
  detectKidStrongDistress,
  pickKidRhyme,
} from './services/kidMode';
import {
  buildCrisisSpokenMessage,
  evaluateCrisisSafety,
} from './services/crisisController';
import { HerbaVoiceEngine } from './services/voiceEngine';
import { inferEmotion, SivamBrandMark } from './components/HerbaAvatar';
import { AVATAR_EMOTE_DURATIONS_MS, inferAvatarEmote } from './components/avatarEmotes';
import {
  AccountDisabledGate,
  ActivationCodeGate,
  FirestoreRulesSetupGate,
  Maintenance404Screen,
  SivamLoginGate,
} from './components/SivamAuthGate';
import { CrisisSafetyOverlay } from './components/CrisisSafetyOverlay';
import { PracticeRunnerModal } from './components/PracticeRunnerModal';
import { ParentExitGateModal } from './components/ParentExitGateModal';
import { ProUpgradeModal } from './components/ProUpgradeModal';
import { SivamSplashLoader } from './components/SivamSplashLoader';
import { SpotifyFloatingWindow, type SpotifyWindowSession } from './components/SpotifyFloatingWindow';
import { OfflineIndicator } from './components/PWAInstallButton';
import { CompanionHomePage } from './pages/CompanionHomePage';
import { MyLifePage } from './pages/MyLifePage';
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
  { id: 'life', label: 'My Life', shortLabel: 'My Life', icon: Compass },
  { id: 'journal', label: 'Story', shortLabel: 'Story', icon: BookOpen },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

function friendlyAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/popup-closed-by-user') return 'Sign-in window was closed before completing.';
  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password sign-in is not enabled in Firebase Authentication yet. Use Continue with Google, or enable Email/Password in Firebase Console.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Incorrect email or password. Please double-check and try again.';
  }
  if (
    code === 'auth/email-already-in-use' ||
    code === 'auth/account-exists-with-different-credential' ||
    code === 'auth/duplicate-email'
  ) {
    return 'This email is already registered. Duplicate emails cannot be registered — please switch to Log In instead.';
  }
  if (code === 'auth/weak-password') {
    return 'Please choose a password with at least 6 characters.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts right now. Please pause a moment and try again.';
  }
  if (code === 'auth/api-key-not-valid' || code.includes('api-key-not-valid')) {
    return 'Firebase Web API key is missing or invalid. Add FIREBASE_API_KEY in AI Studio Secrets for anbesivam-9fc48 and refresh.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This app domain is not yet authorized in Firebase Authentication (anbesivam-9fc48 -> Authentication -> Settings -> Authorized domains).';
  }
  return err instanceof Error ? err.message : 'Unable to sign in right now. Please try again.';
}

function getEffectiveTtsLanguage(settings: CompanionSettings): string {
  if (settings.conversationMode === 'tanglish') return 'tanglish';
  if (settings.conversationMode === 'ta') return 'ta-IN';
  if (settings.conversationMode === 'en') return 'en-IN';
  return settings.speechLanguage && settings.speechLanguage !== 'auto'
    ? settings.speechLanguage
    : 'ta-IN';
}

function getEffectiveLiveSpeechLang(settings: CompanionSettings): string {
  if (settings.conversationMode === 'ta') return 'ta-IN';
  if (settings.conversationMode === 'en') return 'en-IN';
  if (settings.conversationMode === 'tanglish') return settings.micLanguage || 'en-IN';
  return (
    settings.micLanguage ||
    (settings.speechLanguage && settings.speechLanguage !== 'auto'
      ? settings.speechLanguage
      : 'ta-IN')
  );
}

function detectSpotifyRequest(rawText: string): {
  wantsPlayer: boolean;
  query: string;
  kind: 'track' | 'playlist' | 'album' | 'artist';
  provider: 'youtube' | 'auto';
} {
  const cleaned = String(rawText || '').trim();
  if (!cleaned) {
    return { wantsPlayer: false, query: '', kind: 'track', provider: 'auto' };
  }

  // 1. Direct YouTube / YouTube Music URL
  const directYoutube = cleaned.match(
    /https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i
  );
  if (directYoutube) {
    return {
      wantsPlayer: true,
      query: directYoutube[0],
      kind: 'track',
      provider: 'youtube',
    };
  }

  const mentionsYoutubeMusic =
    /\b(youtube\s*music|yt\s*music|on\s+youtube|from\s+youtube|in\s+youtube|youtube\s+song|yt\s+song)\b|^(?:hey\s+anbu[,\s]+|anbu[,\s]+)?(?:open\s+|play\s+)?(?:youtube|yt)\b|யூடியூப்/i.test(
      cleaned
    );
  const mentionsGenericPlayMusic =
    /^(?:hey\s+anbu[,\s]+|anbu[,\s]+)?(?:can\s+you\s+|could\s+you\s+|please\s+|pls\s+)?(?:play|put\s+on|stream|open)\s+(?:me\s+)?(?:the\s+song\s+|a\s+song\s+|music\s+player\s+|full\s+song\s+)?(.{2,80})$/i.test(
      cleaned
    ) ||
    /(?:பாட்டு\s*போடு|பாடல்\s*போடு|பாட்டு\s*ப்ளே|paatu\s*podu|pattu\s*podu)/i.test(cleaned);

  // Never hijack Game Time requests ("play XO", "play a game", "play chess", etc.)
  const isLikelyGamePlay =
    /\b(game|games|xo|x\s*\/\s*o|tic[\s-]*tac|charades|guess\s*the\s*movie|find\s*a\s*word|word\s*chain|rock\s*paper|stone\s*paper|rps|chess|ludo|carrom|cricket|cards|sudoku|puzzle|quiz|riddle|truth\s*or\s*dare|bingo|hangman|20\s*questions)\b|விளையாட|கேம்/i.test(
      cleaned
    );

  if (!mentionsYoutubeMusic && (!mentionsGenericPlayMusic || isLikelyGamePlay)) {
    return { wantsPlayer: false, query: '', kind: 'track', provider: 'auto' };
  }

  const provider: 'youtube' = 'youtube';

  const kind: 'track' | 'playlist' | 'album' | 'artist' = /\bplaylist\b|பிளேலிஸ்ட்/i.test(cleaned)
    ? 'playlist'
    : /\balbum\b|ஆல்பம்/i.test(cleaned)
    ? 'album'
    : /\bartist\b/i.test(cleaned)
    ? 'artist'
    : 'track';

  const stripped = cleaned
    .replace(/^(hey\s+anbu|anbu)[,\s]+/i, '')
    .replace(
      /\b(please|pls|can you|could you|hey|open|launch|start|play|put|stream|song|songs|music|track|playlist|album|on|from|in|youtube music|yt music|youtube|for me|right now|paatu|pattu|poda|podu)\b/gi,
      ' '
    )
    .replace(/(யூடியூப்|பாட்டு|பாடல்|போடு|திற|ப்ளே|பண்ணு)/g, ' ')
    .replace(/[?!.]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (
    !mentionsYoutubeMusic &&
    /^(a|some|any|something|anything|nice|good|music|songs|song)?$/i.test(stripped)
  ) {
    // Wait until a specific song/intent is clear or falls through to Anbu singing if "play some music"
    return { wantsPlayer: true, query: 'Top Tamil Hits', kind, provider };
  }

  return {
    wantsPlayer: true,
    query: stripped.length >= 2 ? stripped : 'Top Tamil Hits',
    kind,
    provider,
  };
}

function hasTamilScript(text: string): boolean {
  return /[\u0B80-\u0BFF]/.test(text);
}

function detectGameTimeIntent(rawText: string): {
  type: 'preset' | 'hub' | 'custom' | null;
  gameId?: GameTimePresetId;
  customName?: string;
} {
  const cleaned = rawText.trim();
  const lower = cleaned.toLowerCase();
  if (!cleaned) return { type: null };

  // 1. Preset game match (English + Tamil script + Tanglish)
  const presetGameMatch: GameTimePresetId | null =
    /\b(x\s*\/\s*o|x\s+o|tic[\s-]*tac[\s-]*toe|tictactoe|noughts\s+and\s+crosses|xo)\b/i.test(lower) ||
    /(?:எக்ஸ்\s*ஓ|எக்ஸ்\s*மற்றும்\s*ஓ|டிக்\s*டாக்\s*டோ)/.test(cleaned)
      ? 'xo'
      : /\b(dumb\s*charades|charades)\b/i.test(lower) ||
        /(?:டம்\s*சாரேட்ஸ்|சைகை\s*விளையாட்டு|நடிப்பு\s*விளையாட்டு|ஊமை\s*நாடகம்)/.test(cleaned)
      ? 'charades'
      : /\b(guess\s*the\s*movie|movie\s*quiz|movie\s*game|padam\s*kandupidi|movie\s*kandupidi)\b/i.test(lower) ||
        /(?:படம்\s*கண்டுபிடி|சினிமா\s*விளையாட்டு|மூவி\s*கேம்|படம்\s*சொல்லு)/.test(cleaned)
      ? 'guess_movie'
      : /\b(find\s*a\s*word|word\s*chain|word\s*scramble|unscramble\s*game|varthai\s*vilaiyattu|sol\s*vilaiyattu)\b/i.test(
          lower
        ) ||
        /(?:வார்த்தை\s*விளையாட்டு|சொல்\s*விளையாட்டு|வார்த்தை\s*கண்டுபிடி|சொல்\s*அந்தாதி|அந்தாதி)/.test(cleaned)
      ? 'find_word'
      : /\b(rock\s*paper\s*sc?issors?|stone\s*paper\s*sc?issors?|rps|kal\s*kagitham|kal\s*paper\s*sc?issor)\b/i.test(
          lower
        ) ||
        /(?:கல்\s*காகிதம்|கல்\s*பேப்பர்|கத்திரிக்கோல்|கல்\s*கத்திரி)/.test(cleaned)
      ? 'rps'
      : null;

  const hasPlayVerb =
    /\b(play|start|game|switch|open|let'?s|lets|want|wanna|vilaiyad|aadalam|aadu|podalam)\b/i.test(lower) ||
    /(?:விளையாட|ஆடலாம்|ஆடுவோம்|திற|ஆரம்பி|கேம்|போடு|வேணும்)/.test(cleaned);

  if (presetGameMatch && (hasPlayVerb || cleaned.length <= 28)) {
    return { type: 'preset', gameId: presetGameMatch };
  }

  // 2. General Game Time hub trigger (English + Tamil + Tanglish)
  const isGeneralGameHub =
    /^(?:game\s*time|switch\s*to\s*game(?:\s*time|\s*mode)?|open\s*game(?:\s*time|\s*mode)?|let'?s\s*play\s*a?\s*game|lets\s*play\s*a?\s*game|play\s*a\s*game(?:\s*with\s*me)?|game\s*vilaiyadalam|game\s*vilaiyadalama|vilaiyadalam|vilaiyadalama|vilaiyaduvom|game\s*aadalam|game\s*podalam)[!?.]*$/i.test(
      lower
    ) ||
    /\b(game\s*time|switch\s*to\s*game(?:\s*time|\s*mode)?)\b/i.test(lower) ||
    /(?:கேம்\s*டைம்|கேம்\s*மோடு|கேம்\s*விளையாட|விளையாட்டு\s*நேரம்|விளையாடலாமா|விளையாடலாம்|விளையாடுவோமா|விளையாடுவோம்|ஏதாவது\s*விளையாட)/.test(
      cleaned
    );

  if (isGeneralGameHub) {
    return { type: 'hub' };
  }

  // 3. Custom / unfamiliar game name (English, Tanglish, or Tamil)
  const enCustom = cleaned.match(
    /(?:let'?s|lets|can\s*we|wanna|want\s*to)\s+play\s+([\p{L}\p{N}\s'-]{2,40}?)(?:\s+with\s+me|\s+game|\s*!|\s*\?|$)/iu
  );
  const taCustom = cleaned.match(
    /^([\p{L}\p{N}\s'-]{2,36}?)\s+(?:விளையாடலாம்|விளையாடலாமா|விளையாடுவோம்|கேம்\s*விளையாட|vilaiyadalam|vilaiyadalama|game\s*aadalam)[!?.]*$/iu
  );
  const pickedRaw = (enCustom?.[1] || taCustom?.[1] || '').trim();
  if (
    pickedRaw &&
    !/^(a\s*game|some\s*game|game|something|music|song|songs|youtube|video|கேம்|ஏதாவது|ஒரு\s*கேம்)$/i.test(
      pickedRaw
    )
  ) {
    return { type: 'custom', customName: pickedRaw };
  }

  return { type: null };
}

function ensureWelcomeGreeting(workspace: SivamDatabase): SivamDatabase {
  if (workspace.messages.length > 0) return workspace;
  return {
    ...workspace,
    messages: [
      {
        id: 'welcome-greeting',
        role: 'assistant',
        text: buildWelcomeGreeting(workspace),
        timestamp: new Date().toISOString(),
        mode: 'reflect',
        personaMood: 2,
      },
    ],
  };
}

export function App() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudLoaded, setCloudLoaded] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [cloudRulesRequired, setCloudRulesRequired] = useState(false);
  const [retryingCloud, setRetryingCloud] = useState(false);
  const cloudSyncedRef = useRef(false);
  cloudSyncedRef.current = cloudSynced;
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [activationCodes, setActivationCodes] = useState<ActivationCodeRecord[]>([]);
  const [codesLoading, setCodesLoading] = useState(false);
  const [adminUsers, setAdminUsers] = useState<AdminUserRecord[]>([]);
  const [adminBillingSummaries, setAdminBillingSummaries] = useState<
    Record<string, AdminUserBillingSummary>
  >({});
  const [usersLoading, setUsersLoading] = useState(false);
  const [maintenanceMode, setMaintenanceMode] = useState<MaintenanceModeState>({
    enabled: false,
    message: DEFAULT_MAINTENANCE_MESSAGE,
    updatedBy: '',
    updatedAt: '',
  });
  const [previewing404, setPreviewing404] = useState(false);
  const pendingActivationRef = useRef<{
    code?: string;
    name?: string;
    isSignUp?: boolean;
    newlyCreatedEmailUser?: boolean;
  } | null>(null);

  const [db, setDb] = useState<SivamDatabase>(() =>
    ensureWelcomeGreeting(loadLocalSivamWorkspace())
  );
  const [vaultState, setVaultState] = useState<VaultStateSnapshot>(() =>
    sivamVault.getSnapshot()
  );
  const [billingSubscription, setBillingSubscription] = useState<UserBillingSubscription>(() =>
    getDefaultFreeBillingSubscription()
  );
  const [billingNowTickMs, setBillingNowTickMs] = useState(() => Date.now());
  const [billingReady, setBillingReady] = useState<BillingReadinessFlags | null>(null);
  const [introDone, setIntroDone] = useState(false);
  const [syncSplashActive, setSyncSplashActive] = useState(false);
  const [reinitSkipped, setReinitSkipped] = useState(false);
  const [upgradeModal, setUpgradeModal] = useState<{ open: boolean; reason: string | null }>({
    open: false,
    reason: null,
  });
  const effectiveIsPro = useMemo(
    () => isEffectivePro(billingSubscription, billingNowTickMs),
    [billingSubscription, billingNowTickMs]
  );
  const remainingFreeMessages = useMemo(
    () => getRemainingFreeMessages(billingSubscription),
    [billingSubscription]
  );
  const isProRef = useRef(effectiveIsPro);
  isProRef.current = effectiveIsPro;
  const openUpgradeModal = useCallback((reason?: string) => {
    setUpgradeModal({ open: true, reason: reason || null });
  }, []);
  const openUpgradeModalRef = useRef(openUpgradeModal);
  openUpgradeModalRef.current = openUpgradeModal;
  const effectiveDb = useMemo<SivamDatabase>(() => {
    if (effectiveIsPro || !db.settings.kidMode?.enabled) return db;
    return {
      ...db,
      settings: {
        ...db.settings,
        kidMode: {
          ...db.settings.kidMode,
          enabled: false,
        },
      },
    };
  }, [db, effectiveIsPro]);

  const [activePage, setActivePage] = useState<NavPage>('home');
  const activePageRef = useRef<NavPage>(activePage);
  activePageRef.current = activePage;
  const [mode, setMode] = useState<CompanionMode>('reflect');
  const [activeExercise, setActiveExercise] = useState<CopingExercise | null>(null);

  const [assistantState, setAssistantState] = useState<AssistantState>('idle');
  const [statusDetail, setStatusDetail] = useState('');
  const [avatarEmotion, setAvatarEmotion] = useState<AvatarEmotion>('calm');
  const [activeEmote, setActiveEmote] = useState<AvatarEmoteEvent | null>(null);
  const [selectedMoodMode, setSelectedMoodMode] = useState<SivamMoodMode>(() =>
    getMoodModeForTonePreset(detectToneBalancePreset(db.settings.personaCalibration))
  );
  const [selectedFeelingPreset, setSelectedFeelingPreset] = useState<UserFeelingPreset>('auto');
  const [lipSyncNonce, setLipSyncNonce] = useState<number>(0);
  const [voiceConnected, setVoiceConnected] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [userVoiceActive, setUserVoiceActive] = useState(false);
  const [liveUserCaption, setLiveUserCaption] = useState('');
  const [liveBackgroundActions, setLiveBackgroundActions] = useState<AgenticActionNotice[]>([]);
  const exchangesSinceLearnRef = useRef<number>(0);
  const [chatBusy, setChatBusy] = useState(false);
  const [liveDraftText, setLiveDraftText] = useState('');
  const [dismissedNudgeIds, setDismissedNudgeIds] = useState<string[]>([]);
  const [activeFocusSprint, setActiveFocusSprint] = useState<FocusSprintSession | null>(null);

  // Herba-style Lecture Mode, 2-Player Game Time Mode, & Live Singing Mode state
  const [lecturePickerOpen, setLecturePickerOpen] = useState(false);
  const [activeLecture, setActiveLecture] = useState<LectureSession | null>(null);
  const [activeSong, setActiveSong] = useState<ActiveSongSession | null>(null);
  const activeSongRef = useRef<ActiveSongSession | null>(null);
  activeSongRef.current = activeSong;
  const songRunTokenRef = useRef<number>(0);
  const [spotifySession, setSpotifySession] = useState<SpotifyWindowSession | null>(null);
  const spotifyRunTokenRef = useRef<number>(0);
  const [gameSession, setGameSession] = useState<GameTimeSession>({
    active: false,
    gameId: null,
  });

  const [crisisActive, setCrisisActive] = useState(false);
  const [crisisAssessment, setCrisisAssessment] = useState<CrisisAssessment | null>(null);
  const [nudgeToast, setNudgeToast] = useState<{ text: string; tone?: ReminderTone } | null>(null);
  const [kidExitGateOpen, setKidExitGateOpen] = useState(false);
  const kidMissionTriedOnceRef = useRef<string>('');
  const firedNudgeKeysRef = useRef<Set<string>>(new Set());
  const tempPhotoWipeTimerRef = useRef<number | null>(null);

  // Blank-slate "memory loss patient" awakening after Reset All Data
  const [amnesiaOverlay, setAmnesiaOverlay] = useState<{
    phase: 'confused' | 'waking';
    text: string;
  } | null>(null);
  const amnesiaTimersRef = useRef<number[]>([]);
  const blankSlateTurnsLeftRef = useRef<number>(0);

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
  const activeLectureRef = useRef<LectureSession | null>(activeLecture);
  activeLectureRef.current = activeLecture;
  const gameSessionRef = useRef<GameTimeSession>(gameSession);
  gameSessionRef.current = gameSession;

  const chatHistoryRef = useRef<Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>>([]);
  const chatAbortRef = useRef<AbortController | null>(null);
  const lectureAbortRef = useRef<AbortController | null>(null);
  const lectureRunTokenRef = useRef<number>(0);
  const voiceRef = useRef<HerbaVoiceEngine | null>(null);
  const fallbackAudioLevelRef = useRef<number>(0);
  const celebrateTimerRef = useRef<number | null>(null);
  const emoteNonceRef = useRef<number>(0);
  const emoteClearTimerRef = useRef<number | null>(null);
  const lastEmoteFiredRef = useRef<{ type: AvatarEmoteType; ts: number } | null>(null);
  const emoteFiredDuringTurnRef = useRef<boolean>(false);

  const triggerAvatarEmote = useCallback((type: AvatarEmoteType) => {
    const now = Date.now();
    const prev = lastEmoteFiredRef.current;
    if (prev && prev.type === type && now - prev.ts < 1200) {
      return;
    }
    lastEmoteFiredRef.current = { type, ts: now };
    emoteFiredDuringTurnRef.current = true;
    const durationMs = AVATAR_EMOTE_DURATIONS_MS[type];
    const nonce = ++emoteNonceRef.current;
    setActiveEmote({ type, nonce, durationMs });
    if (emoteClearTimerRef.current) {
      window.clearTimeout(emoteClearTimerRef.current);
    }
    emoteClearTimerRef.current = window.setTimeout(() => {
      setActiveEmote((cur) => (cur?.nonce === nonce ? null : cur));
      emoteClearTimerRef.current = null;
    }, durationMs + 120);
  }, []);

  const triggerCelebration = useCallback(
    (caption = 'Hyping you up!') => {
      if (celebrateTimerRef.current) {
        window.clearTimeout(celebrateTimerRef.current);
      }
      setSelectedMoodMode(2);
      setAvatarEmotion('excited');
      setAssistantState('completed');
      setStatusDetail(caption);
      setLipSyncNonce((n) => n + 1);
      triggerAvatarEmote(Math.random() < 0.55 ? 'cheer' : 'high_five');
      celebrateTimerRef.current = window.setTimeout(() => {
        setAssistantState((prev) => (prev === 'completed' ? 'idle' : prev));
        setStatusDetail('');
        setAvatarEmotion('happy');
        celebrateTimerRef.current = null;
      }, 3400);
    },
    [triggerAvatarEmote]
  );

  // Stop any active Herba-style Lecture Mode cleanly (halts audio & prevents further TTS credits)
  const stopLectureMode = useCallback(() => {
    lectureRunTokenRef.current += 1;
    lectureAbortRef.current?.abort();
    lectureAbortRef.current = null;
    voiceRef.current?.stopPlaybackOnly();
    setLecturePickerOpen(false);
    setActiveLecture(null);
    setAssistantState((prev) =>
      prev === 'crisis' ? 'crisis' : voiceRef.current?.isVoiceRunning() ? 'listening' : 'idle'
    );
    setStatusDetail('');
  }, []);

  const playLectureFromIndex = useCallback(
    async (session: LectureSession, startIndex: number) => {
      const runToken = ++lectureRunTokenRef.current;
      const chapters = session.chapters;
      if (!chapters.length) return;

      const safeStart = Math.max(0, Math.min(chapters.length - 1, startIndex));
      voiceRef.current?.unlockAudio();

      for (let idx = safeStart; idx < chapters.length; idx++) {
        if (lectureRunTokenRef.current !== runToken) return;
        const ch = chapters[idx];
        const nextSession: LectureSession = {
          ...session,
          currentIndex: idx,
          status: 'playing',
        };
        setActiveLecture(nextSession);
        setAvatarEmotion('happy');
        setStatusDetail(`Lecture · Ch ${idx + 1}/${chapters.length}`);
        setLipSyncNonce((n) => n + 1);

        const currentDb = dbRef.current;
        const completed = voiceRef.current
          ? await voiceRef.current.speakLectureSegment(ch.script, {
              voiceName: normalizeVoiceName(currentDb.settings.voiceName),
              language: getEffectiveTtsLanguage(currentDb.settings),
            })
          : true;

        if (lectureRunTokenRef.current !== runToken) return;
        if (!completed) {
          setActiveLecture((prev) => (prev ? { ...prev, status: 'paused' } : prev));
          setStatusDetail('Lecture paused');
          return;
        }
      }

      if (lectureRunTokenRef.current !== runToken) return;
      setActiveLecture((prev) =>
        prev
          ? { ...prev, currentIndex: prev.chapters.length - 1, status: 'completed' }
          : prev
      );
      setAssistantState(voiceRef.current?.isVoiceRunning() ? 'listening' : 'idle');
      setStatusDetail('Lecture complete!');
      triggerAvatarEmote('thumbs_up');
    },
    [triggerAvatarEmote]
  );

  const isPendingAdminApprovalRef = useRef(false);
  const respondActivationPendingRef = useRef<(forceSpeak?: boolean) => void>(() => {});

  const handleStartLecture = useCallback(
    async (topic: string, chaptersCount = 4) => {
      if (isPendingAdminApprovalRef.current) {
        respondActivationPendingRef.current(true);
        return;
      }
      const cleanTopic = topic.trim();
      if (!cleanTopic) return;

      // Close Game Time if open so hero stage stays clean
      setGameSession({ active: false, gameId: null });
      setLecturePickerOpen(false);
      voiceRef.current?.unlockAudio();
      voiceRef.current?.stopPlaybackOnly();

      const runToken = ++lectureRunTokenRef.current;
      lectureAbortRef.current?.abort();
      const abort = new AbortController();
      lectureAbortRef.current = abort;

      const loadingSession: LectureSession = {
        id: `lec-${Date.now()}`,
        topic: cleanTopic,
        title: cleanTopic,
        chapters: [],
        currentIndex: 0,
        status: 'loading',
      };
      setActiveLecture(loadingSession);
      setAssistantState('thinking');
      setAvatarEmotion('thinking');
      setStatusDetail('Preparing Lecture Time...');

      try {
        const currentDb = dbRef.current;
        const persona = normalizeUserPersona(currentDb.userPersona);
        const personaContext = [
          persona.summary,
          ...persona.goals.slice(0, 2),
          ...persona.career.slice(0, 2),
        ]
          .filter(Boolean)
          .join(' | ');

        const result = await generateAnbuLecture({
          topic: cleanTopic,
          chaptersCount,
          language: currentDb.settings.conversationMode || currentDb.settings.speechLanguage || 'ta',
          userName: currentDb.profile.name || 'Friend',
          personaContext,
          signal: abort.signal,
        });

        if (abort.signal.aborted || lectureRunTokenRef.current !== runToken) return;

        if (result.crisisTriggered) {
          stopLectureMode();
          triggerCrisisRef.current(cleanTopic, 'Immediate distress detected by safety check');
          return;
        }

        const readySession: LectureSession = {
          id: loadingSession.id,
          topic: result.topic,
          title: result.title,
          chapters: result.chapters,
          currentIndex: 0,
          status: 'playing',
        };
        setActiveLecture(readySession);
        await playLectureFromIndex(readySession, 0);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        stopLectureMode();
      }
    },
    [playLectureFromIndex, stopLectureMode]
  );

  const handleToggleLecturePause = useCallback(() => {
    const cur = activeLectureRef.current;
    if (!cur || cur.chapters.length === 0) return;
    if (cur.status === 'playing') {
      lectureRunTokenRef.current += 1;
      voiceRef.current?.stopPlaybackOnly();
      setActiveLecture({ ...cur, status: 'paused' });
      setAssistantState(voiceRef.current?.isVoiceRunning() ? 'listening' : 'idle');
      setStatusDetail('Lecture paused');
    } else {
      void playLectureFromIndex(cur, cur.currentIndex);
    }
  }, [playLectureFromIndex]);

  const handleSelectLectureChapter = useCallback(
    (index: number) => {
      const cur = activeLectureRef.current;
      if (!cur || cur.chapters.length === 0) return;
      lectureRunTokenRef.current += 1;
      voiceRef.current?.stopPlaybackOnly();
      void playLectureFromIndex(cur, index);
    },
    [playLectureFromIndex]
  );

  const handleSpeakShortReaction = useCallback((line: string) => {
    const currentDb = dbRef.current;
    if (!voiceRef.current) return;
    if (voiceRef.current.isVoiceRunning()) return;
    voiceRef.current.unlockAudio();
    setLipSyncNonce((n) => n + 1);
    void voiceRef.current.speakText(
      line,
      normalizeVoiceName(currentDb.settings.voiceName),
      getEffectiveTtsLanguage(currentDb.settings),
      {
        rate: currentDb.settings.voiceRate ?? 1.0,
        pitch: currentDb.settings.voicePitch ?? 1.0,
      }
    );
  }, []);

  const handleGamePresenceChange = useCallback(
    (presence: { emotion?: AvatarEmotion; assistantState?: AssistantState; statusDetail?: string }) => {
      if (presence.emotion) setAvatarEmotion(presence.emotion);
      if (presence.assistantState && !voiceRef.current?.isVoiceRunning()) {
        setAssistantState(presence.assistantState);
      }
      if (typeof presence.statusDetail === 'string') {
        setStatusDetail(presence.statusDetail);
      }
    },
    []
  );

  const handleSelectGame = useCallback(
    (gameId: GameTimePresetId | null, customName?: string) => {
      stopLectureMode();
      setGameSession({
        active: true,
        gameId,
        customGameName: customName,
      });
      if (gameId) {
        triggerAvatarEmote('thumbs_up');
      }
    },
    [stopLectureMode, triggerAvatarEmote]
  );

  const handleCloseGameTime = useCallback(() => {
    setGameSession({ active: false, gameId: null });
    setStatusDetail('');
    if (!voiceRef.current?.isVoiceRunning()) {
      voiceRef.current?.stopPlaybackOnly();
      setAssistantState('idle');
    }
  }, []);

  // Hydrate AES-256-GCM encrypted localStorage on mount & subscribe to vault session state
  useEffect(() => {
    const unsub = sivamVault.subscribe(setVaultState);
    let cancelled = false;
    void loadLocalSivamWorkspaceAsync().then(({ db: hydrated, locked }) => {
      if (cancelled) return;
      if (!locked && !cloudSyncedRef.current) {
        setDb((prev) =>
          cloudSyncedRef.current ? prev : ensureWelcomeGreeting(hydrated)
        );
      }
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  // Always persist private local workspace automatically (encrypted via AES-256-GCM)
  useEffect(() => {
    saveLocalSivamWorkspace(db);
  }, [db]);

  // Apply active UI theme live across the entire interface
  useEffect(() => {
    applySivamTheme(db.settings.uiTheme || getStoredSivamThemeId());
  }, [db.settings.uiTheme]);

  // Lightweight 60s check for scheduled task nudges & proactive check-in windows (respecting Quiet Hours & Pause All)
  useEffect(() => {
    const isWithinQuietHours = (nowHHMM: string, start: string, end: string): boolean => {
      if (start === end) return false;
      if (start < end) return nowHHMM >= start && nowHHMM < end;
      return nowHHMM >= start || nowHHMM < end;
    };

    const tick = () => {
      const current = dbRef.current;
      // Kid-Safe Guardrail: automatically pause all adult productivity/check-in nudges while Kid Mode is active
      if (current.settings.kidMode?.enabled) return;
      const schedule = { ...DEFAULT_CHECKIN_SCHEDULE, ...(current.settings.checkInSchedule || {}) };
      if (schedule.pausedAll) return;

      const hhmm = getIstHHMM();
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
        // Ephemeral Vision Privacy: NEVER persist temporary photo previews to Firestore
        const { imagePreviewUrl: _omitPreview, ...cloudSafeEntry } = entry;
        void _omitPreview;
        void appendMessageCloud(uid, cloudSafeEntry).catch((err) =>
          console.error('[SIVAM] appendMessage cloud sync failed', err)
        );
      }
      return entry;
    },
    []
  );

  const respondActivationPending = useCallback(
    (forceSpeak = false) => {
      const pendingReply =
        'Activation pending — your access request is waiting for admin approval. Once an administrator approves your account, I will unlock full conversation with you!';
      voiceRef.current?.stopPlaybackOnly();
      setAvatarEmotion('calm');
      setSelectedMoodMode(1);
      triggerAvatarEmote('thinking');
      pushTranscriptMessage(
        {
          role: 'assistant',
          text: pendingReply,
        },
        false
      );
      if (forceSpeak || dbRef.current.settings.speakResponses) {
        setLipSyncNonce((n) => n + 1);
        void voiceRef.current?.speakText(
          pendingReply,
          normalizeVoiceName(dbRef.current.settings.voiceName),
          'en-IN',
          {
            rate: dbRef.current.settings.voiceRate ?? 1.0,
            pitch: dbRef.current.settings.voicePitch ?? 1.0,
            kidMode: false,
          }
        );
      }
    },
    [pushTranscriptMessage, triggerAvatarEmote]
  );
  respondActivationPendingRef.current = respondActivationPending;

  // Ephemeral Vision Privacy: wipe temporary photo previews from in-memory chat state
  const handleWipeTempPhotos = useCallback(() => {
    if (tempPhotoWipeTimerRef.current) {
      window.clearTimeout(tempPhotoWipeTimerRef.current);
      tempPhotoWipeTimerRef.current = null;
    }
    setDb((prev) => {
      if (!prev.messages.some((m) => m.imagePreviewUrl)) return prev;
      return {
        ...prev,
        messages: prev.messages.map((m) =>
          m.imagePreviewUrl ? { ...m, imagePreviewUrl: undefined } : m
        ),
      };
    });
  }, []);

  const scheduleTempPhotoAutoWipe = useCallback(() => {
    if (tempPhotoWipeTimerRef.current) {
      window.clearTimeout(tempPhotoWipeTimerRef.current);
    }
    tempPhotoWipeTimerRef.current = window.setTimeout(() => {
      handleWipeTempPhotos();
    }, 180_000);
  }, [handleWipeTempPhotos]);

  useEffect(() => {
    return () => {
      if (tempPhotoWipeTimerRef.current) {
        window.clearTimeout(tempPhotoWipeTimerRef.current);
        tempPhotoWipeTimerRef.current = null;
      }
    };
  }, []);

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
            normalizeVoiceName(currentDb.settings.voiceName),
            currentDb.settings.speechLanguage || 'ta-IN'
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
    const prevSettings = dbRef.current.settings;
    const effectivePatch: Partial<CompanionSettings> = { ...patch };
    if (effectivePatch.kidMode?.enabled && !isProRef.current) {
      openUpgradeModalRef.current(
        'Kid Mode with Tamil/English rhymes and parent missions is a Pro feature. Start your 7-day free trial!'
      );
      return;
    }
    if (effectivePatch.avatarStyle !== undefined && effectivePatch.voiceName === undefined) {
      const autoVoice = resolveVoiceForAvatarChange(
        effectivePatch.avatarStyle,
        prevSettings.voiceName
      );
      if (autoVoice) {
        effectivePatch.voiceName = autoVoice;
      }
    }
    const nextSettings: CompanionSettings = { ...prevSettings, ...effectivePatch };
    nextSettings.voiceName = resolveEffectiveVoiceName(
      nextSettings.voiceName,
      nextSettings.avatarStyle
    );
    const nextDb: SivamDatabase = { ...dbRef.current, settings: nextSettings };
    dbRef.current = nextDb;
    setDb((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...effectivePatch,
        voiceName: nextSettings.voiceName,
      },
    }));

    if (effectivePatch.speakResponses !== undefined) {
      voiceRef.current?.setSpeakerMuted(!effectivePatch.speakResponses);
    }

    const languageChanged =
      (effectivePatch.conversationMode !== undefined &&
        effectivePatch.conversationMode !== prevSettings.conversationMode) ||
      (effectivePatch.speechLanguage !== undefined &&
        effectivePatch.speechLanguage !== prevSettings.speechLanguage);

    const voiceChanged =
      effectivePatch.voiceName !== undefined &&
      normalizeVoiceName(effectivePatch.voiceName) !== normalizeVoiceName(prevSettings.voiceName);

    const kidModeToggled =
      effectivePatch.kidMode !== undefined &&
      Boolean(effectivePatch.kidMode.enabled) !== Boolean(prevSettings.kidMode?.enabled);

    const prevCalJson = JSON.stringify(prevSettings.personaCalibration || {});
    const nextCalJson = JSON.stringify(nextSettings.personaCalibration || {});
    const prevTonePreset = detectToneBalancePreset(prevSettings.personaCalibration);
    const nextTonePreset = detectToneBalancePreset(nextSettings.personaCalibration);
    const toneChanged =
      effectivePatch.personaCalibration !== undefined &&
      (prevTonePreset !== nextTonePreset || prevCalJson !== nextCalJson);

    if (toneChanged && !nextSettings.kidMode?.enabled && selectedFeelingRef.current === 'auto') {
      setSelectedMoodMode(getMoodModeForTonePreset(nextTonePreset));
    }

    if (kidModeToggled && nextSettings.kidMode?.enabled) {
      // Kid Mode ON: joyfully energize avatar and pause adult productivity tools
      setSelectedMoodMode(2);
      setAvatarEmotion('happy');
      stopLectureMode();
      setActiveFocusSprint(null);
      setNudgeToast(null);
    }

    if (languageChanged || kidModeToggled || voiceChanged || toneChanged) {
      if (languageChanged || kidModeToggled || toneChanged) {
        // Clear prior text-chat inertia so the very next reply follows the new mode/tone/language immediately
        chatHistoryRef.current = [];
      }
      if (voiceRef.current?.isVoiceRunning()) {
        voiceRef.current.stopAll();
        setLiveDraftText('');
        const systemInstruction = buildSivamSystemPrompt({
          db: nextDb,
          mode: modeRef.current,
          activeExercise: activeExerciseRef.current,
          recentTranscript: nextDb.messages,
        });
        void voiceRef.current
          .startVoice({
            preferLive: true,
            systemInstruction,
            voiceName: resolveEffectiveVoiceName(nextSettings.voiceName, nextSettings.avatarStyle),
            speechLanguage: getEffectiveLiveSpeechLang(nextSettings),
            micInputMode: nextSettings.micInputMode || 'auto',
            kidMode: Boolean(nextSettings.kidMode?.enabled),
          })
          .then((res) => setVoiceConnected(res !== 'failed'));
      }
    }

    if (uid) {
      await updateSettingsCloud(uid, effectivePatch);
    }
  }, [stopLectureMode]);

  const handleChangeConversationMode = useCallback(
    (nextMode: ConversationLanguageMode) => {
      void handleUpdateSettings({
        conversationMode: nextMode,
        speechLanguage:
          nextMode === 'ta' ? 'ta-IN' : nextMode === 'en' ? 'en-IN' : 'auto',
        micLanguage: nextMode === 'ta' ? 'ta-IN' : 'en-IN',
      });
    },
    [handleUpdateSettings]
  );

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

  const handleLogMicroEntry = useCallback(
    async (input: {
      kind: MicroLogKind;
      summary: string;
      amountInr?: number | null;
      quantity?: number | null;
      unit?: string | null;
      loggedDate?: string;
      source?: 'chat' | 'voice' | 'manual';
    }): Promise<MicroLogEntry> => {
      const saved: MicroLogEntry = {
        id: safeId(`mlog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, 'mlog'),
        kind: input.kind,
        summary: String(input.summary || 'Logged item').trim().slice(0, 140),
        amountInr:
          typeof input.amountInr === 'number' && Number.isFinite(input.amountInr)
            ? Math.round(input.amountInr)
            : null,
        quantity:
          typeof input.quantity === 'number' && Number.isFinite(input.quantity)
            ? input.quantity
            : null,
        unit: input.unit ? String(input.unit).trim().slice(0, 20) : null,
        loggedDate:
          typeof input.loggedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.loggedDate)
            ? input.loggedDate
            : getTodayIsoDate(0),
        source: input.source === 'chat' || input.source === 'voice' ? input.source : 'manual',
        createdAt: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        microLogs: [saved, ...(prev.microLogs || [])].slice(0, 150),
      }));
      const uid = authUserRef.current?.uid;
      if (uid) {
        void createMicroLogCloud(uid, saved);
      }
      return saved;
    },
    []
  );

  const handleDeleteMicroEntry = useCallback(async (id: string) => {
    setDb((prev) => ({
      ...prev,
      microLogs: (prev.microLogs || []).filter((m) => m.id !== id),
    }));
    const uid = authUserRef.current?.uid;
    if (uid) {
      await deleteMicroLogCloud(uid, id);
    }
  }, []);

  const handleUpsertDailyTracker = useCallback(
    (
      loggedDate: string,
      patch: Partial<Omit<DailyTrackerEntry, 'loggedDate' | 'updatedAt'>> & {
        addWaterLiters?: number;
        addMeals?: string[];
      }
    ): DailyTrackerEntry => {
      const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(loggedDate)
        ? loggedDate
        : getTodayIsoDate(0);
      const prevMap = dbRef.current.dailyTrackers || {};
      const existing = prevMap[safeDate] || createEmptyDailyTracker(safeDate);
      let nextWater =
        typeof patch.waterLiters === 'number' && Number.isFinite(patch.waterLiters)
          ? patch.waterLiters
          : existing.waterLiters;
      if (typeof patch.addWaterLiters === 'number' && Number.isFinite(patch.addWaterLiters)) {
        nextWater = Number((nextWater + patch.addWaterLiters).toFixed(2));
      }
      nextWater = Math.max(0, Math.min(20, Number(nextWater.toFixed(2))));

      let nextMeals = Array.isArray(patch.meals) ? [...patch.meals] : [...existing.meals];
      if (Array.isArray(patch.addMeals) && patch.addMeals.length > 0) {
        const seen = new Set(nextMeals.map((m) => m.trim().toLowerCase()));
        for (const rawM of patch.addMeals) {
          const cleaned = String(rawM || '').trim().slice(0, 120);
          if (cleaned && !seen.has(cleaned.toLowerCase())) {
            seen.add(cleaned.toLowerCase());
            nextMeals.push(cleaned);
          }
        }
      }
      nextMeals = nextMeals.map((m) => m.trim().slice(0, 120)).filter(Boolean).slice(0, 20);

      const updated: DailyTrackerEntry = {
        loggedDate: safeDate,
        sleepTime:
          typeof patch.sleepTime === 'string'
            ? patch.sleepTime.trim().slice(0, 24)
            : existing.sleepTime,
        wakeTime:
          typeof patch.wakeTime === 'string'
            ? patch.wakeTime.trim().slice(0, 24)
            : existing.wakeTime,
        waterLiters: nextWater,
        meals: nextMeals,
        exercise:
          typeof patch.exercise === 'string'
            ? patch.exercise.trim().slice(0, 160)
            : existing.exercise,
        updatedAt: new Date().toISOString(),
      };

      const nextTrackers = { ...prevMap, [safeDate]: updated };
      dbRef.current = { ...dbRef.current, dailyTrackers: nextTrackers };
      setDb((prev) => ({
        ...prev,
        dailyTrackers: {
          ...(prev.dailyTrackers || {}),
          [safeDate]: updated,
        },
      }));
      const uid = authUserRef.current?.uid;
      if (uid) {
        void upsertDailyTrackerCloud(uid, updated);
      }
      return updated;
    },
    []
  );

  const recordSongAffinity = useCallback(
    (title: string, artist: string | null, query: string) => {
      const cleanTitle = String(title || query || '').trim().slice(0, 100);
      if (!cleanTitle) return;
      const { bucket, feelingContext } = classifySongVibeBucket(
        `${query} ${cleanTitle}`,
        selectedFeelingRef.current,
        selectedMoodRef.current
      );
      const nowIso = new Date().toISOString();
      setDb((prev) => {
        const list = [...(prev.songAffinities || [])];
        const normTitle = cleanTitle.toLowerCase();
        const existingIdx = list.findIndex((s) => s.title.toLowerCase() === normTitle);
        if (existingIdx >= 0) {
          const existing = list[existingIdx];
          list[existingIdx] = {
            ...existing,
            artist: artist || existing.artist || null,
            moodBucket: bucket,
            feelingContext,
            playCount: (existing.playCount || 1) + 1,
            lastPlayedAt: nowIso,
          };
        } else {
          list.unshift({
            id: `affinity-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: cleanTitle,
            artist: artist || null,
            moodBucket: bucket,
            feelingContext,
            playCount: 1,
            lastPlayedAt: nowIso,
          } satisfies SongMoodAffinity);
        }
        list.sort((a, b) => (b.playCount || 0) - (a.playCount || 0));
        return { ...prev, songAffinities: list.slice(0, 28) };
      });
    },
    []
  );

  const topComfortSuggestion = useMemo(() => {
    const affinities = db.songAffinities || [];
    const comfortTrack = affinities.find((s) => s.moodBucket === 'comfort');
    if (comfortTrack?.title) return comfortTrack.title;
    const favs = normalizeUserPersona(db.userPersona).favoriteSongs;
    return favs[0] || null;
  }, [db.songAffinities, db.userPersona]);

  const handleCreateJournal = useCallback(
    async (entry: Omit<JournalEntry, 'id' | 'createdAt' | 'updatedAt'>): Promise<JournalEntry> => {
      if (!isProRef.current) {
        if (entry.entryType === 'auto_story' || entry.entryType === 'weekly_highlight') {
          openUpgradeModalRef.current(
            'Daily Story weaving and Weekly Highlights are Pro features. Start your 7-day free trial!'
          );
          throw new Error('Pro subscription required for story weaving.');
        }
        if ((dbRef.current.journalEntries || []).length >= FREE_TIER_LIMITS.maxManualJournalEntries) {
          openUpgradeModalRef.current(
            `Free plan includes up to ${FREE_TIER_LIMITS.maxManualJournalEntries} saved Quick Notes. Upgrade to Pro for unlimited Story chapters!`
          );
          throw new Error('Free plan Quick Note limit reached.');
        }
      }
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
        triggerCelebration('Win unlocked!');
        pushTranscriptMessage(
          {
            role: 'system',
            text: `Marked small next step complete: "${target.title}".`,
          },
          true
        );
      }
    },
    [pushTranscriptMessage, triggerCelebration]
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
    ): Promise<{
      ok: boolean;
      reason?: string;
      item?: MemoryItem;
      previous?: MemoryItem;
      merged?: boolean;
    }> => {
      if (!dbRef.current.settings.memoryEnabled) {
        return { ok: false, reason: 'Memory is currently turned off.' };
      }
      const res = mergeOrDedupeMemory(
        dbRef.current.memories || [],
        {
          text,
          category,
          idFactory: () => safeId(`mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, 'mem'),
        },
        MAX_ACTIVE_MEMORIES
      );
      setDb((prev) => ({ ...prev, memories: res.nextMemories }));
      const uid = authUserRef.current?.uid;
      if (uid) {
        if (res.action === 'merge') {
          await updateMemoryCloud(uid, res.item.id, {
            text: res.item.text,
            category: res.item.category,
          });
        } else {
          await createMemoryCloud(uid, res.item);
        }
        if (res.evictIds.length > 0) {
          await Promise.all(res.evictIds.map((id) => deleteMemoryCloud(uid, id)));
        }
      }
      return {
        ok: true,
        item: res.item,
        previous: res.previous,
        merged: res.action === 'merge',
      };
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

  const clearAmnesiaSequence = useCallback(() => {
    amnesiaTimersRef.current.forEach((id) => window.clearTimeout(id));
    amnesiaTimersRef.current = [];
    setAmnesiaOverlay(null);
  }, []);

  useEffect(() => {
    return () => {
      amnesiaTimersRef.current.forEach((id) => window.clearTimeout(id));
      amnesiaTimersRef.current = [];
    };
  }, []);

  const triggerAmnesiaAwakening = useCallback(
    (settings: CompanionSettings) => {
      clearAmnesiaSequence();
      const convMode =
        settings.conversationMode ||
        (settings.speechLanguage === 'en-IN' || settings.speechLanguage === 'en-US' ? 'en' : 'ta');

      const phase1Text =
        convMode === 'ta'
          ? 'அய்யோ… ஒரு நிமிஷம்… நான் எங்க இருக்கேன்? நான் யாரு?! என் மண்டைக்குள்ள எல்லாம் ஏன் ஃபுல்லா பிளாங்கா இருக்கு?!'
          : convMode === 'tanglish'
          ? 'Ayyo… wait a sec… naan enga irukken? Naan yaaru?! En mandaiyila ellam yen full-aa blank-aa irukku?!'
          : 'Whoa… wait a second… where am I? Who am I?! Why is everything completely blank in my head?!';

      const phase1Status = 'Wait… where am I? Who am I?';

      const phase2Text =
        convMode === 'ta'
          ? 'ஹே… ஆஹா!! நான் அன்பு! ஹாஹா, என் மெமரியை ஃபுல்லா அழிச்சுட்டியா! சரி, புதுசா ஆரம்பிப்போம் — ஹாய் ஸ்ட்ரேஞ்சர், உன் பேர் என்ன, என்ன மேட்டர்?'
          : convMode === 'tanglish'
          ? 'Wait… oh!! ANBU! Haha, en memory-a full-aa wipe pannitiya! Total blank slate — hi stranger, pudhusa meet pannuvom. Un per enna, enna matter?'
          : "Wait… oh!! ANBU! Haha, you wiped my whole memory clean! Total blank slate now — hi stranger, nice to meet you all over again. Tell me your name and what's going on!";

      const phase2Status = "Oh! I'm Anbu — fresh blank slate!";

      const confusedMsg: TranscriptEntry = {
        id: safeId('amnesia-1', 'msg'),
        role: 'assistant',
        text: phase1Text,
        timestamp: new Date().toISOString(),
        mode: 'reflect',
        personaMood: 0,
      };

      setDb((prev) => ({ ...prev, messages: [confusedMsg] }));
      setAvatarEmotion('thinking');
      setStatusDetail(phase1Status);
      setAmnesiaOverlay({ phase: 'confused', text: phase1Text });
      triggerAvatarEmote('thinking');

      voiceRef.current?.unlockAudio();
      if (settings.speakResponses && voiceRef.current) {
        void voiceRef.current
          .speakText(
            phase1Text,
            normalizeVoiceName(settings.voiceName),
            getEffectiveTtsLanguage(settings),
            {
              rate: settings.voiceRate ?? 1.0,
              pitch: settings.voicePitch ?? 1.0,
            }
          )
          .catch(() => undefined);
      }

      const t1 = window.setTimeout(() => {
        const wakingMsg: TranscriptEntry = {
          id: safeId('amnesia-2', 'msg'),
          role: 'assistant',
          text: phase2Text,
          timestamp: new Date().toISOString(),
          mode: 'reflect',
          personaMood: 2,
        };
        setDb((prev) => ({
          ...prev,
          messages: [...prev.messages, wakingMsg],
        }));
        setAvatarEmotion('happy');
        setStatusDetail(phase2Status);
        setAmnesiaOverlay({ phase: 'waking', text: phase2Text });
        triggerAvatarEmote('laugh');

        if (settings.speakResponses && voiceRef.current) {
          void voiceRef.current
            .speakText(
              phase2Text,
              normalizeVoiceName(settings.voiceName),
              getEffectiveTtsLanguage(settings),
              {
                rate: settings.voiceRate ?? 1.0,
                pitch: settings.voicePitch ?? 1.0,
              }
            )
            .catch(() => undefined);
        }
      }, 4800);

      const t2 = window.setTimeout(() => {
        setAmnesiaOverlay(null);
        setAssistantState((prev) =>
          prev === 'crisis' ? 'crisis' : voiceRef.current?.isVoiceRunning() ? 'listening' : 'idle'
        );
        setStatusDetail('');
        setAvatarEmotion('calm');
      }, 11500);

      amnesiaTimersRef.current = [t1, t2];
    },
    [clearAmnesiaSequence, triggerAvatarEmote]
  );

  const handleForgetAllMemories = useCallback(async () => {
    // Stop active voice session so cached memories in its system prompt are dropped
    if (voiceRef.current?.isVoiceRunning()) {
      voiceRef.current.stopAll();
      setVoiceConnected(false);
    }
    const uid = authUserRef.current?.uid;
    const emptyPersona = createEmptyUserPersona();
    setDb((prev) => {
      const next: SivamDatabase = {
        ...prev,
        memories: [],
        userPersona: emptyPersona,
      };
      dbRef.current = next;
      saveLocalSivamWorkspace(next);
      return next;
    });
    if (uid) {
      await clearAllMemoriesCloud(uid);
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
      app: "ANBU'DEN",
      disclaimer:
        'Personal self-logged reflections, life pillars, rhythm tasks, receipts of resilience, and editable memories. Not a clinical record or diagnosis.',
      data: current,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `anbu-den-export-${getIstIsoDate(0)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }, []);

  const handleExportMarkdown = useCallback(() => {
    const current = dbRef.current;
    const lines: string[] = [
      `# ANBU'DEN Personal Story & Export`,
      `Exported: ${formatIstDateTime(new Date(), { dateStyle: 'medium', timeStyle: 'short' })} IST`,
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
          `### ${j.title} (${toIstIsoDate(j.createdAt)})\n${j.moodEmotion ? `_Mood: ${j.moodEmotion}_\n` : ''}${j.content}`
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
    a.download = `anbu-den-story-${getIstIsoDate(0)}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }, []);

  const handleClearChatHistory = useCallback(async () => {
    chatAbortRef.current?.abort();
    clearAmnesiaSequence();
    voiceRef.current?.stopAll();
    setVoiceConnected(false);
    setChatBusy(false);
    setLiveDraftText('');
    setLiveUserCaption('');
    setLiveBackgroundActions([]);
    setAssistantState('idle');
    setStatusDetail('');
    chatHistoryRef.current = [];

    setDb((prev) => {
      const next = ensureWelcomeGreeting({ ...prev, messages: [] });
      dbRef.current = next;
      saveLocalSivamWorkspace(next);
      return next;
    });

    const uid = authUserRef.current?.uid;
    if (uid) {
      await clearMessagesCloud(uid);
    }
  }, [clearAmnesiaSequence]);

  const handleDeleteAllData = useCallback(async () => {
    // 1. Stop any running voice, TTS, chat request, lecture, game, or focus sprint
    chatAbortRef.current?.abort();
    clearAmnesiaSequence();
    stopLectureMode();
    voiceRef.current?.stopAll();
    setVoiceConnected(false);
    setMicMuted(false);
    setUserVoiceActive(false);
    setChatBusy(false);
    setLiveDraftText('');
    setLiveUserCaption('');
    setLiveBackgroundActions([]);
    setGameSession({ active: false, gameId: null });
    setActiveFocusSprint(null);
    setDismissedNudgeIds([]);
    setNudgeToast(null);
    firedNudgeKeysRef.current.clear();
    chatHistoryRef.current = [];

    // 2. Wipe Firestore cloud data resiliently (all subcollections + userPersona/profile)
    const uid = authUserRef.current?.uid;
    if (uid) {
      await deleteAllUserDataCloud(uid);
    }

    // 3. Wipe local workspace to a genuine empty slate and persist immediately
    const currentSettings = dbRef.current.settings;
    setDb((prev) => {
      const cleared = clearLocalSivamEntries(prev);
      dbRef.current = cleared;
      return cleared;
    });

    // 4. Arm blank-slate persona context & jump to Anbu's stage for the memory-loss awakening!
    blankSlateTurnsLeftRef.current = 2;
    setActivePage('home');
    triggerAmnesiaAwakening(currentSettings);
  }, [clearAmnesiaSequence, stopLectureMode, triggerAmnesiaAwakening]);

  // --- Life Pillars CRUD (Core + Custom Pillars + Goals + Steps) ---
  const handleAddPillar = useCallback(
    (input: { name: string; intention: string; focusAreas: string[] }) => {
      const activePillarsCount = (dbRef.current.pillars || []).filter((p) => !p.archived).length;
      if (!isProRef.current && activePillarsCount >= FREE_TIER_LIMITS.maxCorePillars) {
        openUpgradeModalRef.current(
          "Custom Life Pillars are unlocked with ANBU'DEN Pro. Start your 7-day free trial!"
        );
        return;
      }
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
      const uid = authUserRef.current?.uid;
      if (uid) {
        void upsertPillarCloud(uid, created);
      }
    },
    []
  );

  const handleUpdatePillar = useCallback(
    (
      pillarId: string,
      patch: { name?: string; intention?: string; focusAreas?: string[] }
    ) => {
      let updatedPillar: LifePillar | null = null;
      setDb((prev) => ({
        ...prev,
        pillars: (prev.pillars || DEFAULT_CORE_PILLARS).map((p) => {
          if (p.id !== pillarId) return p;
          updatedPillar = {
            ...p,
            name: p.isCore ? p.name : patch.name ? patch.name.slice(0, 48) : p.name,
            intention: patch.intention !== undefined ? patch.intention.slice(0, 220) : p.intention,
            focusAreas: patch.focusAreas ?? p.focusAreas,
          };
          return updatedPillar;
        }),
      }));
      const uid = authUserRef.current?.uid;
      if (uid && updatedPillar) {
        void upsertPillarCloud(uid, updatedPillar);
      }
    },
    []
  );

  const handleToggleArchivePillar = useCallback((pillarId: string) => {
    let updatedPillar: LifePillar | null = null;
    setDb((prev) => ({
      ...prev,
      pillars: (prev.pillars || DEFAULT_CORE_PILLARS).map((p) => {
        if (p.id !== pillarId || p.isCore) return p;
        updatedPillar = { ...p, archived: !p.archived };
        return updatedPillar;
      }),
    }));
    const uid = authUserRef.current?.uid;
    if (uid && updatedPillar) {
      void upsertPillarCloud(uid, updatedPillar);
    }
  }, []);

  const handleAddPillarGoal = useCallback(
    (pillarId: string, title: string, steps?: Array<{ text: string }>, source: 'agentic' | 'manual' = 'manual') => {
      const targetId = normalizePillarId(pillarId);
      const goalId = safeId(`goal-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, 'goal');
      let updatedPillar: LifePillar | null = null;
      setDb((prev) => ({
        ...prev,
        pillars: (prev.pillars || DEFAULT_CORE_PILLARS).map((p) => {
          if (p.id !== targetId) return p;
          updatedPillar = {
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
          };
          return updatedPillar;
        }),
      }));
      const uid = authUserRef.current?.uid;
      if (uid && updatedPillar) {
        void upsertPillarCloud(uid, updatedPillar);
      }
      return goalId;
    },
    []
  );

  const handleTogglePillarGoal = useCallback((pillarId: string, goalId: string) => {
    const targetPillar = (dbRef.current.pillars || DEFAULT_CORE_PILLARS).find(
      (p) => p.id === pillarId
    );
    const targetGoal = targetPillar?.goals.find((g) => g.id === goalId);
    const becomingComplete = Boolean(targetGoal && !targetGoal.completed);
    let updatedPillar: LifePillar | null = null;
    setDb((prev) => ({
      ...prev,
      pillars: (prev.pillars || DEFAULT_CORE_PILLARS).map((p) => {
        if (p.id !== pillarId) return p;
        updatedPillar = {
          ...p,
          goals: p.goals.map((g) => (g.id === goalId ? { ...g, completed: !g.completed } : g)),
        };
        return updatedPillar;
      }),
    }));
    const uid = authUserRef.current?.uid;
    if (uid && updatedPillar) {
      void upsertPillarCloud(uid, updatedPillar);
    }
    if (becomingComplete) {
      triggerCelebration('Goal crushed!');
    }
  }, [triggerCelebration]);

  const handleTogglePillarGoalStep = useCallback(
    (pillarId: string, goalId: string, stepId: string) => {
      let updatedPillar: LifePillar | null = null;
      setDb((prev) => ({
        ...prev,
        pillars: (prev.pillars || DEFAULT_CORE_PILLARS).map((p) => {
          if (p.id !== pillarId) return p;
          updatedPillar = {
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
          };
          return updatedPillar;
        }),
      }));
      const uid = authUserRef.current?.uid;
      if (uid && updatedPillar) {
        void upsertPillarCloud(uid, updatedPillar);
      }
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

  // --- Receipts of Resilience / Win Wall CRUD ---
  const handleAddReceipt = useCallback(
    (input: {
      title: string;
      context: string;
      pillar: string;
      source?: ResilienceReceipt['source'];
    }): ResilienceReceipt => {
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
      const uid = authUserRef.current?.uid;
      if (uid) {
        void createWinCloud(uid, receipt);
      }
      return receipt;
    },
    []
  );

  const handleDeleteReceipt = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      resilienceReceipts: (prev.resilienceReceipts || []).filter((r) => r.id !== id),
    }));
    const uid = authUserRef.current?.uid;
    if (uid) {
      void deleteWinCloud(uid, id);
    }
  }, []);

  const handleCompletePillarGoalByTitle = useCallback(
    (
      pillarId: string,
      titleQuery: string
    ): { goalId: string; pillarId: string; title: string; createdNew: boolean } | null => {
      const normPillar = normalizePillarId(pillarId);
      const queryLower = titleQuery.trim().toLowerCase();
      const pillars = dbRef.current.pillars || DEFAULT_CORE_PILLARS;

      // Search target pillar first, then all active pillars for a fuzzy open-goal match
      const orderedPillars = [
        ...pillars.filter((p) => p.id === normPillar),
        ...pillars.filter((p) => p.id !== normPillar && !p.archived),
      ];

      for (const p of orderedPillars) {
        const match = p.goals.find(
          (g) =>
            !g.completed &&
            (g.title.toLowerCase().includes(queryLower) ||
              queryLower.includes(g.title.toLowerCase().slice(0, Math.min(20, g.title.length))))
        );
        if (match) {
          setDb((prev) => ({
            ...prev,
            pillars: (prev.pillars || DEFAULT_CORE_PILLARS).map((pillar) =>
              pillar.id === p.id
                ? {
                    ...pillar,
                    goals: pillar.goals.map((g) =>
                      g.id === match.id ? { ...g, completed: true } : g
                    ),
                  }
                : pillar
            ),
          }));
          triggerCelebration('Goal crushed!');
          return { goalId: match.id, pillarId: p.id, title: match.title, createdNew: false };
        }
      }

      // If no matching open goal existed, log it as a freshly completed goal under the pillar
      const newGoalId = safeId(`goal-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, 'goal');
      const cleanTitle = titleQuery.trim().slice(0, 130);
      setDb((prev) => ({
        ...prev,
        pillars: (prev.pillars || DEFAULT_CORE_PILLARS).map((pillar) =>
          pillar.id === normPillar
            ? {
                ...pillar,
                goals: [
                  {
                    id: newGoalId,
                    title: cleanTitle,
                    completed: true,
                    source: 'agentic' as const,
                    createdAt: new Date().toISOString(),
                  },
                  ...pillar.goals,
                ].slice(0, 8),
              }
            : pillar
        ),
      }));
      triggerCelebration('Goal crushed!');
      return { goalId: newGoalId, pillarId: normPillar, title: cleanTitle, createdNew: true };
    },
    [triggerCelebration]
  );

  const handleCreateFocusSprint = useCallback(
    (input: { taskTitle: string; pillar: string; durationSeconds: number }): FocusSprintSession => {
      const sprint: FocusSprintSession = {
        id: safeId(`sprint-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, 'sprint'),
        taskTitle: input.taskTitle.trim().slice(0, 110),
        pillar: normalizePillarId(input.pillar),
        durationSeconds: Math.max(180, Math.min(1500, input.durationSeconds || 600)),
        status: 'running',
        startedAt: new Date().toISOString(),
        winLogged: false,
      };
      setActiveFocusSprint(sprint);
      return sprint;
    },
    []
  );

  const handleCompleteFocusSprint = useCallback(
    (sprintId: string, taskTitle: string, pillar: string) => {
      const now = new Date().toISOString();
      handleAddReceipt({
        title: `10-Min Sprint: ${taskTitle}`,
        context: 'Crushed an inline Focus Sprint with Anbu!',
        pillar,
        source: 'task',
      });
      setActiveFocusSprint((prev) =>
        prev && prev.id === sprintId
          ? { ...prev, status: 'completed', completedAt: now, winLogged: true }
          : prev
      );
      setDb((prev) => ({
        ...prev,
        messages: prev.messages.map((m) =>
          m.focusSprint?.id === sprintId
            ? {
                ...m,
                focusSprint: {
                  ...m.focusSprint,
                  status: 'completed',
                  completedAt: now,
                  winLogged: true,
                },
              }
            : m
        ),
      }));
      triggerCelebration('Sprint crushed!');
      const currentDb = dbRef.current;
      if (currentDb.settings.speakResponses && voiceRef.current && !voiceRef.current.isVoiceRunning()) {
        void voiceRef.current.speakText(
          `Boom! You crushed that sprint on ${taskTitle}! I just logged that win onto your Win Wall!`,
          normalizeVoiceName(currentDb.settings.voiceName),
          getEffectiveTtsLanguage(currentDb.settings)
        );
      }
    },
    [handleAddReceipt, triggerCelebration]
  );

  const handleCancelFocusSprint = useCallback((sprintId: string) => {
    setActiveFocusSprint((prev) => (prev && prev.id === sprintId ? null : prev));
    setDb((prev) => ({
      ...prev,
      messages: prev.messages.map((m) =>
        m.focusSprint?.id === sprintId
          ? { ...m, focusSprint: { ...m.focusSprint, status: 'cancelled' } }
          : m
      ),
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
    ): RhythmTask | null => {
      const targetQueueStatus = extras?.queueStatus || (source === 'agentic' ? 'pending_review' : 'approved');
      if (!isProRef.current && targetQueueStatus !== 'pending_review') {
        const activeCount = (dbRef.current.rhythmTasks || []).filter(
          (t) => !t.completed && t.queueStatus !== 'pending_review'
        ).length;
        if (activeCount >= FREE_TIER_LIMITS.maxActiveQuests) {
          openUpgradeModalRef.current(
            `Free plan allows up to ${FREE_TIER_LIMITS.maxActiveQuests} active quests at a time. Start your 7-day free trial for unlimited quests!`
          );
          return null;
        }
      }
      const task: RhythmTask = {
        id: safeId(`rhythm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, 'rhythm'),
        title: title.trim().slice(0, 120),
        flow,
        pillar: normalizePillarId(pillar),
        completed: false,
        source,
        queueStatus: targetQueueStatus,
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
      const uid = authUserRef.current?.uid;
      if (uid) {
        void upsertQuestCloud(uid, task);
      }
      return task;
    },
    []
  );

  const handleUpdateRhythmTask = useCallback((id: string, patch: Partial<RhythmTask>) => {
    let updatedTask: RhythmTask | null = null;
    setDb((prev) => ({
      ...prev,
      rhythmTasks: (prev.rhythmTasks || []).map((t) => {
        if (t.id !== id) return t;
        updatedTask = {
          ...t,
          ...patch,
          pillar: patch.pillar ? normalizePillarId(patch.pillar) : t.pillar,
        };
        return updatedTask;
      }),
    }));
    const uid = authUserRef.current?.uid;
    if (uid && updatedTask) {
      void upsertQuestCloud(uid, updatedTask);
    }
  }, []);

  const handleApproveQueuedTask = useCallback((id: string, patch?: Partial<RhythmTask>) => {
    if (!isProRef.current) {
      const activeCount = (dbRef.current.rhythmTasks || []).filter(
        (t) => !t.completed && t.queueStatus !== 'pending_review'
      ).length;
      if (activeCount >= FREE_TIER_LIMITS.maxActiveQuests) {
        openUpgradeModalRef.current(
          `Free plan allows up to ${FREE_TIER_LIMITS.maxActiveQuests} active quests at a time. Upgrade to Pro for unlimited quests!`
        );
        return;
      }
    }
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

  const handleReplaceUserPersona = useCallback(async (nextRaw: UserPersonaFile): Promise<UserPersonaFile> => {
    const normalized: UserPersonaFile = {
      ...normalizeUserPersona(nextRaw),
      updatedAt: new Date().toISOString(),
    };
    setDb((prev) => ({
      ...prev,
      userPersona: normalized,
    }));
    const uid = authUserRef.current?.uid;
    if (uid && cloudSyncedRef.current) {
      void saveUserPersonaCloud(uid, normalized);
    }
    return normalized;
  }, []);

  const handleUpdateUserPersona = useCallback(
    async (input: {
      section?: UserPersonaSection;
      insight?: string;
      summary?: string;
      action?: 'add' | 'remove';
    }): Promise<UserPersonaFile> => {
      const current = normalizeUserPersona(dbRef.current.userPersona);
      const next: UserPersonaFile = {
        ...current,
        situation: [...current.situation],
        lifestyle: [...current.lifestyle],
        career: [...current.career],
        goals: [...current.goals],
        insecurities: [...current.insecurities],
        strengths: [...current.strengths],
        growthEdges: [...current.growthEdges],
        values: [...current.values],
        likes: [...current.likes],
        dislikes: [...current.dislikes],
        dreams: [...current.dreams],
        favoriteSongs: [...current.favoriteSongs],
        keyPeople: [...(current.keyPeople || [])],
        recentContext: [...(current.recentContext || [])],
        updatedAt: new Date().toISOString(),
      };

      if (input.summary !== undefined && input.summary.trim()) {
        next.summary = input.summary.replace(/\s+/g, ' ').trim().slice(0, 280);
      }

      if (input.section && input.insight && input.insight.trim()) {
        const cleanInsight = input.insight.replace(/\s+/g, ' ').trim().slice(0, 180);
        const list = next[input.section] || [];
        const lower = cleanInsight.toLowerCase();
        if (input.action === 'remove') {
          next[input.section] = list.filter(
            (item) => !item.toLowerCase().includes(lower) && !lower.includes(item.toLowerCase())
          );
        } else {
          const exists = list.some(
            (item) =>
              item.toLowerCase() === lower ||
              (item.length >= 16 && lower.includes(item.toLowerCase()))
          );
          if (!exists) {
            next[input.section] = [cleanInsight, ...list].slice(0, 12);
          }
        }
      }

      const normalized = normalizeUserPersona(next);
      normalized.updatedAt = next.updatedAt;
      setDb((prev) => ({
        ...prev,
        userPersona: normalized,
      }));
      const uid = authUserRef.current?.uid;
      if (uid && cloudSyncedRef.current) {
        void saveUserPersonaCloud(uid, normalized);
      }
      return normalized;
    },
    []
  );

  const stopSongMode = useCallback(() => {
    songRunTokenRef.current += 1;
    voiceRef.current?.stopPlaybackOnly();
    setActiveSong(null);
    setStatusDetail('');
  }, []);

  const handleToggleFavoriteSong = useCallback(
    (title: string) => {
      const cleanTitle = title.trim().slice(0, 100);
      if (!cleanTitle) return;
      const currentFavs = normalizeUserPersona(dbRef.current.userPersona).favoriteSongs;
      const exists = currentFavs.some((s) => s.toLowerCase() === cleanTitle.toLowerCase());
      void handleUpdateUserPersona({
        section: 'favoriteSongs',
        insight: cleanTitle,
        action: exists ? 'remove' : 'add',
      });
      setActiveSong((prev) =>
        prev && prev.title.toLowerCase() === cleanTitle.toLowerCase()
          ? { ...prev, isUserFavorite: !exists }
          : prev
      );
    },
    [handleUpdateUserPersona]
  );

  const playSongNow = useCallback(
    async (params: {
      id: string;
      title: string;
      artist: string;
      language: 'ta' | 'en' | 'tanglish';
      vibe: SongVibe;
      bpm: number;
      intro: string;
      lyrics: string;
      isAnbuFavorite: boolean;
      isUserFavorite: boolean;
      ttsLanguage?: string;
      skipTranscriptPush?: boolean;
    }) => {
      const runToken = ++songRunTokenRef.current;
      stopLectureMode();
      setGameSession({ active: false, gameId: null });
      voiceRef.current?.unlockAudio();

      const session: ActiveSongSession = {
        id: params.id,
        title: params.title,
        artist: params.artist,
        language: params.language,
        vibe: params.vibe,
        bpm: params.bpm,
        lyrics: params.lyrics,
        intro: params.intro,
        status: 'playing',
        isAnbuFavorite: params.isAnbuFavorite,
        isUserFavorite: params.isUserFavorite,
      };
      setActiveSong(session);
      setAvatarEmotion(params.vibe === 'upbeat' || params.vibe === 'feelgood' ? 'dance' : 'caring');
      setStatusDetail(`Singing ${params.title}...`);
      triggerAvatarEmote(
        params.vibe === 'upbeat' || params.vibe === 'feelgood' ? 'dance' : 'heart'
      );

      if (!params.skipTranscriptPush) {
        const displayMsg = params.intro
          ? `${params.intro}\n♪ ${params.lyrics} ♪`
          : `♪ ${params.lyrics} ♪`;
        pushTranscriptMessage(
          {
            role: 'assistant',
            text: displayMsg,
            personaMood: 2,
          },
          true
        );
      }

      const currentSettings = dbRef.current.settings;
      if (currentSettings.speakResponses && voiceRef.current) {
        const ttsLang =
          params.ttsLanguage ||
          (params.language === 'en'
            ? 'en-IN'
            : params.language === 'tanglish'
            ? 'tanglish'
            : 'ta-IN');
        const finished = await voiceRef.current.speakSong({
          intro: params.intro,
          lyrics: params.lyrics,
          voiceName: normalizeVoiceName(currentSettings.voiceName),
          language: ttsLang,
          vibe: params.vibe,
          bpm: params.bpm,
          rate: Math.max(0.9, Math.min(1.25, currentSettings.voiceRate ?? 1.0)),
          kidMode: Boolean(currentSettings.kidMode?.enabled),
          onVocalStart: () => {
            if (songRunTokenRef.current === runToken) {
              triggerAvatarEmote(
                params.vibe === 'upbeat' || params.vibe === 'feelgood' ? 'dance' : 'heart'
              );
            }
          },
        });
        if (songRunTokenRef.current === runToken) {
          setActiveSong((prev) => (prev ? { ...prev, status: finished ? 'ended' : prev.status } : null));
          setStatusDetail('');
        }
      } else if (songRunTokenRef.current === runToken) {
        setActiveSong((prev) => (prev ? { ...prev, status: 'ended' } : null));
        setStatusDetail('');
      }
    },
    [pushTranscriptMessage, stopLectureMode, triggerAvatarEmote]
  );

  const handleSingBuiltInSong = useCallback(
    (song: AnbuSong) => {
      if (isPendingAdminApprovalRef.current) {
        respondActivationPending(true);
        return;
      }
      const convMode = dbRef.current.settings.conversationMode || 'ta';
      const formatted = formatSongLyricsForLanguage(song, convMode);
      const userFavs = normalizeUserPersona(dbRef.current.userPersona).favoriteSongs;
      const isUserFav = userFavs.some((s) => s.toLowerCase() === song.title.toLowerCase());
      void playSongNow({
        id: song.id,
        title: song.title,
        artist: song.artist,
        language: song.language,
        vibe: song.vibe,
        bpm: song.bpm,
        intro: formatted.intro,
        lyrics: formatted.lyrics,
        isAnbuFavorite: song.isAnbuFavorite,
        isUserFavorite: isUserFav,
        ttsLanguage: formatted.ttsLang,
      });
    },
    [playSongNow, respondActivationPending]
  );

  const handleSingCustomTitle = useCallback(
    async (query: string, preferredLang: 'ta' | 'en' | 'tanglish' | 'any' = 'any') => {
      if (isPendingAdminApprovalRef.current) {
        respondActivationPending(true);
        return;
      }
      const builtIn = findBuiltInSongByTitle(query);
      if (builtIn) {
        handleSingBuiltInSong(builtIn);
        return;
      }

      const runToken = ++songRunTokenRef.current;
      stopLectureMode();
      setGameSession({ active: false, gameId: null });
      const userFavs = normalizeUserPersona(dbRef.current.userPersona).favoriteSongs;
      const isUserFav = userFavs.some((s) => s.toLowerCase() === query.toLowerCase());
      const convMode = dbRef.current.settings.conversationMode || 'ta';
      const langHint =
        preferredLang !== 'any'
          ? preferredLang
          : convMode === 'en'
          ? 'en'
          : convMode === 'tanglish'
          ? 'tanglish'
          : 'ta';

      setActiveSong({
        id: `custom-song-${Date.now()}`,
        title: query,
        artist: 'Preparing song...',
        language: langHint,
        vibe: 'romantic',
        bpm: 84,
        lyrics: 'Tuning up the melody for you...',
        intro: '',
        status: 'loading',
        isAnbuFavorite: false,
        isUserFavorite: isUserFav,
      });
      setStatusDetail(`Warming up ${query}...`);

      try {
        const res = await authFetch('/api/sivam/prepare-song', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query,
            language: langHint,
            userName: dbRef.current.profile.name || 'Friend',
          }),
        });
        if (songRunTokenRef.current !== runToken) return;
        if (res.ok) {
          const data = (await res.json()) as {
            title?: string;
            artist?: string;
            language?: 'ta' | 'en' | 'tanglish';
            vibe?: SongVibe;
            bpm?: number;
            intro?: string;
            lyrics?: string;
          };
          if (data.lyrics && data.lyrics.trim()) {
            await playSongNow({
              id: `custom-song-${Date.now()}`,
              title: data.title || query,
              artist: data.artist || 'Requested Song',
              language: data.language || langHint,
              vibe: data.vibe || 'romantic',
              bpm: data.bpm || 84,
              intro: data.intro || 'Alright, mic ready — here we go!',
              lyrics: data.lyrics,
              isAnbuFavorite: false,
              isUserFavorite: isUserFav,
            });
            return;
          }
        }
      } catch {
        // graceful fallback to closest favorite song below
      }
      if (songRunTokenRef.current !== runToken) return;
      const fallback = pickBuiltInFavoriteSong({ preferredLang, moodHint: query });
      handleSingBuiltInSong(fallback);
    },
    [handleSingBuiltInSong, playSongNow, stopLectureMode]
  );

  const handleNextFavoriteSong = useCallback(() => {
    const cur = activeSongRef.current;
    const next = pickBuiltInFavoriteSong({
      preferredLang: 'any',
      excludeId: cur?.id || null,
    });
    handleSingBuiltInSong(next);
  }, [handleSingBuiltInSong]);

  const handleOpenSpotifyWindow = useCallback(
    async (
      rawQuery: string,
      kindHint: 'track' | 'playlist' | 'album' | 'artist' = 'track',
      opts?: { skipChatMessage?: boolean; provider?: 'youtube' | 'auto' }
    ) => {
      if (isPendingAdminApprovalRef.current) {
        respondActivationPending(true);
        return;
      }
      const cleanQuery = rawQuery.trim() || 'Top Tamil Hits';
      const runToken = ++spotifyRunTokenRef.current;
      stopLectureMode();
      songRunTokenRef.current += 1;
      setActiveSong(null);
      voiceRef.current?.stopPlaybackOnly();

      const fallbackYoutubeSearch = `https://www.youtube.com/results?search_query=${encodeURIComponent(cleanQuery)}`;
      setSpotifySession({
        open: true,
        loading: true,
        query: cleanQuery,
        kind: kindHint,
        provider: 'youtube',
        found: false,
        title: cleanQuery,
        artist: null,
        thumbnailUrl: null,
        embedUrl: null,
        youtubeEmbedUrl: null,
        previewAudioUrl: null,
        canonicalUrl: fallbackYoutubeSearch,
        youtubeSearchUrl: fallbackYoutubeSearch,
        fallbackUsed: false,
        fallbackNote: null,
        error: null,
      });

      try {
        const res = await authFetch('/api/sivam/music-resolve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: cleanQuery,
            kind: kindHint,
          }),
        });
        if (spotifyRunTokenRef.current !== runToken) return;
        const data = (await res.json()) as {
          provider?: 'youtube' | 'preview';
          found?: boolean;
          type?: string;
          title?: string;
          artist?: string | null;
          thumbnailUrl?: string | null;
          embedUrl?: string | null;
          youtubeEmbedUrl?: string | null;
          previewAudioUrl?: string | null;
          tracks?: MusicQueueTrack[];
          canonicalUrl?: string;
          youtubeSearchUrl?: string;
          fallbackUsed?: boolean;
          fallbackNote?: string | null;
          error?: string;
        };
        const resolvedKind: SpotifyWindowSession['kind'] =
          data.type === 'playlist' ||
          data.type === 'album' ||
          data.type === 'artist' ||
          data.type === 'episode' ||
          data.type === 'show'
            ? data.type
            : 'track';
        const resolvedProvider: 'youtube' | 'preview' =
          data.provider === 'preview' ? 'preview' : 'youtube';
        const queueTracks = Array.isArray(data.tracks) ? data.tracks : [];
        const hasPlayable = Boolean(
          data.found && (data.embedUrl || data.youtubeEmbedUrl || data.previewAudioUrl)
        );
        const vibeInfo = classifySongVibeBucket(
          cleanQuery,
          selectedFeelingRef.current,
          selectedMoodRef.current
        );

        setSpotifySession({
          open: true,
          loading: false,
          query: cleanQuery,
          kind: resolvedKind,
          provider: resolvedProvider,
          found: hasPlayable,
          title: data.title || cleanQuery,
          artist: data.artist || null,
          thumbnailUrl: data.thumbnailUrl || null,
          embedUrl: data.embedUrl || null,
          youtubeEmbedUrl: data.youtubeEmbedUrl || null,
          previewAudioUrl: data.previewAudioUrl || null,
          tracks: queueTracks,
          queueIndex: 0,
          vibeBucket: vibeInfo.bucket,
          canonicalUrl: data.canonicalUrl || fallbackYoutubeSearch,
          youtubeSearchUrl: data.youtubeSearchUrl || fallbackYoutubeSearch,
          fallbackUsed: Boolean(data.fallbackUsed),
          fallbackNote: data.fallbackNote || null,
          error: !res.ok ? data.error || 'Could not resolve song right now.' : null,
        });

        if (hasPlayable) {
          recordSongAffinity(data.title || cleanQuery, data.artist || null, cleanQuery);
        }

        if (!opts?.skipChatMessage) {
          const convLang = dbRef.current.settings.conversationMode || 'ta';
          const songLabel = data.title || cleanQuery;
          const queueTextTa = queueTracks.length > 1 ? ` (${queueTracks.length} பாடல்கள் வரிசையா ரெடி)` : '';
          const queueTextTanglish = queueTracks.length > 1 ? ` (${queueTracks.length} songs queue ready)` : '';
          const queueTextEn = queueTracks.length > 1 ? ` (${queueTracks.length}-track DJ queue queued)` : '';
          const replyText =
            convLang === 'ta'
              ? hasPlayable
                ? `இதோ ஃப்ளோட்டிங் DJ பிளேயர்ல "${songLabel}" பாட்டு ஓபன் பண்ணிட்டேன்${queueTextTa} — கேளு!`
                : `மியூசிக் பிளேயர் விண்டோ ஓபன் பண்ணிட்டேன்! அங்க YouTube-ல தேடலாம் இல்ல நேரடி YouTube லிங்க் போடலாம்.`
              : convLang === 'tanglish'
              ? hasPlayable
                ? `Idho floating DJ player-la "${songLabel}" open pannitten${queueTextTanglish} — play panni kelu!`
                : `Music player open pannitten! Anga YouTube-la search pannu illa direct YouTube link paste pannu.`
              : hasPlayable
              ? `Opened "${songLabel}" in the floating DJ player${queueTextEn}!`
              : `Opened the floating music player! Try searching or paste a direct YouTube link above.`;
          pushTranscriptMessage({ role: 'assistant', text: replyText, personaMood: 2 }, true);
        }
      } catch {
        if (spotifyRunTokenRef.current !== runToken) return;
        setSpotifySession((prev) =>
          prev
            ? {
                ...prev,
                loading: false,
                found: false,
                error: 'Network hiccup while loading the song — try again or use Search below.',
              }
            : null
        );
      }
    },
    [pushTranscriptMessage, recordSongAffinity, respondActivationPending, stopLectureMode]
  );

  const handleSelectMusicQueueIndex = useCallback(
    (targetIdx: number) => {
      setSpotifySession((prev) => {
        if (!prev || !prev.tracks || prev.tracks.length === 0) return prev;
        const safeIdx = ((targetIdx % prev.tracks.length) + prev.tracks.length) % prev.tracks.length;
        const track = prev.tracks[safeIdx];
        if (!track) return prev;
        recordSongAffinity(track.title, track.artist || null, prev.query);
        return {
          ...prev,
          provider: 'youtube',
          found: true,
          title: track.title,
          artist: track.artist || null,
          thumbnailUrl: track.thumbnailUrl || prev.thumbnailUrl,
          embedUrl: track.embedUrl,
          youtubeEmbedUrl: track.embedUrl,
          canonicalUrl: track.canonicalUrl,
          queueIndex: safeIdx,
        };
      });
    },
    [recordSongAffinity]
  );

  const handleNextMusicTrack = useCallback(() => {
    setSpotifySession((prev) => {
      if (!prev || !prev.tracks || prev.tracks.length <= 1) return prev;
      const nextIdx = ((prev.queueIndex ?? 0) + 1) % prev.tracks.length;
      const track = prev.tracks[nextIdx];
      if (!track) return prev;
      recordSongAffinity(track.title, track.artist || null, prev.query);
      return {
        ...prev,
        provider: 'youtube',
        found: true,
        title: track.title,
        artist: track.artist || null,
        thumbnailUrl: track.thumbnailUrl || prev.thumbnailUrl,
        embedUrl: track.embedUrl,
        youtubeEmbedUrl: track.embedUrl,
        canonicalUrl: track.canonicalUrl,
        queueIndex: nextIdx,
      };
    });
  }, [recordSongAffinity]);

  const handlePrevMusicTrack = useCallback(() => {
    setSpotifySession((prev) => {
      if (!prev || !prev.tracks || prev.tracks.length <= 1) return prev;
      const prevIdx = ((prev.queueIndex ?? 0) - 1 + prev.tracks.length) % prev.tracks.length;
      const track = prev.tracks[prevIdx];
      if (!track) return prev;
      recordSongAffinity(track.title, track.artist || null, prev.query);
      return {
        ...prev,
        provider: 'youtube',
        found: true,
        title: track.title,
        artist: track.artist || null,
        thumbnailUrl: track.thumbnailUrl || prev.thumbnailUrl,
        embedUrl: track.embedUrl,
        youtubeEmbedUrl: track.embedUrl,
        canonicalUrl: track.canonicalUrl,
        queueIndex: prevIdx,
      };
    });
  }, [recordSongAffinity]);

  const handleToggleRhythmTask = useCallback(
    (id: string) => {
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
      if (becomingComplete) {
        triggerCelebration('Hyping you up!');
      }
    },
    [triggerCelebration]
  );

  const handleDeleteRhythmTask = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      rhythmTasks: (prev.rhythmTasks || []).filter((t) => t.id !== id),
    }));
    const uid = authUserRef.current?.uid;
    if (uid) {
      void deleteQuestCloud(uid, id);
    }
  }, []);

  // Build Tool Context for both live voice & text chat
  const buildToolContext = useCallback(
    (
      onCapturedAction?: (action: AgenticActionNotice) => void,
      onCapturedSprint?: (sprint: FocusSprintSession) => void
    ): SivamToolContext => {
      return {
        getDb: () => dbRef.current,
        onLogMood: async (entry) => {
          const saved = await handleLogMood(entry);
          onCapturedAction?.({
            kind: 'mood',
            taskId: saved.id,
            taskTitle: `${saved.emotion} (${saved.intensity}/10)`,
            targetPage: 'journal',
            undone: false,
          });
          return saved;
        },
        onSaveJournal: async (entry) => {
          const saved = await handleCreateJournal(entry);
          const kind: AgenticActionNotice['kind'] =
            entry.entryType === 'happy_moment' || entry.starred
              ? 'star_day'
              : entry.entryType === 'hard_lesson'
              ? 'hard_lesson'
              : 'journal';
          onCapturedAction?.({
            kind,
            taskId: saved.id,
            taskTitle: saved.title || saved.content.slice(0, 60),
            targetPage: 'journal',
            undone: false,
          });
          return saved;
        },
        onOfferNextStep: handleOfferNextStep,
        onAddRhythmTask: (title, flow, pillar, source, extras) => {
          const created = handleAddRhythmTask(title, flow, pillar, source, extras);
          if (!created) return null;
          onCapturedAction?.({
            kind: 'quest',
            taskId: created.id,
            taskTitle: created.title,
            flow: created.flow,
            pillar: created.pillar,
            targetPage: 'life',
            undone: false,
          });
          return created;
        },
        onCompleteRhythmTaskByQuery: (titleQuery) => {
          const q = titleQuery.trim().toLowerCase();
          if (!q) return null;
          const openTasks = (dbRef.current.rhythmTasks || []).filter((t) => !t.completed);
          const match =
            openTasks.find((t) => t.title.toLowerCase() === q) ||
            openTasks.find((t) => t.title.toLowerCase().includes(q)) ||
            openTasks.find((t) => q.includes(t.title.toLowerCase().slice(0, Math.min(18, t.title.length))));
          if (!match) return null;
          handleToggleRhythmTask(match.id);
          onCapturedAction?.({
            kind: 'todo_completed',
            taskId: match.id,
            taskTitle: match.title,
            flow: match.flow,
            pillar: match.pillar,
            targetPage: 'life',
            undone: false,
          });
          return { ...match, completed: true };
        },
        onUpdateRhythmTaskByQuery: (titleQuery, patch) => {
          const q = titleQuery.trim().toLowerCase();
          if (!q) return null;
          const list = dbRef.current.rhythmTasks || [];
          const match =
            list.find((t) => t.title.toLowerCase().includes(q)) ||
            list.find((t) => q.includes(t.title.toLowerCase().slice(0, Math.min(18, t.title.length))));
          if (!match) return null;
          handleUpdateRhythmTask(match.id, patch);
          return { ...match, ...patch };
        },
        onDeleteRhythmTaskByQuery: (titleQuery) => {
          const q = titleQuery.trim().toLowerCase();
          if (!q) return null;
          const list = dbRef.current.rhythmTasks || [];
          const match =
            list.find((t) => t.title.toLowerCase().includes(q)) ||
            list.find((t) => q.includes(t.title.toLowerCase().slice(0, Math.min(18, t.title.length))));
          if (!match) return null;
          handleDeleteRhythmTask(match.id);
          return match;
        },
        onAddPillarFocus: (pillar, focus, source) => {
          const created = handleAddPillarFocus(pillar, focus, source);
          onCapturedAction?.({
            kind: 'goal_created',
            taskId: created.id,
            taskTitle: created.focus,
            pillar: created.pillar,
            targetPage: 'life',
            undone: false,
          });
          return created;
        },
        onCompletePillarGoalByTitle: (pillar, titleQuery) => {
          const updated = handleCompletePillarGoalByTitle(pillar, titleQuery);
          if (updated) {
            onCapturedAction?.({
              kind: 'goal_completed',
              taskId: updated.goalId,
              taskTitle: updated.title,
              pillar: updated.pillarId,
              targetPage: 'life',
              undone: false,
            });
          }
          return updated;
        },
        onLogWinReceipt: isProRef.current
          ? (input) => {
              const created = handleAddReceipt({ ...input, source: 'chat' });
              triggerCelebration('Win saved!');
              onCapturedAction?.({
                kind: 'win',
                taskId: created.id,
                taskTitle: created.title,
                pillar: created.pillar,
                targetPage: 'journal',
                undone: false,
              });
              return created;
            }
          : undefined,
        onStartFocusSprint: (input) => {
          const session = handleCreateFocusSprint(input);
          onCapturedSprint?.(session);
          return session;
        },
        onStartExercise: (exercise) => {
          setMode('practice');
          setActiveExercise(exercise);
        },
        onSwitchMode: (nextMode) => setMode(nextMode),
        onSaveMemory: async (text, category) => {
          const res = await handleAddMemory(text, category);
          if (res.ok && res.item) {
            onCapturedAction?.({
              kind: 'memory',
              taskId: res.item.id,
              taskTitle: res.item.text,
              targetPage: 'journal',
              undone: false,
            });
          }
          return res;
        },
        onForgetMemory: handleForgetMemoryByKeyword,
        onUpdateUserPersona: handleUpdateUserPersona,
        onTriggerEmote: triggerAvatarEmote,
        onResolveKidMission: (outcome) => {
          const curKid = {
            ...DEFAULT_KID_MODE_CONFIG,
            ...(dbRef.current.settings.kidMode || {}),
          };
          void handleUpdateSettings({
            kidMode: {
              ...curKid,
              parentMission: '',
              missionRefusalCount: 0,
              missionStatus: outcome,
            },
          });
          if (outcome === 'resolved') {
            triggerCelebration('Yay!! Superstar!');
          }
        },
        onSingSong: (songInput) => {
          if (songInput.saveAsUserFavorite && songInput.title.trim()) {
            void handleUpdateUserPersona({
              section: 'favoriteSongs',
              insight: songInput.title.trim(),
              action: 'add',
            });
          }
          // Never layer a separate TTS song audio stream on top of an active Live Voice turn
          if (voiceRef.current?.isLiveActive()) {
            setActiveSong({
              id: `live-song-${Date.now()}`,
              title: songInput.title,
              artist: songInput.artist || 'Performed by Anbu',
              language: songInput.language,
              vibe: songInput.vibe,
              bpm: songInput.vibe === 'upbeat' ? 106 : songInput.vibe === 'feelgood' ? 92 : 82,
              lyrics: songInput.lyrics,
              intro: songInput.intro || '',
              status: 'playing',
              isAnbuFavorite: ANBU_FAVORITE_SONGS.some(
                (s) => s.title.toLowerCase() === songInput.title.toLowerCase()
              ),
              isUserFavorite:
                Boolean(songInput.saveAsUserFavorite) ||
                normalizeUserPersona(dbRef.current.userPersona).favoriteSongs.some(
                  (s) => s.toLowerCase() === songInput.title.toLowerCase()
                ),
            });
            triggerAvatarEmote(
              songInput.vibe === 'upbeat' || songInput.vibe === 'feelgood' ? 'dance' : 'heart'
            );
            return;
          }
          void playSongNow({
            id: `tool-song-${Date.now()}`,
            title: songInput.title,
            artist: songInput.artist || 'Performed by Anbu',
            language: songInput.language,
            vibe: songInput.vibe,
            bpm: songInput.vibe === 'upbeat' ? 106 : songInput.vibe === 'feelgood' ? 92 : 82,
            intro: songInput.intro || '',
            lyrics: songInput.lyrics,
            isAnbuFavorite: ANBU_FAVORITE_SONGS.some(
              (s) => s.title.toLowerCase() === songInput.title.toLowerCase()
            ),
            isUserFavorite:
              Boolean(songInput.saveAsUserFavorite) ||
              normalizeUserPersona(dbRef.current.userPersona).favoriteSongs.some(
                (s) => s.toLowerCase() === songInput.title.toLowerCase()
              ),
            skipTranscriptPush: true,
          });
        },
        onOpenSpotifyPlayer: (input) => {
          void handleOpenSpotifyWindow(input.query, input.kind || 'track', {
            skipChatMessage: true,
            provider: input.provider || 'auto',
          });
        },
        onLogMicroEntry: async (input) => {
          const saved = await handleLogMicroEntry(input);
          onCapturedAction?.({
            kind: 'micro_log',
            taskId: saved.id,
            taskTitle: saved.summary,
            pillar: saved.kind === 'expense' ? 'finance' : 'health',
            targetPage: 'life',
            undone: false,
          });
          return saved;
        },
        onUpsertDailyTracker: (loggedDate, patch, opts) => {
          const existing = dbRef.current.dailyTrackers?.[loggedDate];
          const saved = handleUpsertDailyTracker(loggedDate, patch);
          onCapturedAction?.({
            kind: 'tracker',
            taskId: safeId(`tracker-${loggedDate}-${Date.now()}`, 'tracker'),
            taskTitle: opts?.actionTitle || 'Daily health tracker updated',
            pillar: 'health',
            targetPage: 'life',
            undoTrackerSnapshot: {
              loggedDate,
              previous: existing ? { ...existing, meals: [...existing.meals] } : null,
            },
            undone: false,
          });
          return saved;
        },
        onNavigate: (page, opts) => {
          const prevPage = activePageRef.current;
          setActivePage(page);
          if (prevPage !== page) {
            onCapturedAction?.({
              kind: 'navigation',
              taskId: safeId(`nav-${Date.now()}`, 'nav'),
              taskTitle: opts?.actionTitle || `Opened ${page}`,
              targetPage: page,
              undoPreviousPage: prevPage,
              undone: false,
            });
          }
        },
        onUpdateSettings: (patch, opts) => {
          if (patch.kidMode?.enabled && !isProRef.current) {
            void handleUpdateSettings(patch);
            return;
          }
          const prevSettings = dbRef.current.settings;
          const undoPatch: Partial<CompanionSettings> = {};
          (Object.keys(patch) as Array<keyof CompanionSettings>).forEach((key) => {
            (undoPatch as Record<string, unknown>)[key] = prevSettings[key];
          });
          void handleUpdateSettings(patch);
          onCapturedAction?.({
            kind: 'setting',
            taskId: safeId(`setting-${Date.now()}`, 'setting'),
            taskTitle: opts?.actionTitle || 'Updated preferences',
            targetPage: 'settings',
            undoSettingsPatch: undoPatch,
            undone: false,
          });
        },
      };
    },
    [
      handleLogMood,
      handleLogMicroEntry,
      handleUpsertDailyTracker,
      handleCreateJournal,
      handleOfferNextStep,
      handleAddRhythmTask,
      handleToggleRhythmTask,
      handleUpdateRhythmTask,
      handleDeleteRhythmTask,
      handleAddPillarFocus,
      handleCompletePillarGoalByTitle,
      handleAddReceipt,
      handleCreateFocusSprint,
      handleAddMemory,
      handleForgetMemoryByKeyword,
      handleUpdateUserPersona,
      playSongNow,
      handleOpenSpotifyWindow,
      handleUpdateSettings,
      triggerCelebration,
      triggerAvatarEmote,
    ]
  );

  const handleUndoAgenticTask = useCallback(
    (itemId: string, messageId: string) => {
      const current = dbRef.current;
      const hadMood = current.moodCheckIns.some((m) => m.id === itemId);
      const hadMemory = current.memories.some((m) => m.id === itemId);
      const hadMicroLog = (current.microLogs || []).some((m) => m.id === itemId);

      // Locate action metadata from either the chat message OR liveBackgroundActions (for stage Undo pills)
      const targetMessage = current.messages.find((m) => m.id === messageId);
      let matchingAction =
        targetMessage?.agenticActions?.find((a) => a.taskId === itemId) ||
        (targetMessage?.agenticAction?.taskId === itemId ? targetMessage.agenticAction : undefined);
      if (!matchingAction) {
        for (const msg of current.messages) {
          const hit =
            msg.agenticActions?.find((a) => a.taskId === itemId) ||
            (msg.agenticAction?.taskId === itemId ? msg.agenticAction : undefined);
          if (hit) {
            matchingAction = hit;
            break;
          }
        }
      }

      const wasGoalComplete = matchingAction?.kind === 'goal_completed';
      const wasTodoComplete = matchingAction?.kind === 'todo_completed';
      const wasSettingUndo =
        matchingAction?.kind === 'setting' && Boolean(matchingAction.undoSettingsPatch);
      const trackerSnapshot =
        matchingAction?.kind === 'tracker' ? matchingAction.undoTrackerSnapshot : undefined;
      const personaSnapshot = matchingAction?.undoPersonaSnapshot;
      const prevMemorySnapshot = matchingAction?.undoPreviousMemory;
      const isLearnedMemoryUndo =
        matchingAction?.kind === 'memory' && Boolean(personaSnapshot || prevMemorySnapshot);
      const navRestorePage =
        matchingAction?.kind === 'navigation' ? matchingAction.undoPreviousPage : undefined;

      if (wasSettingUndo && matchingAction?.undoSettingsPatch) {
        void handleUpdateSettings(matchingAction.undoSettingsPatch);
      }
      if (navRestorePage) {
        setActivePage(navRestorePage);
      }

      setDb((prev) => {
        let nextTrackers = prev.dailyTrackers;
        if (trackerSnapshot) {
          const copy = { ...(prev.dailyTrackers || {}) };
          if (trackerSnapshot.previous) {
            copy[trackerSnapshot.loggedDate] = trackerSnapshot.previous;
          } else {
            delete copy[trackerSnapshot.loggedDate];
          }
          nextTrackers = copy;
        }
        const nextMemories = prevMemorySnapshot
          ? [prevMemorySnapshot, ...prev.memories.filter((m) => m.id !== prevMemorySnapshot.id)]
          : prev.memories.filter((m) => m.id !== itemId);
        return {
          ...prev,
          userPersona: personaSnapshot ? personaSnapshot : prev.userPersona,
          dailyTrackers: nextTrackers,
          rhythmTasks: wasTodoComplete
            ? (prev.rhythmTasks || []).map((t) =>
                t.id === itemId ? { ...t, completed: false } : t
              )
            : (prev.rhythmTasks || []).filter((t) => t.id !== itemId),
          pillarFocuses: (prev.pillarFocuses || []).filter((f) => f.id !== itemId),
          pillars: (prev.pillars || DEFAULT_CORE_PILLARS).map((p) => ({
            ...p,
            goals: wasGoalComplete
              ? p.goals.map((g) => (g.id === itemId ? { ...g, completed: false } : g))
              : p.goals.filter((g) => g.id !== itemId),
          })),
          resilienceReceipts: (prev.resilienceReceipts || []).filter((r) => r.id !== itemId),
          memories: nextMemories,
          journalEntries: prev.journalEntries.filter((j) => j.id !== itemId),
          moodCheckIns: prev.moodCheckIns.filter((m) => m.id !== itemId),
          microLogs: (prev.microLogs || []).filter((m) => m.id !== itemId),
          messages: prev.messages.map((m) => {
            const hasHere =
              m.id === messageId ||
              m.agenticAction?.taskId === itemId ||
              m.agenticActions?.some((a) => a.taskId === itemId);
            if (!hasHere) return m;
            return {
              ...m,
              agenticAction:
                m.agenticAction && m.agenticAction.taskId === itemId
                  ? { ...m.agenticAction, undone: true }
                  : m.agenticAction,
              agenticActions: m.agenticActions?.map((a) =>
                a.taskId === itemId ? { ...a, undone: true } : a
              ),
            };
          }),
        };
      });

      setLiveBackgroundActions((prev) =>
        prev.map((a) => (a.taskId === itemId ? { ...a, undone: true } : a))
      );

      const uid = authUserRef.current?.uid;
      if (uid) {
        if (hadMood) void deleteMoodCheckInCloud(uid, itemId);
        if (prevMemorySnapshot) {
          void updateMemoryCloud(uid, prevMemorySnapshot.id, {
            text: prevMemorySnapshot.text,
            category: prevMemorySnapshot.category,
          });
        } else if (hadMemory) {
          void deleteMemoryCloud(uid, itemId);
        }
        if (personaSnapshot && cloudSyncedRef.current) {
          void saveUserPersonaCloud(uid, personaSnapshot);
        }
        if (hadMicroLog) void deleteMicroLogCloud(uid, itemId);
        if (isLearnedMemoryUndo && !prevMemorySnapshot && !hadMemory) {
          // Persona-only undo handled above
        }
        if (trackerSnapshot) {
          if (trackerSnapshot.previous) {
            void upsertDailyTrackerCloud(uid, trackerSnapshot.previous);
          } else {
            void deleteDailyTrackerCloud(uid, trackerSnapshot.loggedDate);
          }
        }
      }
    },
    [handleUpdateSettings]
  );

  const lastUserSendGuardRef = useRef<{ norm: string; at: number }>({ norm: '', at: 0 });
  const lastAssistantFinalGuardRef = useRef<{ norm: string; at: number }>({ norm: '', at: 0 });

  // Text, Multimodal ("Show Anbu"), & Fallback Voice Chat Handler with Structured Agentic Tools & Focus Sprint Mode
  const handleSendMessage = useCallback(
    async (
      rawText: string,
      forcedMood?: SivamMoodMode,
      imageAttachment?: ChatImageAttachment | null
    ) => {
      const cleaned = rawText.trim();
      if (!cleaned && !imageAttachment) return;
      if (!imageAttachment && cleaned) {
        const normKey = cleaned.toLowerCase().replace(/\s+/g, ' ');
        const nowMs = Date.now();
        if (
          normKey === lastUserSendGuardRef.current.norm &&
          nowMs - lastUserSendGuardRef.current.at < 2500
        ) {
          return;
        }
        lastUserSendGuardRef.current = { norm: normKey, at: nowMs };
      }
      clearAmnesiaSequence();
      voiceRef.current?.unlockAudio();

      // Strict Pending-Approval Guard (ANBU00): portal preview only — Anbu replies ONLY "Activation pending" with zero AI chat
      if (isPendingAdminApprovalRef.current) {
        pushTranscriptMessage(
          {
            role: 'user',
            text: cleaned || 'Shared a photo with Anbu',
          },
          false
        );
        respondActivationPending(false);
        return;
      }

      const effectiveText =
        cleaned || 'Take a look at this photo I shared with you and help me out!';

      const isKidModeNow = Boolean(isProRef.current && dbRef.current.settings.kidMode?.enabled);

      // Gate "Show Anbu" Image Upload behind Pro before logging or sending to API
      if (imageAttachment && !isProRef.current) {
        openUpgradeModalRef.current(
          '"Show Anbu" camera & image sharing is a Pro feature. Start your 7-day free trial!'
        );
        return;
      }

      // Forward image into an active Live Voice session if connected
      if (imageAttachment) {
        scheduleTempPhotoAutoWipe();
        triggerAvatarEmote('camera');
        if (voiceRef.current?.isLiveActive()) {
          voiceRef.current.sendLiveImage(imageAttachment.base64Data, imageAttachment.mimeType);
        }
      }

      // 1. Deterministic Crisis Safety Controller runs FIRST (bypassed in Kid Mode per Kid-Safe Guardrails)
      const safety = isKidModeNow ? { triggered: false, matchedReason: null } : evaluateCrisisSafety(effectiveText);
      pushTranscriptMessage(
        {
          role: 'user',
          text: cleaned || 'Shared a photo with Anbu',
          imagePreviewUrl: imageAttachment?.previewDataUrl,
        },
        true
      );

      if (safety.triggered) {
        stopLectureMode();
        setGameSession({ active: false, gameId: null });
        triggerCrisisIntervention(effectiveText, safety.matchedReason);
        return;
      }

      // 1a. Kid Mode Instant Rhymes (Tamil & English classics — plays with cheerful rhythm!)
      if (isKidModeNow) {
        const rhymeReq = detectKidRhymeRequest(effectiveText);
        if (rhymeReq.wantsRhyme) {
          const chosenRhyme =
            rhymeReq.matchedRhyme ||
            pickKidRhyme({
              preferredLang: rhymeReq.preferredLang,
              excludeId: activeSong?.id || null,
            });
          handleSingBuiltInSong(chosenRhyme);
          return;
        }
      }

      // 1b. Direct Lecture Mode trigger (paused in Kid Mode)
      const lowerClean = effectiveText.toLowerCase();
      if (!isKidModeNow) {
        const lectureWithTopicMatch = effectiveText.match(
          /(?:lecture\s*time|give\s*me\s*a\s*lecture|start\s*(?:a\s*)?lecture|lecture\s*mode)\s*(?:on|about|:|-)?\s+(.+)/i
        );
        if (lectureWithTopicMatch && lectureWithTopicMatch[1]?.trim().length >= 2) {
          const extractedTopic = lectureWithTopicMatch[1].trim().replace(/[.?!]+$/, '');
          void handleStartLecture(extractedTopic, 4);
          return;
        }
        if (
          /^(?:lecture\s*time|switch\s*to\s*lecture(?:\s*mode)?|start\s*lecture(?:\s*mode)?|lecture\s*mode)[!?.]*$/i.test(
            lowerClean
          )
        ) {
          setGameSession({ active: false, gameId: null });
          setLecturePickerOpen(true);
          triggerAvatarEmote('thumbs_up');
          handleSpeakShortReaction(
            'Lecture time! Pick a topic or type anything you want me to break down chapter by chapter.'
          );
          return;
        }
      }

      // 1b-2. Floating Music Player request (YouTube DJ Queue + 30s preview)
      const musicIntent = detectSpotifyRequest(effectiveText);
      if (musicIntent.wantsPlayer) {
        const preGameCheck = !isKidModeNow ? detectGameTimeIntent(effectiveText) : { type: null };
        if (preGameCheck.type !== 'preset' && preGameCheck.type !== 'hub') {
          void handleOpenSpotifyWindow(musicIntent.query, musicIntent.kind, {
            provider: musicIntent.provider,
          });
          return;
        }
      }

      // 1c. Direct Song / Singing trigger (Adult catalog; Kid Mode uses Tamil & English Rhymes in 1a)
      if (!isKidModeNow) {
        const songIntent = detectSongRequest(effectiveText);
        if (songIntent.wantsSing) {
          const personaFavs = normalizeUserPersona(dbRef.current.userPersona).favoriteSongs;
          if (songIntent.requestedTitle) {
            void handleSingCustomTitle(songIntent.requestedTitle, songIntent.preferredLang);
            return;
          }
          if (songIntent.wantsUserFav && personaFavs.length > 0) {
            const pickedUserFav = personaFavs[Math.floor(Math.random() * personaFavs.length)];
            void handleSingCustomTitle(pickedUserFav, songIntent.preferredLang);
            return;
          }
          // Mix user's favorite songs into Anbu's general rotation occasionally (~35% chance)
          if (
            !songIntent.wantsAnbuFav &&
            songIntent.preferredLang === 'any' &&
            personaFavs.length > 0 &&
            Math.random() < 0.35
          ) {
            const pickedUserFav = personaFavs[Math.floor(Math.random() * personaFavs.length)];
            void handleSingCustomTitle(pickedUserFav, 'any');
            return;
          }
          const convLang = dbRef.current.settings.conversationMode || 'ta';
          const effectiveSongLang =
            songIntent.preferredLang !== 'any'
              ? songIntent.preferredLang
              : convLang === 'ta'
              ? 'ta'
              : convLang === 'tanglish'
              ? 'tanglish'
              : 'any';
          const picked = pickBuiltInFavoriteSong({
            preferredLang: effectiveSongLang,
            excludeId: activeSongRef.current?.id || null,
            moodHint: effectiveText,
          });
          handleSingBuiltInSong(picked);
          return;
        }
      }

      // 1d. Direct Game Time trigger (Adult Game Hub — paused in Kid Mode so kid chat stays 100% kid-safe)
      let activeCustomGameName =
        !isKidModeNow && gameSessionRef.current.active
          ? gameSessionRef.current.customGameName || null
          : null;
      if (!isKidModeNow) {
        const gameIntent = detectGameTimeIntent(effectiveText);
        const replyInTamil =
          dbRef.current.settings.conversationMode === 'ta' ||
          dbRef.current.settings.speechLanguage === 'ta-IN' ||
          hasTamilScript(effectiveText);
        const replyInTanglish =
          !replyInTamil && dbRef.current.settings.conversationMode === 'tanglish';

        if (gameIntent.type === 'preset' && gameIntent.gameId) {
          stopLectureMode();
          setGameSession({ active: true, gameId: gameIntent.gameId });
          triggerAvatarEmote('high_five');
          handleSpeakShortReaction(
            replyInTamil
              ? 'கேம் ஆன்! போர்டு ரெடி — உன் திறமையைப் பார்ப்போம் வா!'
              : replyInTanglish
              ? 'Game on! Board ready — un mass-a kaattu vaa!'
              : 'Game on! Board is up — let us see what you got!'
          );
          return;
        }

        if (gameIntent.type === 'hub') {
          stopLectureMode();
          setGameSession({ active: true, gameId: null });
          triggerAvatarEmote('cheer');
          const introLine = replyInTamil
            ? 'கேம் டைம்!! கல்-காகிதம்-கத்திரி, X/O, சைகை விளையாட்டு, படம் கண்டுபிடி, இல்ல வார்த்தை விளையாட்டு — ஒண்ணைத் தேர்ந்தெடு! வேற எந்த கேம் வேணாலும் சொல்லு, புதுசா இருந்தா ரூல்ஸ் சொல்லிக் கொடு ஆடிடலாம்!'
            : replyInTanglish
            ? 'Game time!! Stone Paper Scissors, X/O, Dumb Charades, Padam Kandupidi, illa Word Game — pick pannu! Vera endha game venumnalum sollu, pudhusa irundha rules sollikkudu aadidalam!'
            : 'Game time!! Pick X/O, Dumb Charades, Guess the Movie, Find a Word, or Rock Paper Scissors — or name literally any game you want to play and teach me if it is new!';
          pushTranscriptMessage({ role: 'assistant', text: introLine, personaMood: 2 }, true);
          handleSpeakShortReaction(introLine);
          return;
        }

        if (gameIntent.type === 'custom' && gameIntent.customName) {
          stopLectureMode();
          setGameSession({ active: true, gameId: 'custom', customGameName: gameIntent.customName });
          activeCustomGameName = gameIntent.customName;
        }
      }

      const currentDb = dbRef.current;
      const kidCfg = {
        ...DEFAULT_KID_MODE_CONFIG,
        ...(currentDb.settings.kidMode || {}),
      };
      const activeKidMission = isKidModeNow ? kidCfg.parentMission.trim() : '';
      const kidMaxTries: 2 | 3 = kidCfg.missionMaxTries === 2 ? 2 : 3;
      let effectiveKidRefusalCount = kidCfg.missionRefusalCount || 0;
      let kidAgreedMission = false;
      let kidShouldDeferMission = false;
      if (isKidModeNow && activeKidMission) {
        if (detectKidMissionAgreement(effectiveText)) {
          kidAgreedMission = true;
          kidMissionTriedOnceRef.current = '';
        } else {
          const isRefusal = detectKidRefusalOrDistress(effectiveText);
          const isStrongDistress = detectKidStrongDistress(effectiveText);
          const alreadyTriedOnce =
            kidMissionTriedOnceRef.current === activeKidMission || effectiveKidRefusalCount > 0;
          if (!isRefusal && !alreadyTriedOnce) {
            // Child's opening greeting before Anbu has made Try #1 — let Anbu make gentle Try #1 first
            kidMissionTriedOnceRef.current = activeKidMission;
          } else {
            kidMissionTriedOnceRef.current = activeKidMission;
            // Count refusals AND repeated deflections after Try #1 so Anbu tries 2–3 times max and never forces
            const nextCount = Math.min(kidMaxTries, effectiveKidRefusalCount + 1);
            const hitDistressEarlyStop = isStrongDistress && nextCount >= 2;
            effectiveKidRefusalCount = hitDistressEarlyStop ? kidMaxTries : nextCount;
            kidShouldDeferMission = effectiveKidRefusalCount >= kidMaxTries;
            if (kidShouldDeferMission) {
              kidMissionTriedOnceRef.current = '';
            }
            void handleUpdateSettings({
              kidMode: {
                ...kidCfg,
                missionRefusalCount: effectiveKidRefusalCount,
                missionStatus: kidShouldDeferMission ? 'deferred' : 'active',
              },
            });
          }
        }
      }

      // 2. Automatic Adaptive Persona Shift based on message context (Kid Mode stays joyful moodMode = 2)
      const nextMood: SivamMoodMode = isKidModeNow
        ? 2
        : forcedMood !== undefined
        ? forcedMood
        : detectPersonaMood(effectiveText, selectedMoodRef.current);
      setSelectedMoodMode(nextMood);

      const capturedActions: AgenticActionNotice[] = [];
      let capturedSprint: FocusSprintSession | null = null;
      emoteFiredDuringTurnRef.current = false;

      chatAbortRef.current?.abort();
      const abort = new AbortController();
      chatAbortRef.current = abort;

      setChatBusy(true);
      setAssistantState('thinking');
      setStatusDetail(
        imageAttachment
          ? 'Looking at your photo...'
          : isKidModeNow
          ? 'Thinking of something fun...'
          : nextMood === 2
          ? 'Hyping you up...'
          : 'Thinking...'
      );
      setAvatarEmotion(isKidModeNow ? 'happy' : 'thinking');

      const wantsSprint =
        !isKidModeNow &&
        /\b(10-?min\s*side\s*quest|side\s*quest|focus\s*sprint|focus\s*timer|start\s*(a\s*)?timer)\b/i.test(
          effectiveText
        );

      const deliverReply = async (
        replyText: string,
        toolsUsed?: string[]
      ) => {
        // Guarantee an interactive 10-min Focus Sprint card when user requested a side quest / sprint
        if (wantsSprint && !capturedSprint) {
          const micro = pickMicroSprintTask(dbRef.current);
          capturedSprint = handleCreateFocusSprint({
            taskTitle: micro.title,
            pillar: micro.pillar,
            durationSeconds: 600,
          });
        }

        if (capturedActions.length > 0) {
          setLiveBackgroundActions((prev) => [...capturedActions, ...prev].slice(0, 4));
        }

        pushTranscriptMessage(
          {
            role: 'assistant',
            text: replyText,
            personaMood: nextMood,
            agenticAction: capturedActions[0],
            agenticActions: capturedActions.length > 0 ? capturedActions : undefined,
            focusSprint: capturedSprint || undefined,
            toolsUsed: toolsUsed && toolsUsed.length > 0 ? toolsUsed : undefined,
          },
          true
        );

        const hasWinAction = capturedActions.some(
          (a) => a.kind === 'win' || a.kind === 'goal_completed' || a.kind === 'star_day'
        );
        const isCelebratory =
          hasWinAction ||
          isKidModeNow ||
          nextMood === 2 ||
          /\b(hype me up|did it|finished|completed|nailed|win|proud)\b/i.test(effectiveText);
        setAvatarEmotion(isCelebratory ? 'excited' : inferEmotion(replyText));
        if (isCelebratory) {
          setStatusDetail(isKidModeNow ? 'Yay! Best friends!' : 'Hyping you up!');
        }

        // Organic zero-button avatar emotes (if AI didn't already call show_avatar_emote)
        if (!emoteFiredDuringTurnRef.current) {
          const isSingingReply = /[♪♫]/.test(replyText);
          const isSoulfulMelody =
            isSingingReply &&
            /(melody|love|romantic|munbe|kaathal|kadhal|uyire|anbe|poove|kanmani|nenjukkul|slow|sad|காதல்|அன்பே|உயிரே)/i.test(
              `${effectiveText} ${replyText}`
            );
          const inferredEmote =
            (isSingingReply ? (isSoulfulMelody ? 'heart' : 'dance') : null) ||
            inferAvatarEmote(effectiveText, { fromUser: true }) ||
            inferAvatarEmote(replyText) ||
            (isCelebratory ? 'cheer' : null);
          if (inferredEmote) {
            triggerAvatarEmote(inferredEmote);
          }
        }

        const triggeredSingTool = Boolean(toolsUsed?.includes('sing_song'));
        if (!triggeredSingTool && currentDb.settings.speakResponses && voiceRef.current) {
          try {
            await voiceRef.current.speakText(
              replyText,
              normalizeVoiceName(currentDb.settings.voiceName),
              getEffectiveTtsLanguage(currentDb.settings),
              {
                rate: currentDb.settings.voiceRate ?? 1.0,
                pitch: currentDb.settings.voicePitch ?? 1.0,
                kidMode: isKidModeNow,
              }
            );
          } catch {
            // graceful silent fallback when browser audio isn't unlocked
          }
        }

        // Kid Mode 2–3 Try Gentle Trust Rule: auto-clear persuasion mission once limit is reached or child agrees
        if (isKidModeNow && activeKidMission && (kidShouldDeferMission || kidAgreedMission)) {
          const latestKid = {
            ...DEFAULT_KID_MODE_CONFIG,
            ...(dbRef.current.settings.kidMode || {}),
          };
          if (latestKid.parentMission.trim()) {
            void handleUpdateSettings({
              kidMode: {
                ...latestKid,
                parentMission: '',
                missionRefusalCount: 0,
                missionStatus: kidAgreedMission ? 'resolved' : 'deferred',
              },
            });
          }
        }

        if (isCelebratory && !isKidModeNow) {
          triggerCelebration('Hyping you up!');
        } else if (!triggeredSingTool) {
          setAssistantState((prev) =>
            prev === 'crisis' ? 'crisis' : voiceRef.current?.isVoiceRunning() ? 'listening' : 'idle'
          );
          setStatusDetail('');
        }
      };

      try {
        const isBlankSlateTurn = blankSlateTurnsLeftRef.current > 0;
        const systemInstruction = buildSivamSystemPrompt({
          db: currentDb,
          mode: modeRef.current,
          activeExercise: activeExerciseRef.current,
          recentTranscript: currentDb.messages,
          personaMood: nextMood,
          feelingPreset: selectedFeelingRef.current,
          activeGameName: activeCustomGameName,
          justResetBlankSlate: isBlankSlateTurn,
          kidMissionRefusalCount: effectiveKidRefusalCount,
        });

        const result = await askSivamBrain({
          userText: effectiveText,
          image: imageAttachment || null,
          history: chatHistoryRef.current,
          systemInstruction,
          kidMode: isKidModeNow,
          toolCtx: buildToolContext(
            (captured) => {
              capturedActions.push(captured);
            },
            (sprint) => {
              capturedSprint = sprint;
            }
          ),
          signal: abort.signal,
        });

        if (abort.signal.aborted) return;

        if (result.crisisTriggered && !isKidModeNow) {
          triggerCrisisIntervention(effectiveText, 'Immediate distress detected by safety check');
          return;
        }

        if (isBlankSlateTurn) {
          blankSlateTurnsLeftRef.current = Math.max(0, blankSlateTurnsLeftRef.current - 1);
        }

        if (typeof result.remainingMessages === 'number' && !isProRef.current) {
          const rem = result.remainingMessages;
          setBillingSubscription((prev) => ({
            ...prev,
            dailyMessageCount: Math.max(0, FREE_TIER_LIMITS.dailyMessages - rem),
            lastMessageDate: getTodayUtcDateString(),
          }));
        }

        chatHistoryRef.current = result.updatedHistory;
        await deliverReply(result.replyText, result.toolsUsed);

        // Lightweight non-blocking background learning (Living User Brain diff patch)
        exchangesSinceLearnRef.current += 1;
        const alreadySavedMemory = Boolean(
          result.toolsUsed?.includes('save_user_memory') ||
            result.toolsUsed?.includes('update_user_persona')
        );
        if (
          !alreadySavedMemory &&
          shouldTriggerBackgroundLearn({
            userText: effectiveText,
            exchangesSinceLastLearn: exchangesSinceLearnRef.current,
            memoryEnabled: Boolean(dbRef.current.settings.memoryEnabled),
            kidMode: isKidModeNow,
          })
        ) {
          exchangesSinceLearnRef.current = 0;
          const prevPersonaSnapshot = normalizeUserPersona(dbRef.current.userPersona);
          const recentSlice: Array<{ role: 'user' | 'assistant'; text: string }> = [
            ...currentDb.messages
              .filter((m) => m.role === 'user' || m.role === 'assistant')
              .slice(-4)
              .map((m) => ({
                role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
                text: m.text,
              })),
            { role: 'user', text: effectiveText },
            { role: 'assistant', text: result.replyText },
          ];
          void requestBackgroundPersonaLearn({
            latestMessages: recentSlice,
            currentPersona: prevPersonaSnapshot,
            existingMemories: (dbRef.current.memories || []).map((m) => ({
              text: m.text,
              category: m.category,
            })),
            kidMode: isKidModeNow,
          }).then(async (diff) => {
            if (!diff || !diff.hasChanges || !dbRef.current.settings.memoryEnabled) return;
            const latestPersona = normalizeUserPersona(dbRef.current.userPersona);
            const { next: patchedPersona, changed: personaChanged } = applyPersonaDiffPatch(
              latestPersona,
              diff.personaPatch
            );

            let firstSavedMemory: MemoryItem | undefined;
            let firstPrevMemory: MemoryItem | undefined;
            if (Array.isArray(diff.memories) && diff.memories.length > 0) {
              for (const cand of diff.memories.slice(0, 2)) {
                const memRes = await handleAddMemory(cand.text, cand.category);
                if (memRes.ok && memRes.item && !firstSavedMemory) {
                  firstSavedMemory = memRes.item;
                  firstPrevMemory = memRes.previous;
                }
              }
            }

            if (personaChanged) {
              setDb((prev) => ({ ...prev, userPersona: patchedPersona }));
              const uid = authUserRef.current?.uid;
              if (uid && cloudSyncedRef.current) {
                void saveUserPersonaCloud(uid, patchedPersona);
              }
            }

            if (!personaChanged && !firstSavedMemory) return;

            const learnedNotice: AgenticActionNotice = {
              kind: 'memory',
              source: personaChanged ? 'persona' : 'memory',
              taskId: firstSavedMemory?.id || `persona-${Date.now()}`,
              taskTitle: (diff.learnedLabel || firstSavedMemory?.text || 'a new detail').slice(0, 72),
              targetPage: 'settings',
              undone: false,
              undoPersonaSnapshot: personaChanged ? latestPersona : undefined,
              undoPreviousMemory: firstPrevMemory,
            };

            setLiveBackgroundActions((prev) => [learnedNotice, ...prev].slice(0, 3));
            setDb((prev) => {
              const msgs = [...prev.messages];
              for (let i = msgs.length - 1; i >= 0; i -= 1) {
                if (msgs[i].role === 'assistant') {
                  const existingActs = msgs[i].agenticActions || [];
                  msgs[i] = {
                    ...msgs[i],
                    agenticActions: [...existingActs, learnedNotice],
                  };
                  break;
                }
              }
              return { ...prev, messages: msgs };
            });
          });
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        if (err instanceof SivamApiError && err.code === 'UPGRADE_REQUIRED') {
          if (typeof err.remainingMessages === 'number' && !isProRef.current) {
            const rem = err.remainingMessages;
            setBillingSubscription((prev) => ({
              ...prev,
              dailyMessageCount: Math.max(0, FREE_TIER_LIMITS.dailyMessages - rem),
              lastMessageDate: getTodayUtcDateString(),
            }));
          }
          openUpgradeModalRef.current(err.message);
          setAssistantState('idle');
          setStatusDetail('');
          return;
        }
        // Offline / API fallback: use local pattern extractor so tasks/goals/wins/micro-logs still save seamlessly
        const extracted = detectAutonomousActions(effectiveText, currentDb.pillars);
        const extractedMicro = !extracted.task && !extracted.pillarFocus ? detectMicroLogFromText(effectiveText) : null;
        if (extractedMicro && capturedActions.length === 0) {
          const savedMicro = await handleLogMicroEntry({
            kind: extractedMicro.kind,
            summary: extractedMicro.summary,
            amountInr: extractedMicro.amountInr,
            quantity: extractedMicro.quantity,
            unit: extractedMicro.unit,
            loggedDate: extractedMicro.loggedDate,
            source: 'chat',
          });
          capturedActions.push({
            kind: 'micro_log',
            taskId: savedMicro.id,
            taskTitle: savedMicro.summary,
            pillar: savedMicro.kind === 'expense' ? 'finance' : 'health',
            targetPage: 'life',
            undone: false,
          });
        } else if (extracted.task && capturedActions.length === 0) {
          const addedTask = handleAddRhythmTask(
            extracted.task.title,
            extracted.task.flow,
            extracted.task.pillar,
            'agentic',
            {
              queueStatus: 'approved',
              scheduledDay: extracted.task.scheduledDay || 'today',
              scheduledTime: extracted.task.scheduledTime,
            }
          );
          if (addedTask) {
            capturedActions.push({
              kind: 'quest',
              taskId: addedTask.id,
              taskTitle: addedTask.title,
              flow: addedTask.flow,
              pillar: addedTask.pillar,
              targetPage: 'life',
              undone: false,
            });
          }
        } else if (extracted.pillarFocus && capturedActions.length === 0) {
          const addedPillar = handleAddPillarFocus(
            extracted.pillarFocus.pillar,
            extracted.pillarFocus.focus,
            'agentic'
          );
          capturedActions.push({
            kind: 'goal_created',
            taskId: addedPillar.id,
            taskTitle: addedPillar.focus,
            pillar: addedPillar.pillar,
            targetPage: 'life',
            undone: false,
          });
        } else if (isProRef.current && extracted.resilienceWin && capturedActions.length === 0) {
          const savedReceipt = handleAddReceipt({
            title: extracted.resilienceWin.title,
            context: extracted.resilienceWin.content,
            pillar: extracted.resilienceWin.pillar,
            source: 'chat',
          });
          capturedActions.push({
            kind: 'win',
            taskId: savedReceipt.id,
            taskTitle: savedReceipt.title,
            pillar: savedReceipt.pillar,
            targetPage: 'journal',
            undone: false,
          });
        }

        const fallbackReply = imageAttachment
          ? `Got your photo! I hit a quick connection hiccup analyzing it right now — tell me in a quick sentence what's in it and I'll sort the tasks or wins straight into My Life and Story.`
          : extractedMicro
          ? `Got it, logged "${extractedMicro.summary}" under My Life → Health!`
          : buildAnbuPersonaReply({
              userText: effectiveText,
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
      handleCreateFocusSprint,
      triggerCelebration,
      triggerAvatarEmote,
      stopLectureMode,
      handleStartLecture,
      handleSpeakShortReaction,
      handleSingBuiltInSong,
      handleSingCustomTitle,
      stopSongMode,
      scheduleTempPhotoAutoWipe,
      handleUpdateSettings,
      handleLogMicroEntry,
    ]
  );

  const sendMessageRef = useRef(handleSendMessage);
  sendMessageRef.current = handleSendMessage;
  const triggerCrisisRef = useRef(triggerCrisisIntervention);
  triggerCrisisRef.current = triggerCrisisIntervention;
  const buildToolContextRef = useRef(buildToolContext);
  buildToolContextRef.current = buildToolContext;
  const handleUpdateSettingsRef = useRef(handleUpdateSettings);
  handleUpdateSettingsRef.current = handleUpdateSettings;
  const triggerAvatarEmoteRef = useRef(triggerAvatarEmote);
  triggerAvatarEmoteRef.current = triggerAvatarEmote;

  // Initialize Real-Time Voice Engine once (with async background tools & VAD callbacks)
  useEffect(() => {
    const engine = new HerbaVoiceEngine({
      onStateChange: (state, detail) => {
        setAssistantState((prev) => (prev === 'crisis' && state !== 'idle' ? 'crisis' : state));
        setStatusDetail(detail || '');
        if (state === 'idle' || state === 'error') {
          setVoiceConnected(engine.isVoiceRunning());
          setUserVoiceActive(false);
        } else if (state === 'listening' || state === 'speaking' || state === 'muted') {
          setVoiceConnected(true);
        }
      },
      onUserSpeechActivity: (isSpeaking) => {
        setUserVoiceActive(isSpeaking);
      },
      onUserTranscript: (text) => {
        const cleaned = text.trim();
        if (!cleaned) return;
        setLiveUserCaption(cleaned);
        const kidActive = Boolean(dbRef.current.settings.kidMode?.enabled);
        const safety = kidActive ? { triggered: false, matchedReason: null } : evaluateCrisisSafety(cleaned);
        setSelectedMoodMode(kidActive ? 2 : detectPersonaMood(cleaned, selectedMoodRef.current));
        pushTranscriptMessage({ role: 'user', text: cleaned }, true);
        if (safety.triggered) {
          triggerCrisisRef.current(cleaned, safety.matchedReason);
          return;
        }
        const userEmote = inferAvatarEmote(cleaned, { fromUser: true });
        if (userEmote) {
          triggerAvatarEmoteRef.current(userEmote);
        }
        if (kidActive) {
          // Enforce Kid Mode 2–3 Try Gentle Trust Rule during Live Voice too (never force the child)
          const kidCfg = {
            ...DEFAULT_KID_MODE_CONFIG,
            ...(dbRef.current.settings.kidMode || {}),
          };
          if (kidCfg.parentMission.trim()) {
            const activeMission = kidCfg.parentMission.trim();
            const maxTries: 2 | 3 = kidCfg.missionMaxTries === 2 ? 2 : 3;
            const childLabel = kidCfg.childName.trim() || 'the child';
            if (detectKidMissionAgreement(cleaned)) {
              kidMissionTriedOnceRef.current = '';
              void handleUpdateSettingsRef.current({
                kidMode: {
                  ...kidCfg,
                  parentMission: '',
                  missionRefusalCount: 0,
                  missionStatus: 'resolved',
                },
              });
              engine.sendLiveSystemNote(
                `[SYSTEM NOTE: ${childLabel} happily agreed to the parent mission! Celebrate warmly and stop bringing up the mission.]`
              );
            } else {
              const isRefusal = detectKidRefusalOrDistress(cleaned);
              const isStrongDistress = detectKidStrongDistress(cleaned);
              const alreadyTriedOnce =
                kidMissionTriedOnceRef.current === activeMission || (kidCfg.missionRefusalCount || 0) > 0;
              if (!isRefusal && !alreadyTriedOnce) {
                kidMissionTriedOnceRef.current = activeMission;
              } else {
                kidMissionTriedOnceRef.current = activeMission;
                const nextTries = Math.min(maxTries, (kidCfg.missionRefusalCount || 0) + 1);
                const reachedLimit = nextTries >= maxTries || (isStrongDistress && nextTries >= 2);
                if (reachedLimit) {
                  kidMissionTriedOnceRef.current = '';
                  void handleUpdateSettingsRef.current({
                    kidMode: {
                      ...kidCfg,
                      parentMission: '',
                      missionRefusalCount: 0,
                      missionStatus: 'deferred',
                    },
                  });
                  engine.sendLiveSystemNote(
                    `[SYSTEM NOTE: Gentle try limit reached (${nextTries} tries). DO NOT force or ask ${childLabel} about "${activeMission}" again! Immediately reassure ${childLabel} warmly ("That's totally okay, no forcing at all!"), kindly let the parent know we'll try again later, and switch happily to fun play, stories, or rhymes.]`
                  );
                } else {
                  void handleUpdateSettingsRef.current({
                    kidMode: {
                      ...kidCfg,
                      missionRefusalCount: nextTries,
                      missionStatus: 'active',
                    },
                  });
                }
              }
            }
          }
          return;
        }
        const liveGameIntent = detectGameTimeIntent(cleaned);
        if (liveGameIntent.type === 'preset' && liveGameIntent.gameId) {
          setGameSession({ active: true, gameId: liveGameIntent.gameId });
        } else if (liveGameIntent.type === 'hub') {
          setGameSession({ active: true, gameId: null });
        } else if (liveGameIntent.type === 'custom' && liveGameIntent.customName) {
          setGameSession({ active: true, gameId: 'custom', customGameName: liveGameIntent.customName });
        }
      },
      onAssistantTranscript: (text, isFinal) => {
        const cleaned = text.trim();
        if (!cleaned) return;
        setAvatarEmotion(dbRef.current.settings.kidMode?.enabled ? 'happy' : inferEmotion(cleaned));
        if (!isFinal) {
          setLiveDraftText(cleaned);
          return;
        }
        setLiveDraftText('');
        const normReply = cleaned.toLowerCase().replace(/\s+/g, ' ');
        const nowMs = Date.now();
        if (
          normReply.length >= 6 &&
          normReply === lastAssistantFinalGuardRef.current.norm &&
          nowMs - lastAssistantFinalGuardRef.current.at < 5000
        ) {
          return;
        }
        lastAssistantFinalGuardRef.current = { norm: normReply, at: nowMs };
        const aiEmote = inferAvatarEmote(cleaned);
        if (aiEmote) {
          triggerAvatarEmoteRef.current(aiEmote);
        }
        pushTranscriptMessage({ role: 'assistant', text: cleaned }, true);
      },
      onLiveToolCall: async (calls) => {
        const captured: AgenticActionNotice[] = [];
        let liveSprint: FocusSprintSession | null = null;
        const ctx = buildToolContextRef.current(
          (action) => captured.push(action),
          (sprint) => {
            liveSprint = sprint;
          }
        );
        const responses: Array<{ id?: string; name: string; response: Record<string, unknown> }> = [];
        for (const call of calls) {
          const out = await executeSivamTool(call.name, call.args || {}, ctx);
          responses.push({ id: call.id, name: call.name, response: out });
        }
        if (captured.length > 0 || liveSprint) {
          if (captured.length > 0) {
            setLiveBackgroundActions((prev) => [...captured, ...prev].slice(0, 4));
          }
          pushTranscriptMessage(
            {
              role: 'assistant',
              text:
                liveSprint && captured.length === 0
                  ? `Started a 10-minute focus sprint for “${(liveSprint as FocusSprintSession).taskTitle}”.`
                  : 'Handled that quietly in the background for you.',
              agenticAction: captured[0],
              agenticActions: captured.length > 0 ? captured : undefined,
              focusSprint: liveSprint || undefined,
              toolsUsed: calls.map((c) => c.name),
            },
            true
          );
        }
        return responses;
      },
      onFallbackUserUtterance: (text) => {
        void sendMessageRef.current(text);
      },
      onError: (message) => {
        pushTranscriptMessage({ role: 'system', text: message }, false);
      },
      onUpgradeRequired: (message) => {
        setVoiceConnected(false);
        openUpgradeModalRef.current(message);
      },
      onRemainingMessagesChange: (rem) => {
        if (!isProRef.current && rem >= 0) {
          setBillingSubscription((prev) => ({
            ...prev,
            dailyMessageCount: Math.max(0, FREE_TIER_LIMITS.dailyMessages - rem),
            lastMessageDate: getTodayUtcDateString(),
          }));
        }
      },
      onSessionNotice: (message) => {
        pushTranscriptMessage({ role: 'system', text: message }, false);
      },
      onCrisisDetected: (transcriptText) => {
        if (isProRef.current && dbRef.current.settings.kidMode?.enabled) return;
        triggerCrisisRef.current(transcriptText, 'Possible severe distress detected during live voice');
      },
    }, fallbackAudioLevelRef);
    engine.setSpeakerMuted(!dbRef.current.settings.speakResponses);
    voiceRef.current = engine;
    return () => {
      engine.stopAll();
      voiceRef.current = null;
    };
  }, [pushTranscriptMessage]);

  const isCurrentUserAdmin = useCallback(() => {
    const user = authUserRef.current;
    const current = auth.currentUser;
    if (!user || !current || current.uid !== user.uid || !cloudSyncedRef.current) return false;
    if (isAdminEmail(user.email)) return true;
    const p = dbRef.current.profile;
    const sameEmail = normalizeEmail(p.email) === normalizeEmail(user.email);
    return sameEmail && p.role === 'admin' && Boolean(p.activated) && !p.disabled;
  }, []);

  // Firebase Authentication & Activation Gate Subscription
  const handleRefreshActivationCodes = useCallback(async () => {
    const user = authUserRef.current;
    if (!user || !auth.currentUser || auth.currentUser.uid !== user.uid || !isCurrentUserAdmin()) {
      return;
    }
    setCodesLoading(true);
    try {
      const list = await ensureAnbu03AndRevokeLegacyOnceCloud(user.uid);
      setActivationCodes(list);
    } catch (err) {
      if (auth.currentUser) {
        console.error('[SIVAM] failed to list activation codes', err);
      }
    } finally {
      setCodesLoading(false);
    }
  }, [isCurrentUserAdmin]);

  const handleRefreshUsers = useCallback(async () => {
    const user = authUserRef.current;
    if (!user || !auth.currentUser || auth.currentUser.uid !== user.uid || !isCurrentUserAdmin()) {
      return;
    }
    setUsersLoading(true);
    try {
      const [list, summaries] = await Promise.all([
        listAllUsersCloud(),
        fetchAdminBillingSummaryApi().catch(() => ({})),
      ]);
      setAdminUsers(list);
      setAdminBillingSummaries(summaries);
    } catch (err) {
      if (auth.currentUser) {
        console.error('[SIVAM] failed to list users', err);
      }
    } finally {
      setUsersLoading(false);
    }
  }, [isCurrentUserAdmin]);

  const handleUpdateUserAccess = useCallback(
    async (
      targetUid: string,
      patch: { disabled?: boolean; activated?: boolean; role?: 'member' | 'admin' }
    ) => {
      if (!isCurrentUserAdmin()) {
        throw new Error('Only administrators can update user access.');
      }
      await updateUserAccessCloud(targetUid, patch);
      setAdminUsers((prev) =>
        prev.map((u) =>
          u.uid === targetUid
            ? {
                ...u,
                disabled: patch.disabled !== undefined ? patch.disabled : u.disabled,
                activated: patch.activated !== undefined ? patch.activated : u.activated,
                role: patch.role !== undefined ? patch.role : u.role,
              }
            : u
        )
      );
    },
    [isCurrentUserAdmin]
  );

  const handleDeleteUserByAdmin = useCallback(
    async (targetUid: string, targetEmail: string) => {
      const user = authUserRef.current;
      if (!user || !isCurrentUserAdmin()) {
        throw new Error('Only administrators can delete users.');
      }
      if (targetUid === user.uid || isAdminEmail(targetEmail)) {
        throw new Error('The primary bootstrap admin account cannot be deleted.');
      }
      let clientDeleted = false;
      let clientErr: unknown = null;
      try {
        await deleteUserByAdminCloud(targetUid, targetEmail);
        clientDeleted = true;
      } catch (err) {
        clientErr = err;
      }

      // Server cleanup deletes Firebase Auth user + billing/trial records and acts as Firestore fallback when Admin IAM creds are configured
      try {
        const res = await authFetch('/api/admin/delete-user', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetUid, targetEmail }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          firestoreDeletedByServer?: boolean;
        };
        if (!clientDeleted) {
          if (res.ok && data.ok && data.firestoreDeletedByServer) {
            clientDeleted = true;
          }
        }
      } catch {
        // Ignore if server cleanup failed when clientDeleted already succeeded
      }

      if (!clientDeleted) {
        throw clientErr instanceof Error
          ? clientErr
          : new Error('Could not delete user.');
      }
      setAdminUsers((prev) => prev.filter((u) => u.uid !== targetUid));
    },
    [isCurrentUserAdmin]
  );

  const syncCloudWorkspaceForUser = useCallback(async (user: User) => {
    setCloudLoaded(false);
    setCloudSynced(false);
    cloudSyncedRef.current = false;
    const userEmailNorm = normalizeEmail(user.email);

    const primaryAdmin = isAdminEmail(userEmailNorm);

    // Immediately isolate auth/role fields so stale localStorage never leaks admin/activation state before cloud verifies it
    setActivationCodes([]);
    setAdminUsers([]);
    setDb((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        email: userEmailNorm,
        name:
          normalizeEmail(prev.profile.email) === userEmailNorm && prev.profile.name
            ? prev.profile.name
            : user.displayName || userEmailNorm.split('@')[0] || 'Friend',
        role: primaryAdmin ? 'admin' : 'member',
        activated: primaryAdmin,
        disabled: false,
        activationCodeUsed: primaryAdmin ? 'BOOTSTRAP' : null,
      },
    }));

    const pending = pendingActivationRef.current;
    pendingActivationRef.current = null;
    try {
      // Block duplicate registration attempts on the Sign Up tab when this account already exists
      if (pending?.isSignUp && !pending?.newlyCreatedEmailUser) {
        const alreadyExists = await hasExistingUserAccountCloud(user.uid);
        if (alreadyExists) {
          await signOut(auth).catch(() => undefined);
          setAuthError(
            'This email is already registered. Duplicate emails cannot be registered — please switch to Log In instead.'
          );
          return;
        }
      }

      const cloud = await loadSivamWorkspaceCloud({
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || '',
      });
      const local = dbRef.current;
      const mergedProfile: UserProfile = {
        ...cloud.profile,
        email: userEmailNorm || cloud.profile.email,
        name: cloud.profile.name || user.displayName || local.profile.name || 'Friend',
        adultConfirmed: cloud.profile.adultConfirmed || local.profile.adultConfirmed || true,
        onboardingCompleted: cloud.profile.onboardingCompleted || local.profile.onboardingCompleted || true,
        disclosureAcceptedAt:
          cloud.profile.disclosureAcceptedAt || local.profile.disclosureAcceptedAt || new Date().toISOString(),
        countryCode: cloud.profile.countryCode || local.profile.countryCode,
        role: primaryAdmin ? 'admin' : cloud.profile.role || 'member',
        activated: primaryAdmin ? true : Boolean(cloud.profile.activated),
        disabled: primaryAdmin ? false : Boolean(cloud.profile.disabled),
        activationCodeUsed: cloud.profile.activationCodeUsed || (primaryAdmin ? 'BOOTSTRAP' : null),
      };

      // If user just signed up with an Activation Code, redeem it right now
      if (!mergedProfile.activated && !mergedProfile.disabled && pending?.code) {
        const redeemRes = await redeemActivationCodeCloud({
          uid: user.uid,
          email: user.email || '',
          displayName: pending.name || mergedProfile.name,
          rawCode: pending.code,
        });
        if (redeemRes.ok) {
          mergedProfile.activated = !redeemRes.pendingApproval;
          mergedProfile.disabled = false;
          mergedProfile.role = redeemRes.role || mergedProfile.role || 'member';
          mergedProfile.activationCodeUsed = redeemRes.code || pending.code;
          if (redeemRes.billingSubscription) {
            setBillingSubscription(redeemRes.billingSubscription);
          }
          if (pending.name) {
            mergedProfile.name = pending.name;
            void updateProfileCloud(user.uid, { name: pending.name }).catch(() => undefined);
          }
          setAuthError(null);
        } else {
          setAuthError(redeemRes.error || 'Invalid or revoked activation code.');
        }
      }

      const sameEmailLocal = normalizeEmail(local.profile.email) === userEmailNorm;
      const localPersona = sameEmailLocal ? normalizeUserPersona(local.userPersona) : null;
      const cloudPersona = cloud.userPersona ? normalizeUserPersona(cloud.userPersona) : null;
      const resolvedPersona =
        cloudPersona && hasUserPersonaContent(cloudPersona)
          ? cloudPersona
          : localPersona && hasUserPersonaContent(localPersona)
          ? localPersona
          : normalizeUserPersona(null);

      if ((!cloudPersona || !hasUserPersonaContent(cloudPersona)) && hasUserPersonaContent(resolvedPersona)) {
        void saveUserPersonaCloud(user.uid, resolvedPersona);
      }

      const baseSettings: CompanionSettings = sameEmailLocal
        ? { ...local.settings, ...cloud.settings }
        : cloud.settings;
      const mergedSettings: CompanionSettings = {
        ...baseSettings,
        conversationMode:
          baseSettings.conversationMode ||
          (baseSettings.speechLanguage === 'en-IN' || baseSettings.speechLanguage === 'en-US'
            ? 'en'
            : 'ta'),
      };
      const merged: SivamDatabase = ensureWelcomeGreeting({
        ...cloud,
        profile: mergedProfile,
        settings: mergedSettings,
        userPersona: resolvedPersona,
        pillars: mergeCorePillars(
          cloud.pillars && cloud.pillars.length > 0
            ? cloud.pillars
            : sameEmailLocal
            ? local.pillars
            : createBlankCorePillars()
        ),
        rhythmTasks:
          cloud.rhythmTasks && cloud.rhythmTasks.length > 0
            ? cloud.rhythmTasks
            : sameEmailLocal
            ? local.rhythmTasks || []
            : [],
        dailyAnchors: sameEmailLocal ? local.dailyAnchors : undefined,
        resilienceReceipts:
          cloud.resilienceReceipts && cloud.resilienceReceipts.length > 0
            ? cloud.resilienceReceipts
            : sameEmailLocal
            ? local.resilienceReceipts || []
            : [],
        pillarFocuses: sameEmailLocal ? local.pillarFocuses || [] : [],
        nextSteps: sameEmailLocal ? local.nextSteps || [] : [],
        microLogs:
          cloud.microLogs && cloud.microLogs.length > 0
            ? cloud.microLogs
            : sameEmailLocal
            ? local.microLogs || []
            : [],
        songAffinities: sameEmailLocal ? local.songAffinities || [] : [],
        vaultMeta: cloud.vaultMeta ?? sivamVault.getMeta() ?? null,
      });
      setDb(merged);
      if (selectedFeelingRef.current === 'auto' && !merged.settings.kidMode?.enabled) {
        setSelectedMoodMode(
          getMoodModeForTonePreset(detectToneBalancePreset(merged.settings.personaCalibration))
        );
      }
      if (merged.vaultMeta && !cloud.vaultMeta) {
        void saveVaultMetadataCloud(user.uid, merged.vaultMeta);
      }
      setCloudRulesRequired(false);
      setCloudSynced(true);
      cloudSyncedRef.current = true;
      setAuthError((prev) =>
        prev && prev.includes('firestore.rules') ? null : prev
      );
      voiceRef.current?.setSpeakerMuted(!merged.settings.speakResponses);

      const effectiveAdmin =
        primaryAdmin ||
        (mergedProfile.role === 'admin' && Boolean(mergedProfile.activated) && !mergedProfile.disabled);
      if (effectiveAdmin && auth.currentUser?.uid === user.uid) {
        void Promise.all([
          ensureAnbu03AndRevokeLegacyOnceCloud(user.uid).then((codes) => setActivationCodes(codes)),
          listAllUsersCloud().then((users) => setAdminUsers(users)),
          fetchAdminBillingSummaryApi()
            .then((summaries) => setAdminBillingSummaries(summaries))
            .catch(() => undefined),
        ]).catch((err) => {
          if (auth.currentUser) {
            console.error('[SIVAM] initial admin data load failed', err);
          }
        });
      }
    } catch (err) {
      if (err instanceof DuplicateEmailError) {
        if (pending?.newlyCreatedEmailUser) {
          await deleteUser(user).catch(() => undefined);
        }
        await signOut(auth).catch(() => undefined);
        setAuthError(err.message);
        return;
      }
      const errMsg = err instanceof Error ? err.message : String(err);
      if (errMsg.includes('Missing or insufficient permissions')) {
        setCloudRulesRequired(true);
        setAuthError(
          `Firestore denied access for ${FIREBASE_PROJECT_ID} (${FIRESTORE_DATABASE_ID}). Please publish firestore.rules in the Firebase Console and retry.`
        );
      }
      console.error('[SIVAM] cloud workspace load failed', err);
    } finally {
      setCloudLoaded(true);
      setAuthReady(true);
    }
  }, []);

  const handleRetryCloudConnection = useCallback(async () => {
    const user = authUserRef.current;
    if (!user) return;
    setRetryingCloud(true);
    try {
      await syncCloudWorkspaceForUser(user);
    } finally {
      setRetryingCloud(false);
    }
  }, [syncCloudWorkspaceForUser]);

  useEffect(() => {
    void ensureLocalAuthPersistence();
    const unsub = onAuthStateChanged(auth, async (user) => {
      authUserRef.current = user;
      setAuthUser(user);
      if (!user) {
        setCloudLoaded(false);
        setCloudSynced(false);
        cloudSyncedRef.current = false;
        setCloudRulesRequired(false);
        setActivationCodes([]);
        setAdminUsers([]);
        setBillingSubscription(getDefaultFreeBillingSubscription());
        setAuthReady(true);
        return;
      }
      await syncCloudWorkspaceForUser(user);
    });
    return () => unsub();
  }, [syncCloudWorkspaceForUser]);

  // Real-time access listener on current user's doc so Admin Enable/Disable takes effect immediately
  const authUid = authUser?.uid || null;
  useEffect(() => {
    if (!authUid || !cloudSynced) return;
    const unsub = subscribeUserAccessCloud(
      authUid,
      (access) => {
        if (access.disabled) {
          voiceRef.current?.stopAll();
          setVoiceConnected(false);
        }
        setDb((prev) => {
          if (
            prev.profile.activated === access.activated &&
            prev.profile.disabled === access.disabled &&
            prev.profile.role === access.role &&
            prev.profile.activationCodeUsed === access.activationCodeUsed
          ) {
            return prev;
          }
          if (
            !prev.profile.activated &&
            access.activated &&
            !access.disabled &&
            prev.profile.activationCodeUsed === REQUEST_ACCESS_ACTIVATION_CODE
          ) {
            setNudgeToast({
              text: 'Your access was approved by the admin! Anbu is fully unlocked and ready to talk.',
            });
          }
          return {
            ...prev,
            profile: {
              ...prev.profile,
              activated: access.activated,
              disabled: access.disabled,
              role: access.role,
              activationCodeUsed: access.activationCodeUsed,
            },
          };
        });
      },
      authUser?.email
    );
    return () => unsub();
  }, [authUid, cloudSynced, authUser?.email]);

  // Real-time subscription listener + immediate backend billing status hydration
  useEffect(() => {
    if (!authUid || !cloudSynced) return;
    const unsub = subscribeBillingSubscriptionCloud(authUid, (sub) => {
      setBillingSubscription(sub);
    });
    void fetchBillingStatusApi()
      .then((res) => {
        setBillingSubscription(res.subscription);
        setBillingNowTickMs(Date.now());
        if (res.billingReady) {
          setBillingReady(res.billingReady);
        }
      })
      .catch(() => undefined);
    return () => unsub();
  }, [authUid, cloudSynced]);

  // Auto-revert trial state cleanly as soon as a 3-day trial timestamp expires
  useEffect(() => {
    if (!authUid || !cloudSynced || billingSubscription.plan !== 'pro') return;
    const endIso =
      billingSubscription.status === 'trialing'
        ? billingSubscription.trialEndsAt || billingSubscription.currentPeriodEnd
        : billingSubscription.currentPeriodEnd;
    if (!endIso) return;
    const endMs = Date.parse(endIso);
    if (!Number.isFinite(endMs)) return;
    const delayMs = endMs - Date.now();
    if (delayMs <= 0) {
      setBillingNowTickMs(Date.now());
      return;
    }
    const clampedDelay = Math.min(delayMs + 400, 2_147_483_000);
    const timer = window.setTimeout(() => {
      setBillingNowTickMs(Date.now());
      void fetchBillingStatusApi()
        .then((res) => setBillingSubscription(res.subscription))
        .catch(() => undefined);
    }, clampedDelay);
    return () => window.clearTimeout(timer);
  }, [
    authUid,
    cloudSynced,
    billingSubscription.plan,
    billingSubscription.status,
    billingSubscription.trialEndsAt,
    billingSubscription.currentPeriodEnd,
  ]);

  const isAppReady = authReady && (!authUser || cloudLoaded);

  useEffect(() => {
    if (!authUser || cloudLoaded) {
      setReinitSkipped(false);
    }
  }, [authUser, cloudLoaded]);

  useEffect(() => {
    if (introDone && authUser && !cloudLoaded && !reinitSkipped) {
      setSyncSplashActive(true);
    }
  }, [introDone, authUser, cloudLoaded, reinitSkipped]);

  // Real-time 404 Maintenance Mode listener so Admins can instantly toggle maintenance for all non-admin users
  useEffect(() => {
    if (!authUid || !cloudSynced) return;
    const unsub = subscribeMaintenanceModeCloud((nextState) => {
      setMaintenanceMode(nextState);
      if (nextState.enabled && !isCurrentUserAdmin()) {
        voiceRef.current?.stopAll();
        setVoiceConnected(false);
      }
    });
    return () => unsub();
  }, [authUid, cloudSynced, isCurrentUserAdmin]);

  const handleUpdateMaintenanceMode = useCallback(
    async (enabled: boolean, message?: string) => {
      const user = authUserRef.current;
      if (!user || !isCurrentUserAdmin()) {
        throw new Error('Only administrators can toggle 404 Maintenance Mode.');
      }
      const saved = await updateMaintenanceModeCloud({
        adminUid: user.uid,
        enabled,
        message,
      });
      setMaintenanceMode(saved);
      if (!saved.enabled) {
        setPreviewing404(false);
      }
    },
    [isCurrentUserAdmin]
  );

  // Refresh admin users & activation codes whenever a verified admin opens Settings
  useEffect(() => {
    if (activePage === 'settings' && authUser && cloudSynced && isCurrentUserAdmin()) {
      void handleRefreshActivationCodes();
      void handleRefreshUsers();
    }
  }, [
    activePage,
    authUser,
    cloudSynced,
    db.profile.email,
    db.profile.role,
    db.profile.activated,
    isCurrentUserAdmin,
    handleRefreshActivationCodes,
    handleRefreshUsers,
  ]);

  // Auth Actions
  const handleGoogleSignIn = async (activationCode?: string, isSignUp = false) => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthBusy(true);
    const cleanedCode = activationCode?.trim().toUpperCase() || undefined;
    if (cleanedCode || isSignUp) {
      pendingActivationRef.current = { code: cleanedCode, isSignUp };
    }
    try {
      await ensureLocalAuthPersistence();
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      pendingActivationRef.current = null;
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
      await signInWithEmailAndPassword(auth, normalizeEmail(email), password);
    } catch (err) {
      setAuthError(friendlyAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailSignUp = async (
    name: string,
    email: string,
    password: string,
    activationCode: string
  ) => {
    setAuthError(null);
    setAuthNotice(null);
    const cleanEmail = normalizeEmail(email);
    const cleanedCode = activationCode.trim().toUpperCase();
    if (!cleanedCode || cleanedCode.length < 4) {
      setAuthError('A valid 6-digit Activation Code is required to sign up.');
      return;
    }
    setAuthBusy(true);
    pendingActivationRef.current = {
      code: cleanedCode,
      name: name.trim() || undefined,
      isSignUp: true,
      newlyCreatedEmailUser: true,
    };
    try {
      await ensureLocalAuthPersistence();
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      if (name.trim()) {
        await updateProfile(cred.user, { displayName: name.trim() });
      }
    } catch (err) {
      pendingActivationRef.current = null;
      setAuthError(friendlyAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRedeemActivationCode = async (
    rawCode: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const user = authUserRef.current;
    if (!user) return { ok: false, error: 'Please sign in first.' };
    const res = await redeemActivationCodeCloud({
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || dbRef.current.profile.name || 'Friend',
      rawCode,
    });
    if (res.ok) {
      setAuthError(null);
      const grantedRole = res.role || 'member';
      const isNowActivated = !res.pendingApproval;
      if (res.billingSubscription) {
        setBillingSubscription(res.billingSubscription);
        setBillingNowTickMs(Date.now());
      } else {
        void fetchBillingStatusApi()
          .then((statusRes) => setBillingSubscription(statusRes.subscription))
          .catch(() => undefined);
      }
      setDb((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          activated: isNowActivated,
          disabled: false,
          role: grantedRole,
          activationCodeUsed: res.code || rawCode.trim().toUpperCase(),
        },
      }));
      if (isNowActivated && grantedRole === 'admin') {
        void Promise.all([
          ensureAnbu03AndRevokeLegacyOnceCloud(user.uid).then((codes) => setActivationCodes(codes)),
          listAllUsersCloud().then((users) => setAdminUsers(users)),
          fetchAdminBillingSummaryApi()
            .then((summaries) => setAdminBillingSummaries(summaries))
            .catch(() => undefined),
        ]).catch(() => undefined);
      }
    }
    return res;
  };

  const handleRedeemBillingCodeInSettings = useCallback(async (rawCode: string) => {
    const user = authUserRef.current;
    if (!user) {
      return { ok: false, error: 'Please sign in first.' };
    }
    const clean = rawCode.trim().toUpperCase();
    const res = await redeemBillingCodeApi(clean);
    if (res.ok && res.subscription) {
      setBillingSubscription(res.subscription);
      setBillingNowTickMs(Date.now());
      if (res.grantedRole === 'admin') {
        setDb((prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            role: 'admin',
            activated: true,
            disabled: false,
            activationCodeUsed: clean,
          },
        }));
      }
    }
    return res;
  }, []);

  const handlePasswordReset = async (email: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthBusy(true);
    try {
      await sendPasswordResetEmail(auth, normalizeEmail(email));
      setAuthNotice('Password reset link sent. Please check your inbox.');
    } catch (err) {
      setAuthError(friendlyAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    authUserRef.current = null;
    stopLectureMode();
    setGameSession({ active: false, gameId: null });
    voiceRef.current?.stopAll();
    setVoiceConnected(false);
    setMicMuted(false);
    setUserVoiceActive(false);
    setLiveDraftText('');
    setLiveUserCaption('');
    setLiveBackgroundActions([]);
    setAssistantState('idle');
    setStatusDetail('');
    chatHistoryRef.current = [];
    setActivationCodes([]);
    setAdminUsers([]);
    setAdminBillingSummaries({});
    setCloudSynced(false);
    cloudSyncedRef.current = false;
    setCloudRulesRequired(false);
    setAuthError(null);
    setAuthNotice(null);
    setActivePage('home');
    setDb((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        email: '',
        role: 'member',
        activated: false,
        disabled: false,
        activationCodeUsed: null,
      },
    }));
    await signOut(auth);
  };

  // Admin Activation Code CRUD
  const handleCreateActivationCode = useCallback(
    async (input: {
      customCode?: string;
      label: string;
      maxUses: number;
      grantsRole?: 'member' | 'admin';
      durationDays?: number | null;
    }) => {
      const user = authUserRef.current;
      if (!user || !isCurrentUserAdmin()) {
        throw new Error('Only administrators can create activation codes.');
      }
      const created = await createActivationCodeCloud({
        adminUid: user.uid,
        customCode: input.customCode,
        label: input.label,
        maxUses: input.maxUses,
        grantsRole: input.grantsRole || 'member',
        durationDays: input.durationDays,
      });
      setActivationCodes((prev) => [
        created,
        ...prev.filter((c) => c.code !== created.code),
      ]);
      return created;
    },
    [isCurrentUserAdmin]
  );

  const handleToggleActivationCode = useCallback(async (code: string, active: boolean) => {
    await toggleActivationCodeCloud(code, active);
    setActivationCodes((prev) =>
      prev.map((c) => (c.code === code ? { ...c, active } : c))
    );
  }, []);

  const handleDeleteActivationCode = useCallback(async (code: string) => {
    await deleteActivationCodeCloud(code);
    setActivationCodes((prev) => prev.filter((c) => c.code !== code));
  }, []);

  const handleRevokeOtherActivationCodes = useCallback(async () => {
    const user = authUserRef.current;
    if (!user || !isCurrentUserAdmin()) {
      throw new Error('Only administrators can revoke activation codes.');
    }
    const updated = await revokeOtherActivationCodesCloud(user.uid, [TRIAL_3DAY_ACTIVATION_CODE]);
    setActivationCodes(updated);
  }, [isCurrentUserAdmin]);

  const handleGrantThreeDayTrial = useCallback(
    async (targetUid: string, targetEmail: string) => {
      if (!isCurrentUserAdmin()) {
        throw new Error('Only administrators can grant 3-day trial access.');
      }
      const res = await adminGrantTrialApi({
        targetUid,
        targetEmail,
        days: 3,
        code: TRIAL_3DAY_ACTIVATION_CODE,
      });
      await updateUserAccessCloud(targetUid, {
        activated: true,
        disabled: false,
        activationCodeUsed: TRIAL_3DAY_ACTIVATION_CODE,
      }).catch(() => undefined);
      setAdminUsers((prev) =>
        prev.map((u) =>
          u.uid === targetUid
            ? {
                ...u,
                activated: true,
                disabled: false,
                activationCodeUsed: u.activationCodeUsed || TRIAL_3DAY_ACTIVATION_CODE,
              }
            : u
        )
      );
      setAdminBillingSummaries((prev) => ({
        ...prev,
        [targetUid]: {
          plan: res.subscription.plan,
          status: res.subscription.status,
          promoCode: res.subscription.promoCode || TRIAL_3DAY_ACTIVATION_CODE,
          trialEndsAt: res.trialEndsAt || res.subscription.trialEndsAt,
          currentPeriodEnd: res.subscription.currentPeriodEnd,
          effectiveIsPro: true,
        },
      }));
    },
    [isCurrentUserAdmin]
  );

  // Voice Controls
  const handleStartVoice = async () => {
    clearAmnesiaSequence();
    stopLectureMode();
    stopSongMode();
    if (!isProRef.current && remainingFreeMessages <= 0) {
      openUpgradeModalRef.current(
        `You've used all ${FREE_TIER_LIMITS.dailyMessages} free conversations for today (text & Start Voice). Start your 7-day free Pro trial for unlimited chats & Live Voice!`
      );
      return;
    }
    const currentDb = dbRef.current;
    if (!voiceRef.current) return;
    voiceRef.current.unlockAudio();
    if (isPendingAdminApprovalRef.current) {
      respondActivationPending(true);
      return;
    }
    const systemInstruction = buildSivamSystemPrompt({
      db: currentDb,
      mode: modeRef.current,
      activeExercise: activeExerciseRef.current,
      recentTranscript: currentDb.messages,
      activeGameName: gameSessionRef.current.active
        ? gameSessionRef.current.customGameName || null
        : null,
      justResetBlankSlate: blankSlateTurnsLeftRef.current > 0,
    });
    if (blankSlateTurnsLeftRef.current > 0) {
      blankSlateTurnsLeftRef.current = Math.max(0, blankSlateTurnsLeftRef.current - 1);
    }
    setMicMuted(false);
    const result = await voiceRef.current.startVoice({
      preferLive: true,
      systemInstruction,
      voiceName: normalizeVoiceName(currentDb.settings.voiceName),
      speechLanguage: getEffectiveLiveSpeechLang(currentDb.settings),
      micInputMode: currentDb.settings.micInputMode || 'auto',
      kidMode: Boolean(isProRef.current && currentDb.settings.kidMode?.enabled),
    });
    setVoiceConnected(result !== 'failed');
  };

  const handleStopVoice = () => {
    stopSongMode();
    voiceRef.current?.stopAll();
    setVoiceConnected(false);
    setMicMuted(false);
    setUserVoiceActive(false);
    setLiveUserCaption('');
    setLiveDraftText('');
    setLiveBackgroundActions([]);
    setAssistantState('idle');
    setStatusDetail('');
  };

  const handleChangeVoice = useCallback(
    (voiceName: string) => {
      const safeVoice = resolveEffectiveVoiceName(voiceName, dbRef.current.settings.avatarStyle);
      void handleUpdateSettings({ voiceName: safeVoice });
    },
    [handleUpdateSettings]
  );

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
          voiceName: normalizeVoiceName(currentDb.settings.voiceName),
          speechLanguage: getEffectiveLiveSpeechLang(currentDb.settings),
          micInputMode: currentDb.settings.micInputMode || 'auto',
          kidMode: Boolean(isProRef.current && currentDb.settings.kidMode?.enabled),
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
    if (activeLectureRef.current?.status === 'playing') {
      handleToggleLecturePause();
      return;
    }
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

  // Proactive Pattern & Overload Intelligence: surfaces ONE smart, dismissible nudge from live snapshot (paused in Kid Mode)
  const proactiveNudge = useMemo(() => {
    if (db.settings.kidMode?.enabled) return null;
    const candidate = analyzeProactiveNudge(db);
    if (!candidate || dismissedNudgeIds.includes(candidate.id)) return null;
    return candidate;
  }, [
    db.settings.kidMode?.enabled,
    db.rhythmTasks,
    db.pillars,
    db.resilienceReceipts,
    db.dailyAnchors,
    db.journalEntries,
    db.profile.name,
    dismissedNudgeIds,
  ]);

  const handleApplyProactiveNudge = useCallback(
    (nudge: ProactiveNudge) => {
      setDismissedNudgeIds((prev) => [...prev, nudge.id]);
      if (nudge.actionType === 'lighten_list' && nudge.deferTaskIds?.length) {
        const deferSet = new Set(nudge.deferTaskIds);
        setDb((prev) => ({
          ...prev,
          rhythmTasks: (prev.rhythmTasks || []).map((t) =>
            deferSet.has(t.id) ? { ...t, scheduledDay: 'tomorrow' } : t
          ),
        }));
        pushTranscriptMessage(
          {
            role: 'assistant',
            text: `Done! Shifted ${nudge.deferTaskIds.length} lighter quests to tomorrow so today stays calm and totally winnable.`,
            personaMood: 1,
          },
          true
        );
        return;
      }
      if (nudge.actionType === 'start_breather_sprint') {
        const sprint = handleCreateFocusSprint({
          taskTitle: nudge.promptText || 'Take a refreshing 10-minute reset',
          pillar: nudge.pillarId || 'health',
          durationSeconds: 600,
        });
        pushTranscriptMessage(
          {
            role: 'assistant',
            text: `Love that! Timer's live — take 10 minutes just for your ${
              nudge.pillarId || 'wellbeing'
            } and I'll log the win as soon as you wrap up.`,
            personaMood: 1,
            focusSprint: sprint,
          },
          true
        );
        return;
      }
      if (nudge.actionType === 'open_story') {
        setActivePage('journal');
        return;
      }
      if (nudge.promptText) {
        void handleSendMessage(nudge.promptText);
      }
    },
    [pushTranscriptMessage, handleCreateFocusSprint, handleSendMessage]
  );

  const audioLevelRef = fallbackAudioLevelRef;
  const openRhythmCount = (db.rhythmTasks || []).filter((t) => !t.completed).length;
  const profileMatchesAuth = Boolean(
    authUser && normalizeEmail(db.profile.email) === normalizeEmail(authUser.email)
  );
  const isPrimaryAdminNow = Boolean(authUser && isAdminEmail(authUser.email));
  const isUserDisabled = Boolean(
    authUser && !isPrimaryAdminNow && profileMatchesAuth && db.profile.disabled
  );
  const isUserAdmin = Boolean(
    authUser &&
      cloudSynced &&
      (isPrimaryAdminNow ||
        (profileMatchesAuth &&
          db.profile.role === 'admin' &&
          Boolean(db.profile.activated) &&
          !isUserDisabled))
  );
  const isUserActivated = Boolean(
    cloudSynced && (isUserAdmin || (profileMatchesAuth && db.profile.activated))
  );
  const isPendingAdminApproval = Boolean(
    cloudSynced &&
      !isUserAdmin &&
      !isUserDisabled &&
      profileMatchesAuth &&
      !db.profile.activated &&
      db.profile.activationCodeUsed === REQUEST_ACCESS_ACTIVATION_CODE
  );
  isPendingAdminApprovalRef.current = isPendingAdminApproval;

  const showColdSplash = !introDone;
  const showSyncSplash = introDone && syncSplashActive;
  const splashOverlay = showColdSplash ? (
    <SivamSplashLoader
      key="cold-launch"
      initialStage="portal"
      isAppReady={isAppReady}
      loadingCaption={authUser && !cloudLoaded ? 'Waking up Anbu...' : 'Preparing your space...'}
      onComplete={() => {
        setIntroDone(true);
        if (authUser && !cloudLoaded) {
          setReinitSkipped(true);
        }
      }}
    />
  ) : showSyncSplash ? (
    <SivamSplashLoader
      key="cloud-sync"
      initialStage="plunge"
      isAppReady={isAppReady}
      loadingCaption="Waking up Anbu..."
      onComplete={() => {
        setSyncSplashActive(false);
        if (!isAppReady) {
          setReinitSkipped(true);
        }
      }}
    />
  ) : null;

  // 1. Calm fallback if splash was skipped while auth/cloud workspace is still finishing up
  if (!isAppReady) {
    return (
      <>
        <div className="min-h-screen sivam-shell-bg flex flex-col items-center justify-center p-6 text-sanctuary-light">
          <SivamBrandMark size={48} />
          <p className="mt-4 text-sm font-extrabold tracking-[0.2em]">{"ANBU'DEN"}</p>
          <p className="mt-1.5 text-xs text-[#C8DCD9]">Waking up Anbu...</p>
        </div>
        {splashOverlay}
      </>
    );
  }

  // 2. Full-screen Login / Sign Up Gate (with 6-digit Activation Code on Sign Up)
  if (!authUser) {
    return (
      <>
        <SivamLoginGate
          onGoogleSignIn={handleGoogleSignIn}
          onEmailSignIn={handleEmailSignIn}
          onEmailSignUp={handleEmailSignUp}
          onPasswordReset={handlePasswordReset}
          authError={authError}
          authNotice={authNotice}
          busy={authBusy}
        />
        {splashOverlay}
      </>
    );
  }

  // 2B. Guided Firestore Rules setup screen if the manual Firebase database denies reads
  if (cloudRulesRequired) {
    return (
      <>
        <FirestoreRulesSetupGate
          userEmail={authUser.email || db.profile.email || ''}
          projectId={FIREBASE_PROJECT_ID}
          databaseId={FIRESTORE_DATABASE_ID}
          rulesText={firestoreRulesText}
          retrying={retryingCloud}
          onRetry={handleRetryCloudConnection}
          onSignOut={handleSignOut}
        />
        {splashOverlay}
      </>
    );
  }

  // 2C. Full-screen 404 Maintenance Mode for all non-admin users (and Admin live preview)
  if (cloudSynced && maintenanceMode.enabled && !isUserAdmin) {
    return (
      <>
        <Maintenance404Screen
          message={maintenanceMode.message}
          onSignOut={handleSignOut}
        />
        {splashOverlay}
      </>
    );
  }
  if (isUserAdmin && previewing404) {
    return (
      <>
        <Maintenance404Screen
          message={maintenanceMode.message}
          isPreview
          onExitPreview={() => setPreviewing404(false)}
        />
        {splashOverlay}
      </>
    );
  }

  // 3. Full-screen Access Disabled Gate when an Admin has disabled this user
  if (isUserDisabled) {
    return (
      <>
        <AccountDisabledGate
          userEmail={authUser.email || db.profile.email || ''}
          userName={db.profile.name || authUser.displayName || 'Friend'}
          onSignOut={handleSignOut}
        />
        {splashOverlay}
      </>
    );
  }

  // 4. Full-screen Activation Code Gate for signed-in accounts not yet activated (ANBU00 access requests enter portal preview)
  if (!isUserActivated && !isPendingAdminApproval) {
    return (
      <>
        <ActivationCodeGate
          userEmail={authUser.email || db.profile.email || ''}
          userName={db.profile.name || authUser.displayName || 'Friend'}
          onRedeemCode={handleRedeemActivationCode}
          onSignOut={handleSignOut}
          initialError={authError}
        />
        {splashOverlay}
      </>
    );
  }

  return (
    <>
    <div className="fixed inset-0 h-dvh w-full sivam-shell-bg flex flex-col md:flex-row md:p-3 md:gap-3 overflow-hidden">
      {/* DESKTOP LEFT NAVIGATION RAIL — HerbaRAJ-Inspired Floating Rounded Sidebar (Coastal Calm) */}
      <aside className="hidden md:flex w-60 shrink-0 sivam-nav-rail rounded-3xl border border-sanctuary-mist/15 flex-col justify-between p-4 text-sanctuary-light">
        <div className="space-y-5 overflow-y-auto pr-0.5">
          {/* Brand Header */}
          <div className="flex items-center justify-between gap-2 px-1.5 pt-0.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <SivamBrandMark size={34} />
              <div className="min-w-0">
                <p className="text-sm font-extrabold tracking-[0.12em] text-sanctuary-light truncate">
                  {"ANBU'DEN"}
                </p>
                <p className="text-[11px] text-sanctuary-mist/80 truncate">
                  Anbu · Your Cozy Best Friend
                </p>
              </div>
            </div>
            {!db.settings.kidMode?.enabled && openRhythmCount > 0 && (
              <button
                type="button"
                onClick={() => setActivePage('life')}
                title={`${openRhythmCount} open quests in My Life`}
                className="h-6 min-w-6 px-1.5 rounded-full bg-white/10 hover:bg-white/18 border border-sanctuary-mist/20 text-[11px] font-mono tabular-nums text-sanctuary-dew flex items-center justify-center transition cursor-pointer shrink-0"
              >
                {openRhythmCount}
              </button>
            )}
          </div>

          {/* Primary 4-Page Navigation Links */}
          <nav className="space-y-1.5" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                activePage === item.id ||
                (item.id === 'life' && (activePage === 'pillars' || activePage === 'rhythm'));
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

        {/* Clean Bottom Account & Log Out Card */}
        <div className="pt-3 space-y-2">
          <button
            type="button"
            onClick={() => setActivePage('settings')}
            className="w-full rounded-2xl bg-black/15 hover:bg-black/22 border border-sanctuary-mist/15 px-3.5 py-3 text-left transition cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1.5">
              <p className="text-xs font-bold text-sanctuary-light truncate">
                {db.profile.name || authUser.displayName || 'Friend'}
              </p>
              <div className="flex items-center gap-1 shrink-0">
                {effectiveIsPro ? (
                  <span className="inline-flex items-center gap-0.5 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-amber-400/25 border border-amber-300/40 text-amber-200 shrink-0">
                    <Crown className="w-2.5 h-2.5" />
                    <span>{billingSubscription.status === 'trialing' ? 'Trial' : 'PRO'}</span>
                  </span>
                ) : (
                  <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-white/10 text-sanctuary-mist shrink-0">
                    Free
                  </span>
                )}
                {isUserAdmin && (
                  <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-sanctuary-mist/20 text-sanctuary-dew shrink-0">
                    Admin
                  </span>
                )}
              </div>
            </div>
            <p className="text-[11px] text-sanctuary-mist/75 truncate mt-0.5">
              {authUser.email || "ANBU'DEN"}
            </p>
            <p className="text-[10px] text-sanctuary-dew/85 mt-1.5 inline-flex items-center gap-1">
              <Cloud className="w-3 h-3 shrink-0" />
              <span>Cloud sync active</span>
            </p>
          </button>

          {!effectiveIsPro && (
            <button
              type="button"
              onClick={() =>
                openUpgradeModal("Start your 7-day free trial of ANBU'DEN Pro.")
              }
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/35 px-3 py-2 text-xs font-bold text-amber-100 transition cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5 text-amber-300" />
              <span>Upgrade to Pro</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/8 hover:bg-white/14 border border-sanctuary-mist/15 px-3 py-2 text-xs font-semibold text-sanctuary-mist hover:text-sanctuary-light transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Log Out</span>
          </button>
        </div>
      </aside>

      {/* MOBILE TOP BAR */}
      <header className="md:hidden shrink-0 sivam-nav-rail border-b border-white/10 pt-[env(safe-area-inset-top)] text-sanctuary-light">
        <div className="h-12 px-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <SivamBrandMark size={26} />
            <span className="text-xs font-extrabold tracking-[0.14em] text-sanctuary-light whitespace-nowrap">
              {"ANBU'DEN"}
            </span>
            {effectiveIsPro ? (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400/25 border border-amber-300/40 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-200 shrink-0">
                <Crown className="w-2.5 h-2.5" />
                <span>PRO</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() =>
                  openUpgradeModal("Start your 7-day free trial of ANBU'DEN Pro.")
                }
                className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/35 px-2 py-0.5 text-[10px] font-bold text-amber-100 cursor-pointer shrink-0"
              >
                <Crown className="w-2.5 h-2.5 text-amber-300" />
                <span>Pro</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!db.settings.kidMode?.enabled && (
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
            )}
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-sanctuary-light transition cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3 h-3" />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* MAIN WORKSPACE CONTENT */}
      <main
        className={`flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden ${
          activePage !== 'home' ? 'md:rounded-3xl md:border md:border-sanctuary-mist/15' : ''
        }`}
      >
        {isUserAdmin && maintenanceMode.enabled && (
          <div className="shrink-0 mb-2 md:mb-2.5 rounded-2xl bg-rose-950/90 border border-rose-400/40 px-4 py-2 text-xs text-rose-50 flex flex-wrap items-center justify-between gap-2 shadow-sm">
            <span className="font-semibold">
              404 Maintenance Mode is LIVE — non-admin users currently see a 404 screen.
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPreviewing404(true)}
                className="rounded-lg bg-white/12 hover:bg-white/20 border border-white/20 px-2.5 py-1 text-[11px] font-semibold text-white transition cursor-pointer"
              >
                Preview 404
              </button>
              <button
                type="button"
                onClick={() => void handleUpdateMaintenanceMode(false, maintenanceMode.message)}
                className="rounded-lg bg-rose-500 hover:bg-rose-400 px-2.5 py-1 text-[11px] font-bold text-white transition cursor-pointer"
              >
                Turn Off
              </button>
            </div>
          </div>
        )}
        <div className="flex-1 min-h-0 overflow-hidden">
        {activePage === 'home' && (
          <CompanionHomePage
            db={effectiveDb}
            mode={mode}
            onChangeMode={handleChangeMode}
            assistantState={assistantState}
            statusDetail={statusDetail}
            avatarEmotion={avatarEmotion}
            activeEmote={activeEmote}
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
            userVoiceActive={userVoiceActive}
            liveUserCaption={liveUserCaption}
            liveBackgroundActions={liveBackgroundActions}
            isBusy={chatBusy}
            liveDraftText={liveDraftText}
            amnesiaOverlay={amnesiaOverlay}
            onDismissAmnesiaOverlay={clearAmnesiaSequence}
            proactiveNudge={proactiveNudge}
            onApplyProactiveNudge={handleApplyProactiveNudge}
            onDismissProactiveNudge={(id) =>
              setDismissedNudgeIds((prev) => (prev.includes(id) ? prev : [...prev, id]))
            }
            activeFocusSprint={activeFocusSprint}
            onCompleteFocusSprint={handleCompleteFocusSprint}
            onCancelFocusSprint={handleCancelFocusSprint}
            lecturePickerOpen={lecturePickerOpen}
            activeLecture={activeLecture}
            suggestedLectureTopics={[
              ...((db.pillars || [])
                .flatMap((p) => p.goals.filter((g) => !g.completed).map((g) => g.title))
                .slice(0, 1)),
              'Beating procrastination without guilt',
              'Deep focus & protecting your energy',
              'Building rock-solid daily consistency',
              'Calming late-night overthinking',
            ].slice(0, 4)}
            onOpenLecturePicker={() => {
              if (isPendingAdminApprovalRef.current) {
                respondActivationPending(true);
                return;
              }
              setGameSession({ active: false, gameId: null });
              setLecturePickerOpen(true);
            }}
            onCloseLecturePicker={() => setLecturePickerOpen(false)}
            onStartLecture={(topic, count) => {
              void handleStartLecture(topic, count);
            }}
            onToggleLecturePause={handleToggleLecturePause}
            onSelectLectureChapter={handleSelectLectureChapter}
            onStopLecture={stopLectureMode}
            gameSession={gameSession}
            onSelectGame={(gameId, customName) => {
              if (isPendingAdminApprovalRef.current) {
                respondActivationPending(true);
                return;
              }
              handleSelectGame(gameId, customName);
            }}
            onStartCustomChatGame={(name) => {
              if (isPendingAdminApprovalRef.current) {
                respondActivationPending(true);
                return;
              }
              stopLectureMode();
              setGameSession({ active: true, gameId: 'custom', customGameName: name });
              void handleSendMessage(
                `Let's play ${name}! If you know how to play let's start right away, and if you don't know it yet just ask me the rules.`
              );
            }}
            onCloseGameTime={handleCloseGameTime}
            activeSong={activeSong}
            userFavoriteSongs={normalizeUserPersona(db.userPersona).favoriteSongs}
            onStopSong={stopSongMode}
            onReplaySong={() => {
              const cur = activeSongRef.current;
              if (cur) {
                void playSongNow({
                  ...cur,
                  skipTranscriptPush: true,
                });
              }
            }}
            onNextFavoriteSong={handleNextFavoriteSong}
            onToggleFavoriteSong={handleToggleFavoriteSong}
            onPickSong={(picked) => {
              if ('id' in picked) {
                handleSingBuiltInSong(picked);
              } else {
                void handleSingCustomTitle(picked.title, picked.language);
              }
            }}
            onOpenYouTubeMusicPlayer={() => {
              const userFavs = normalizeUserPersona(dbRef.current.userPersona).favoriteSongs;
              const defaultQuery =
                userFavs[0] ||
                (dbRef.current.settings.conversationMode === 'en'
                  ? 'Count on Me Bruno Mars'
                  : 'Kanmani Anbodu Kaadhalan');
              void handleOpenSpotifyWindow(defaultQuery, 'track', {
                skipChatMessage: true,
                provider: 'youtube',
              });
            }}
            onPlayFullSongOnYouTube={(songTitle) => {
              void handleOpenSpotifyWindow(songTitle, 'track', {
                skipChatMessage: true,
                provider: 'youtube',
              });
            }}
            onTriggerEmote={triggerAvatarEmote}
            onSpeakShortReaction={handleSpeakShortReaction}
            onGamePresenceChange={handleGamePresenceChange}
            transcript={db.messages}
            onStartVoice={handleStartVoice}
            onStopVoice={handleStopVoice}
            onToggleMicMute={handleToggleMicMute}
            onToggleSpeakResponses={handleToggleSpeakResponses}
            onChangeVoice={handleChangeVoice}
            onChangeConversationMode={handleChangeConversationMode}
            onInterrupt={handleInterrupt}
            onSendMessage={handleSendMessage}
            onUndoAgenticTask={handleUndoAgenticTask}
            onLogMood={async (entry) => {
              await handleLogMood(entry);
            }}
            onSaveMessageToJournal={async (text) => {
              try {
                await handleCreateJournal({
                  title: 'Saved Reflection',
                  content: text,
                  moodEmotion: db.moodCheckIns[0]?.emotion ?? null,
                  moodIntensity: db.moodCheckIns[0]?.intensity ?? null,
                  followUpQuestions: ['What part of this feels most important to remember right now?'],
                });
              } catch {
                // Upgrade modal is opened automatically by handleCreateJournal if limit reached
              }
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
            onRequestExitKidMode={() => {
              const curKid = {
                ...DEFAULT_KID_MODE_CONFIG,
                ...(db.settings.kidMode || {}),
              };
              if (curKid.requireParentExitGate) {
                setKidExitGateOpen(true);
              } else {
                void handleUpdateSettings({
                  kidMode: { ...curKid, enabled: false },
                });
              }
            }}
            onWipeTempPhotos={handleWipeTempPhotos}
            hasTempPhotosInChat={db.messages.some((m) => Boolean(m.imagePreviewUrl))}
            isPendingApproval={isPendingAdminApproval}
            onRedeemActivationCode={handleRedeemActivationCode}
            isPro={effectiveIsPro}
            remainingMessages={remainingFreeMessages}
            onRequireUpgrade={openUpgradeModal}
          />
        )}

        {(activePage === 'life' || activePage === 'pillars' || activePage === 'rhythm') && (
          <div className="h-full overflow-y-auto bg-[#F4F2EC] px-4 sm:px-6 lg:px-8 py-6">
            <div className="max-w-6xl mx-auto">
              <MyLifePage
                language={db.settings.conversationMode || db.settings.speechLanguage || 'ta'}
                pillars={db.pillars || DEFAULT_CORE_PILLARS}
                tasks={db.rhythmTasks || []}
                anchors={db.dailyAnchors || []}
                receipts={db.resilienceReceipts || []}
                journals={db.journalEntries}
                moodCheckIns={db.moodCheckIns}
                onAddPillar={handleAddPillar}
                onToggleArchivePillar={handleToggleArchivePillar}
                onAddPillarGoal={(pillarId, title, steps) => {
                  handleAddPillarGoal(pillarId, title, steps, 'manual');
                }}
                onTogglePillarGoal={handleTogglePillarGoal}
                onDeletePillarGoal={handleDeletePillarGoal}
                onAddTask={(title, flow, pillar, source, extras) => {
                  handleAddRhythmTask(title, flow, pillar, source, extras);
                }}
                onToggleTask={handleToggleRhythmTask}
                onUpdateTask={handleUpdateRhythmTask}
                onDeleteTask={handleDeleteRhythmTask}
                onApproveQueuedTask={handleApproveQueuedTask}
                onAddAnchor={handleAddDailyAnchor}
                onToggleAnchorDate={handleToggleAnchorDate}
                onDeleteAnchor={handleDeleteDailyAnchor}
                microLogs={db.microLogs || []}
                onLogMicroEntry={handleLogMicroEntry}
                onDeleteMicroEntry={handleDeleteMicroEntry}
                dailyTrackers={db.dailyTrackers || {}}
                onUpsertDailyTracker={handleUpsertDailyTracker}
                isPro={effectiveIsPro}
                onRequireUpgrade={openUpgradeModal}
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
                onUpdateUserPersona={handleReplaceUserPersona}
                onTriggerCrisis={triggerCrisisIntervention}
                isPro={effectiveIsPro}
                onRequireUpgrade={openUpgradeModal}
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
              isAdmin={isUserAdmin}
              currentUid={authUser.uid}
              userEmail={authUser.email || db.profile.email}
              userPhotoUrl={authUser.photoURL || undefined}
              adminUsers={adminUsers}
              adminBillingSummaries={adminBillingSummaries}
              usersLoading={usersLoading}
              onRefreshUsers={handleRefreshUsers}
              onUpdateUserAccess={handleUpdateUserAccess}
              onGrantThreeDayTrial={handleGrantThreeDayTrial}
              onDeleteUser={handleDeleteUserByAdmin}
              activationCodes={activationCodes}
              codesLoading={codesLoading}
              onRefreshActivationCodes={handleRefreshActivationCodes}
              onCreateActivationCode={handleCreateActivationCode}
              onToggleActivationCode={handleToggleActivationCode}
              onDeleteActivationCode={handleDeleteActivationCode}
              onRevokeOtherActivationCodes={handleRevokeOtherActivationCodes}
              maintenanceMode={maintenanceMode}
              onUpdateMaintenanceMode={handleUpdateMaintenanceMode}
              onPreview404={() => setPreviewing404(true)}
              onUpdateProfile={handleUpdateProfile}
              onUpdateSettings={handleUpdateSettings}
              onChangeVoice={handleChangeVoice}
              onOpenOptionalSignIn={() => undefined}
              onSignOut={() => void handleSignOut()}
              onExportJson={handleExportAllData}
              onExportMarkdown={handleExportMarkdown}
              onClearChatHistory={handleClearChatHistory}
              onWipeMemories={handleForgetAllMemories}
              onResetAllData={handleDeleteAllData}
              onSpeakPreview={(text, overrideVoiceName) => {
                voiceRef.current?.unlockAudio();
                void voiceRef.current?.speakText(
                  text,
                  normalizeVoiceName(overrideVoiceName || db.settings.voiceName),
                  getEffectiveTtsLanguage(db.settings),
                  {
                    rate: db.settings.voiceRate ?? 1.0,
                    pitch: db.settings.voicePitch ?? 1.0,
                  }
                );
              }}
              onOpenCrisisSupport={() => {
                setCrisisAssessment(null);
                setCrisisActive(true);
              }}
              onNavigate={setActivePage}
              vaultUnlocked={vaultState.unlocked}
              vaultMode={vaultState.mode}
              onConfigurePrivacyPassphrase={async (passphrase) => {
                const uid = authUserRef.current?.uid || 'local_workspace';
                const { meta, nextKey } = await sivamVault.configurePassphrase(uid, passphrase);
                const nextDb: SivamDatabase = { ...dbRef.current, vaultMeta: meta };
                setDb(nextDb);
                await saveLocalSivamWorkspaceAsync(nextDb, nextKey);
                if (authUserRef.current?.uid) {
                  await syncEncryptedWorkspaceSnapshotCloud(authUserRef.current.uid, nextDb);
                }
              }}
              onUnlockPrivacyVault={async (passphrase) => {
                const uid = authUserRef.current?.uid || 'local_workspace';
                const res = await sivamVault.unlockWithPassphrase(
                  uid,
                  passphrase,
                  dbRef.current.vaultMeta ?? null
                );
                if (!res.ok) return res;
                if (authUserRef.current?.uid && authUserRef.current.email) {
                  const reloaded = await loadSivamWorkspaceCloud({
                    uid: authUserRef.current.uid,
                    email: authUserRef.current.email,
                    displayName: authUserRef.current.displayName || '',
                  });
                  setDb((prev) => ensureWelcomeGreeting({ ...prev, ...reloaded }));
                } else {
                  const { db: decrypted } = await loadLocalSivamWorkspaceAsync(uid);
                  setDb(ensureWelcomeGreeting(decrypted));
                }
                return { ok: true };
              }}
              onLockPrivacyVault={() => {
                sivamVault.lock();
              }}
              subscription={billingSubscription}
              isPro={effectiveIsPro}
              onOpenUpgrade={openUpgradeModal}
              onSubscriptionChange={(nextSub) => {
                setBillingSubscription(nextSub);
                setBillingNowTickMs(Date.now());
              }}
              onRedeemBillingCode={handleRedeemBillingCodeInSettings}
              onReplaceUserPersona={async (nextPersona) => {
                await handleReplaceUserPersona(nextPersona);
              }}
              onAddMemory={handleAddMemory}
              onUpdateMemory={handleUpdateMemory}
              onDeleteMemory={handleDeleteMemory}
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
        </div>
      </main>

      {/* MOBILE 4-TAB BOTTOM NAVIGATION BAR */}
      <nav
        className="md:hidden shrink-0 sivam-nav-rail border-t border-white/10 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] grid grid-cols-4 items-center gap-1"
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            activePage === item.id ||
            (item.id === 'life' && (activePage === 'pillars' || activePage === 'rhythm'));
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActivePage(item.id)}
              className={`min-h-[46px] flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition cursor-pointer ${
                active
                  ? 'bg-sanctuary-sand text-sanctuary-deep font-semibold'
                  : 'text-sanctuary-dew/80 hover:text-sanctuary-light'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[11px] leading-none whitespace-nowrap">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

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
              normalizeVoiceName(db.settings.voiceName),
              db.settings.speechLanguage || 'ta-IN'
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
        <div className="fixed bottom-20 md:bottom-6 right-4 z-40 max-w-sm rounded-3xl border border-sanctuary-pine/45 bg-sanctuary-paper shadow-xl px-4 py-3.5 flex items-start gap-3">
          <div className="w-8 h-8 rounded-2xl bg-sanctuary-pine/15 text-sanctuary-deep flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4 text-sanctuary-pine" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-sanctuary-pine">
              Anbu Check-In
            </p>
            <p className="text-xs text-sanctuary-deep mt-0.5 leading-relaxed">{nudgeToast.text}</p>
          </div>
          <button
            type="button"
            onClick={() => setNudgeToast(null)}
            className="p-1 text-[#668087] hover:text-sanctuary-deep"
            aria-label="Dismiss check-in"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* PARENT EXIT GATE MODAL FOR KID MODE */}
      <ParentExitGateModal
        open={kidExitGateOpen}
        parentExitPin={db.settings.kidMode?.parentExitPin || ''}
        childName={db.settings.kidMode?.childName || ''}
        onCancel={() => setKidExitGateOpen(false)}
        onConfirmExit={() => {
          const curKid = {
            ...DEFAULT_KID_MODE_CONFIG,
            ...(db.settings.kidMode || {}),
          };
          setKidExitGateOpen(false);
          void handleUpdateSettings({
            kidMode: { ...curKid, enabled: false },
          });
        }}
      />

      <ProUpgradeModal
        open={upgradeModal.open}
        reason={upgradeModal.reason}
        subscription={billingSubscription}
        billingReady={billingReady}
        userName={db.profile.name || authUser.displayName || undefined}
        userEmail={authUser.email || db.profile.email || undefined}
        onClose={() => setUpgradeModal({ open: false, reason: null })}
        onSubscribed={(nextSub) => {
          setBillingSubscription(nextSub);
          setNudgeToast({
            text: "Welcome to ANBU'DEN Pro! All features are unlocked.",
          });
        }}
      />

      <SpotifyFloatingWindow
        session={spotifySession}
        onClose={() => setSpotifySession(null)}
        onSearch={(q, k, prov) =>
          void handleOpenSpotifyWindow(q, k, { skipChatMessage: true, provider: prov })
        }
        onNextTrack={handleNextMusicTrack}
        onPrevTrack={handlePrevMusicTrack}
        onSelectQueueIndex={handleSelectMusicQueueIndex}
        comfortSuggestion={topComfortSuggestion}
      />

      <OfflineIndicator />
    </div>
    {splashOverlay}
    </>
  );
}

export default App;
