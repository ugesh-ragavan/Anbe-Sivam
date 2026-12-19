export type NavPage =
  | 'home'
  | 'life'
  | 'pillars'
  | 'rhythm'
  | 'journal'
  | 'settings'
  | 'progress'
  | 'exercises'
  | 'privacy'
  | 'help';

export type CompanionMode = 'reflect' | 'practice';

export type AssistantState =
  | 'idle'
  | 'listening'
  | 'muted'
  | 'thinking'
  | 'working'
  | 'speaking'
  | 'crisis'
  | 'completed'
  | 'error';

/** Kept as alias so the existing INBA voice engine & avatar keep seamless compatibility */
export type HerbaState = AssistantState;

export type AvatarAnimationState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'guiding'
  | 'completed'
  | 'paused'
  | 'loading'
  | 'error'
  | 'safety';

export type SivamMoodMode = 0 | 1 | 2 | 3;

export type AvatarStyle =
  | 'sivam_rive'
  | 'sivam_curly'
  | 'sivam_anu'
  | 'sivam_lux'
  | 'sivam_bob'
  | 'sivam_3d'
  | 'minimal_boy'
  | 'handsome_boy'
  | 'cute_robot'
  | 'holo_blob';

export type AvatarEmotion =
  | 'neutral'
  | 'happy'
  | 'dance'
  | 'caring'
  | 'excited'
  | 'thinking'
  | 'calm'
  | 'sleepy';

export type AvatarEmoteType =
  | 'thumbs_up'
  | 'high_five'
  | 'cheer'
  | 'dance'
  | 'flying_kiss'
  | 'heart'
  | 'thinking'
  | 'laugh'
  | 'camera'
  | 'rps_countdown'
  | 'rps_stone'
  | 'rps_paper'
  | 'rps_scissors';

export interface AvatarEmoteEvent {
  type: AvatarEmoteType;
  nonce: number;
  durationMs?: number;
}

export interface LectureChapter {
  index: number;
  title: string;
  script: string;
  takeaway: string;
}

export interface LectureSession {
  id: string;
  topic: string;
  title: string;
  chapters: LectureChapter[];
  currentIndex: number;
  status: 'loading' | 'playing' | 'paused' | 'completed';
  error?: string;
}

export type GameTimePresetId =
  | 'xo'
  | 'charades'
  | 'guess_movie'
  | 'find_word'
  | 'rps'
  | 'custom';

export interface GameTimeSession {
  active: boolean;
  gameId: GameTimePresetId | null;
  customGameName?: string;
}

export type MoodEmotion =
  | 'calm'
  | 'grateful'
  | 'hopeful'
  | 'content'
  | 'tired'
  | 'restless'
  | 'anxious'
  | 'overwhelmed'
  | 'sad'
  | 'frustrated'
  | 'lonely'
  | 'conflicted';

export type ExerciseCategory =
  | 'grounding'
  | 'breathing'
  | 'mindfulness'
  | 'reframing'
  | 'self_compassion'
  | 'problem_solving'
  | 'sleep'
  | 'small_step';

export type MemoryCategory =
  | 'preference'
  | 'goal'
  | 'health'
  | 'taste'
  | 'context'
  | 'boundary'
  | 'coping';

export type CountryCode =
  | 'IN'
  | 'US'
  | 'UK'
  | 'CA'
  | 'AU'
  | 'SG'
  | 'MY'
  | 'AE'
  | 'EU'
  | 'INTL';

export type ConversationLanguageMode = 'auto' | 'en' | 'ta' | 'tanglish';

export type MicInputMode = 'auto' | 'tv_safe';

export interface PersonaCalibration {
  momWarmth: number; // 0-100
  friendHype: number; // 0-100
  playfulWit: number; // 0-100
  chiefDirectness: number; // 0-100
}

export interface CheckInSchedule {
  pausedAll: boolean;
  morningEnabled: boolean;
  morningTime: string; // HH:MM
  afternoonEnabled: boolean;
  afternoonTime: string;
  eveningEnabled: boolean;
  eveningTime: string;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
}

export interface TrustedContact {
  id: string;
  name: string;
  relation: string;
  phone: string;
}

export interface UserProfile {
  name: string;
  email: string;
  adultConfirmed: boolean;
  disclosureAcceptedAt: string | null;
  countryCode: CountryCode;
  preferredLanguage: 'auto' | 'en-US' | 'en-IN' | 'ta-IN';
  onboardingCompleted: boolean;
  role?: 'member' | 'admin';
  activated?: boolean;
  disabled?: boolean;
  activationCodeUsed?: string | null;
}

export interface ActivationCodeRecord {
  code: string;
  label: string;
  createdBy: string;
  active: boolean;
  maxUses: number;
  usedCount: number;
  grantsRole?: 'member' | 'admin';
  durationDays?: number | null;
  lastUsedBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUserRecord {
  uid: string;
  name: string;
  email: string;
  role: 'member' | 'admin';
  activated: boolean;
  disabled: boolean;
  activationCodeUsed: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MaintenanceModeState {
  enabled: boolean;
  message: string;
  updatedBy: string;
  updatedAt: string;
}

export interface VaultMetadata {
  version: 1;
  mode: 'passphrase' | 'auto';
  saltB64: string;
  iterations: number;
  verifier: string;
  updatedAt: string;
}

export type UiThemeId =
  | 'coastal_calm'
  | 'twilight_lavender'
  | 'berry_rose'
  | 'matcha_cream'
  | 'plum_sage'
  | 'mint_coral'
  | 'sunset_coast'
  | 'midnight_ember'
  | 'peach_oat'
  | 'obsidian_crimson'
  | 'spidey_comic';

export interface KidModeConfig {
  enabled: boolean;
  childName: string;
  parentMission: string;
  missionRefusalCount: number;
  missionMaxTries?: 2 | 3;
  missionStatus: 'idle' | 'active' | 'resolved' | 'deferred';
  parentExitPin: string;
  requireParentExitGate: boolean;
}

export interface CompanionSettings {
  voiceName: string;
  speechLanguage: 'auto' | 'ta-IN' | 'en-IN' | 'en-US';
  conversationMode?: ConversationLanguageMode;
  micLanguage?: 'en-IN' | 'ta-IN';
  micInputMode?: MicInputMode;
  voiceRate?: number; // 0.8 - 1.25
  voicePitch?: number; // 0.85 - 1.2
  avatarStyle: AvatarStyle;
  speakResponses: boolean;
  memoryEnabled: boolean;
  askPermissionBeforeAdvice: boolean;
  reducedMotion?: boolean;
  themePreference?: 'dark' | 'light';
  uiTheme?: UiThemeId;
  customRivUrl?: string;
  customGlbUrl?: string;
  personaCalibration?: PersonaCalibration;
  checkInSchedule?: CheckInSchedule;
  trustedContacts?: TrustedContact[];
  kidMode?: KidModeConfig;
}

export interface MemoryItem {
  id: string;
  text: string;
  category: MemoryCategory;
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MoodCheckIn {
  id: string;
  emotion: MoodEmotion;
  intensity: number; // 1 to 10
  note: string;
  tags: string[];
  createdAt: string;
}

export type StoryMoodStamp =
  | 'Energized'
  | 'Chill'
  | 'Grateful'
  | 'Tired'
  | 'Overthinking'
  | 'Proud';

export interface JournalEntry {
  id: string;
  title: string;
  content: string;
  moodEmotion?: MoodEmotion | null;
  moodStamp?: StoryMoodStamp | null;
  moodIntensity?: number | null;
  pinned?: boolean;
  starred?: boolean;
  followUpQuestions: string[];
  entryType?:
    | 'freeform'
    | 'auto_story'
    | 'receipt'
    | 'weekly_highlight'
    | 'happy_moment'
    | 'hard_lesson';
  linkedPillars?: string[];
  aiReflection?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResilienceReceipt {
  id: string;
  title: string;
  context: string;
  pillar: string;
  date: string;
  source: 'chat' | 'task' | 'manual';
}

export interface ExerciseStep {
  index: number;
  title: string;
  instruction: string;
  prompt?: string;
  durationSeconds?: number;
  breathPhase?: 'inhale' | 'hold' | 'exhale' | 'rest';
}

export interface CopingExercise {
  id: string;
  title: string;
  category: ExerciseCategory;
  categoryLabel: string;
  durationMinutes: number;
  summary: string;
  whenHelpful: string;
  evidenceNote: string;
  hasBreathingPacer?: boolean;
  breathPattern?: {
    inhaleSec: number;
    holdSec: number;
    exhaleSec: number;
    restSec: number;
    cycles: number;
  };
  steps: ExerciseStep[];
}

export interface PracticeSessionRecord {
  id: string;
  exerciseId: string;
  exerciseTitle: string;
  category: ExerciseCategory;
  durationMinutes: number;
  reflectionNote: string;
  beforeMood?: MoodEmotion | null;
  afterFeeling?: string;
  completedAt: string;
}

export type RhythmFlow = 'morning' | 'afternoon' | 'evening' | 'anytime';

export type ReminderTone = 'mom_care' | 'best_friend' | 'witty_roast';

export type PillarPulse = 'Thriving' | 'Steady' | 'Needs Care' | 'Quiet';

export interface PillarGoalStep {
  id: string;
  text: string;
  done: boolean;
}

export interface PillarGoal {
  id: string;
  title: string;
  completed: boolean;
  steps?: PillarGoalStep[];
  source: 'agentic' | 'manual';
  createdAt: string;
}

export interface LifePillar {
  id: string;
  name: string;
  intention: string;
  focusAreas: string[];
  isCore: boolean;
  archived?: boolean;
  goals: PillarGoal[];
  createdAt: string;
}

export type UserFeelingPreset =
  | 'auto'
  | 'heavy'
  | 'overthinking'
  | 'tired'
  | 'hopeful'
  | 'fired_up';

export interface RhythmTask {
  id: string;
  title: string;
  flow: RhythmFlow;
  pillar: string;
  completed: boolean;
  source: 'agentic' | 'manual';
  queueStatus?: 'approved' | 'pending_review';
  reminderTone?: ReminderTone;
  scheduledTime?: string; // optional HH:MM
  scheduledDay?: 'today' | 'tomorrow';
  snoozeCount?: number;
  createdAt: string;
}

export interface DailyAnchor {
  id: string;
  title: string;
  pillar: string;
  frequency: 'daily' | 'weekly';
  completedDates: string[]; // YYYY-MM-DD strings
  createdAt: string;
}

export interface PillarFocusItem {
  id: string;
  pillar: string;
  focus: string;
  source: 'agentic' | 'manual';
  createdAt: string;
}

export type MicroLogKind =
  | 'expense'
  | 'water'
  | 'sleep'
  | 'workout'
  | 'nutrition'
  | 'habit';

export interface MicroLogEntry {
  id: string;
  kind: MicroLogKind;
  summary: string;
  amountInr?: number | null;
  quantity?: number | null;
  unit?: string | null;
  loggedDate: string; // YYYY-MM-DD (IST)
  source: 'chat' | 'voice' | 'manual';
  createdAt: string;
}

export interface DailyTrackerEntry {
  loggedDate: string; // YYYY-MM-DD
  sleepTime: string; // e.g. "23:15" or ""
  wakeTime: string; // e.g. "07:00" or ""
  waterLiters: number; // e.g. 2.25
  meals: string[];
  exercise: string;
  updatedAt: string;
}

export interface DailyTrackerStreaks {
  hydration: number;
  sleep: number;
  quests: number;
}

export interface MusicQueueTrack {
  videoId: string;
  title: string;
  artist?: string | null;
  thumbnailUrl?: string | null;
  embedUrl: string;
  canonicalUrl: string;
}

export interface SongMoodAffinity {
  id: string;
  title: string;
  artist?: string | null;
  moodBucket: 'comfort' | 'uplift' | 'focus';
  feelingContext: string;
  playCount: number;
  lastPlayedAt: string;
}

export interface AgenticActionNotice {
  kind:
    | 'quest'
    | 'todo_completed'
    | 'goal_created'
    | 'goal_completed'
    | 'win'
    | 'memory'
    | 'task'
    | 'pillar'
    | 'journal'
    | 'star_day'
    | 'hard_lesson'
    | 'mood'
    | 'micro_log'
    | 'setting'
    | 'tracker'
    | 'navigation';
  taskId: string;
  taskTitle: string;
  flow?: RhythmFlow;
  pillar?: string;
  targetPage: NavPage;
  undone?: boolean;
  undoSettingsPatch?: Partial<CompanionSettings>;
  undoTrackerSnapshot?: {
    loggedDate: string;
    previous: DailyTrackerEntry | null;
  };
  undoPreviousPage?: NavPage;
  undoPersonaSnapshot?: UserPersonaFile;
  undoPreviousMemory?: MemoryItem | null;
  source?: 'persona' | 'memory';
}

export interface ChatImageAttachment {
  id: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';
  base64Data: string;
  previewDataUrl: string;
  fileName?: string;
}

export interface FocusSprintSession {
  id: string;
  taskTitle: string;
  pillar: string;
  durationSeconds: number;
  status: 'ready' | 'running' | 'paused' | 'completed' | 'cancelled';
  startedAt?: string;
  completedAt?: string;
  winLogged?: boolean;
}

export interface ProactiveNudge {
  id: string;
  kind: 'overload' | 'imbalance' | 'streak' | 'evening_wrap';
  eyebrow: string;
  message: string;
  actionLabel: string;
  secondaryLabel?: string;
  actionType: 'lighten_list' | 'start_breather_sprint' | 'send_prompt' | 'open_story';
  promptText?: string;
  pillarId?: string;
  deferTaskIds?: string[];
}

export interface TranscriptEntry {
  id: string;
  role: 'assistant' | 'user' | 'system';
  text: string;
  timestamp: string;
  mode?: CompanionMode;
  personaMood?: SivamMoodMode;
  toolsUsed?: string[];
  agenticAction?: AgenticActionNotice;
  agenticActions?: AgenticActionNotice[];
  imagePreviewUrl?: string;
  focusSprint?: FocusSprintSession;
  crisisFlag?: boolean;
}

export interface CrisisAssessment {
  triggered: boolean;
  severity: 'none' | 'imminent' | 'elevated';
  category: 'none' | 'self_harm' | 'harm_others' | 'acute_danger';
  matchedReason: string | null;
  triggeredAt: string;
  sourceText: string;
}

export interface NextStepSuggestion {
  id: string;
  title: string;
  detail: string;
  status: 'offered' | 'accepted' | 'completed' | 'skipped';
  saved: boolean;
  exerciseId?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface UserPersonaHealth {
  sleepRhythm: string;
  waterTarget: string;
  dietaryPrefs: string;
  energyPatterns: string;
}

export interface UserPersonaTastes {
  foods: string[];
  music: string[];
  movies: string[];
  hobbies: string[];
  commStyle: string;
  petPeeves: string[];
}

export type UserPersonaSection =
  | 'likes'
  | 'dislikes'
  | 'dreams'
  | 'favoriteSongs'
  | 'situation'
  | 'lifestyle'
  | 'career'
  | 'goals'
  | 'insecurities'
  | 'strengths'
  | 'growthEdges'
  | 'values'
  | 'keyPeople'
  | 'recentContext';

export interface UserPersonaFile {
  summary: string;
  goals: string[];
  health: UserPersonaHealth;
  tastes: UserPersonaTastes;
  keyPeople: string[];
  recentContext: string[];
  likes: string[];
  dislikes: string[];
  dreams: string[];
  favoriteSongs: string[];
  situation: string[];
  lifestyle: string[];
  career: string[];
  insecurities: string[];
  strengths: string[];
  growthEdges: string[];
  values: string[];
  updatedAt: string;
}

export interface LearnPersonaDiffPatch {
  hasChanges: boolean;
  learnedLabel?: string;
  personaPatch?: {
    summary?: string;
    goalsAdd?: string[];
    goalsRemove?: string[];
    health?: Partial<UserPersonaHealth>;
    tastes?: {
      foodsAdd?: string[];
      musicAdd?: string[];
      moviesAdd?: string[];
      hobbiesAdd?: string[];
      commStyle?: string;
      petPeevesAdd?: string[];
    };
    keyPeopleAdd?: string[];
    recentContextAdd?: string[];
  };
  memories?: Array<{
    text: string;
    category: MemoryCategory;
  }>;
}

export interface SivamDatabase {
  profile: UserProfile;
  settings: CompanionSettings;
  memories: MemoryItem[];
  moodCheckIns: MoodCheckIn[];
  journalEntries: JournalEntry[];
  practiceSessions: PracticeSessionRecord[];
  nextSteps: NextStepSuggestion[];
  userPersona?: UserPersonaFile;
  pillars?: LifePillar[];
  rhythmTasks?: RhythmTask[];
  dailyAnchors?: DailyAnchor[];
  resilienceReceipts?: ResilienceReceipt[];
  pillarFocuses?: PillarFocusItem[];
  microLogs?: MicroLogEntry[];
  dailyTrackers?: Record<string, DailyTrackerEntry>;
  songAffinities?: SongMoodAffinity[];
  vaultMeta?: VaultMetadata | null;
  messages: TranscriptEntry[];
}

export type SubscriptionPlanMode = 'free' | 'pro';

export type SubscriptionStatus =
  | 'free'
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'canceled';

export type BillingCycle = 'monthly' | 'yearly';

export interface UserBillingSubscription {
  plan: SubscriptionPlanMode;
  status: SubscriptionStatus;
  billingCycle: BillingCycle | null;
  subscriptionId: string | null;
  customerId: string | null;
  promoCode?: string | null;
  trialDays?: number | null;
  hasUsedTrial: boolean;
  cancelAtCycleEnd: boolean;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  graceUntil: string | null;
  dailyMessageCount: number;
  lastMessageDate: string;
  updatedAt: string;
}

export const FREE_TIER_LIMITS = {
  dailyMessages: 10,
  maxCorePillars: 4,
  maxActiveQuests: 5,
  maxManualJournalEntries: 10,
} as const;

