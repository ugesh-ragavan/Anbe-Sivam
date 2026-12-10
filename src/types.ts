export type NavPage =
  | 'home'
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

export type MemoryCategory = 'preference' | 'boundary' | 'coping' | 'context';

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
}

export interface CompanionSettings {
  voiceName: string;
  speechLanguage: 'auto' | 'ta-IN' | 'en-IN' | 'en-US';
  conversationMode?: ConversationLanguageMode;
  micLanguage?: 'en-IN' | 'ta-IN';
  voiceRate?: number; // 0.8 - 1.25
  voicePitch?: number; // 0.85 - 1.2
  avatarStyle: AvatarStyle;
  speakResponses: boolean;
  memoryEnabled: boolean;
  askPermissionBeforeAdvice: boolean;
  reducedMotion?: boolean;
  themePreference?: 'dark' | 'light';
  customRivUrl?: string;
  customGlbUrl?: string;
  personaCalibration?: PersonaCalibration;
  checkInSchedule?: CheckInSchedule;
  trustedContacts?: TrustedContact[];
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

export interface JournalEntry {
  id: string;
  title: string;
  content: string;
  moodEmotion?: MoodEmotion | null;
  moodIntensity?: number | null;
  followUpQuestions: string[];
  entryType?: 'freeform' | 'auto_story' | 'receipt';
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

export interface AgenticActionNotice {
  kind: 'task' | 'pillar' | 'journal' | 'mood';
  taskId: string;
  taskTitle: string;
  flow?: RhythmFlow;
  pillar?: string;
  targetPage: 'rhythm' | 'pillars' | 'journal' | 'progress';
  undone?: boolean;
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

export interface SivamDatabase {
  profile: UserProfile;
  settings: CompanionSettings;
  memories: MemoryItem[];
  moodCheckIns: MoodCheckIn[];
  journalEntries: JournalEntry[];
  practiceSessions: PracticeSessionRecord[];
  nextSteps: NextStepSuggestion[];
  pillars?: LifePillar[];
  rhythmTasks?: RhythmTask[];
  dailyAnchors?: DailyAnchor[];
  resilienceReceipts?: ResilienceReceipt[];
  pillarFocuses?: PillarFocusItem[];
  messages: TranscriptEntry[];
}
