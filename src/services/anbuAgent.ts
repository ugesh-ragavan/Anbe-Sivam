import type {
  AvatarStyle,
  CheckInSchedule,
  ConversationLanguageMode,
  DailyAnchor,
  DailyTrackerEntry,
  DailyTrackerStreaks,
  JournalEntry,
  LearnPersonaDiffPatch,
  LifePillar,
  MemoryCategory,
  MemoryItem,
  MicroLogEntry,
  MicroLogKind,
  PersonaCalibration,
  PillarPulse,
  ResilienceReceipt,
  RhythmFlow,
  RhythmTask,
  SivamDatabase,
  SivamMoodMode,
  SongMoodAffinity,
  UserFeelingPreset,
  UserPersonaFile,
} from '../types';
import {
  formatIstDate,
  getIstHour,
  getIstIsoDate,
  getIstWeekDates,
  toIstIsoDate,
} from '../utils/istTime';

export interface SivamVoiceOption {
  id: string;
  label: string;
  gender: 'male' | 'female' | 'robot';
  tagline: string;
}

export const SIVAM_VOICE_OPTIONS: SivamVoiceOption[] = [
  { id: 'Puck', label: 'Arun', gender: 'male', tagline: 'Casual, sharp & witty' },
  { id: 'Charon', label: 'Bala', gender: 'male', tagline: 'Chill, deep & grounded' },
  { id: 'Zephyr', label: 'Selvi', gender: 'female', tagline: 'Natural everyday buddy' },
  { id: 'Kore', label: 'Suba', gender: 'female', tagline: 'Crisp & straight-talking' },
  { id: 'Aoede', label: 'Sree', gender: 'female', tagline: 'Playful, warm & expressive' },
  { id: 'Robot', label: 'Robo', gender: 'robot', tagline: 'Playful crisp synth-bot voice' },
];

const VALID_VOICE_IDS = new Set(SIVAM_VOICE_OPTIONS.map((v) => v.id));

const VOICE_NAME_ALIASES: Record<string, string> = {
  arun: 'Puck',
  akhil: 'Puck',
  bala: 'Charon',
  selvi: 'Zephyr',
  suba: 'Kore',
  sree: 'Aoede',
  robo: 'Robot',
  robot: 'Robot',
  bot: 'Robot',
  puck: 'Puck',
  charon: 'Charon',
  zephyr: 'Zephyr',
  kore: 'Kore',
  aoede: 'Aoede',
  fenrir: 'Charon',
  orus: 'Charon',
  leda: 'Aoede',
};

export function normalizeVoiceName(voiceName?: string | null): string {
  const clean = String(voiceName || '').trim();
  if (VALID_VOICE_IDS.has(clean)) return clean;
  const alias = VOICE_NAME_ALIASES[clean.toLowerCase()];
  if (alias) return alias;
  return 'Puck';
}

export const FEMALE_AVATAR_STYLES = new Set<AvatarStyle>([
  'sivam_anu',
  'sivam_lux',
  'sivam_bob',
]);

export const MALE_AVATAR_STYLES = new Set<AvatarStyle>([
  'sivam_rive',
  'sivam_curly',
  'sivam_3d',
  'minimal_boy',
  'handsome_boy',
]);

export const ROBOT_AVATAR_STYLES = new Set<AvatarStyle>(['cute_robot']);

const FEMALE_VOICE_IDS = new Set(
  SIVAM_VOICE_OPTIONS.filter((v) => v.gender === 'female').map((v) => v.id)
);

export function isFemaleAvatar(style?: AvatarStyle | string | null): boolean {
  return Boolean(style && FEMALE_AVATAR_STYLES.has(style as AvatarStyle));
}

export function isMaleAvatar(style?: AvatarStyle | string | null): boolean {
  return Boolean(style && MALE_AVATAR_STYLES.has(style as AvatarStyle));
}

export function isRobotAvatar(style?: AvatarStyle | string | null): boolean {
  return Boolean(style && ROBOT_AVATAR_STYLES.has(style as AvatarStyle));
}

export function isFemaleVoice(voiceName?: string | null): boolean {
  return FEMALE_VOICE_IDS.has(normalizeVoiceName(voiceName));
}

export function isRobotVoice(voiceName?: string | null): boolean {
  return normalizeVoiceName(voiceName) === 'Robot';
}

export function getDefaultVoiceForAvatar(style?: AvatarStyle | string | null): string {
  switch (style) {
    case 'cute_robot':
      return 'Robot'; // Robo — synth-bot voice for Gentle Bot
    case 'sivam_anu':
      return 'Zephyr'; // Selvi — natural warm female voice
    case 'sivam_lux':
      return 'Kore'; // Suba — crisp stylish female voice
    case 'sivam_bob':
      return 'Aoede'; // Nila — smooth expressive female voice
    default:
      return 'Puck'; // Arun — default male voice
  }
}

/**
 * Returns only female voices for female avatars, only male voices for male avatars,
 * only robot voice for Gentle Bot, and all voices for neutral aura avatars.
 */
export function getVoiceOptionsForAvatar(
  style?: AvatarStyle | string | null
): SivamVoiceOption[] {
  if (isRobotAvatar(style)) {
    return SIVAM_VOICE_OPTIONS.filter((v) => v.gender === 'robot');
  }
  if (isFemaleAvatar(style)) {
    return SIVAM_VOICE_OPTIONS.filter((v) => v.gender === 'female');
  }
  if (isMaleAvatar(style)) {
    return SIVAM_VOICE_OPTIONS.filter((v) => v.gender === 'male');
  }
  return SIVAM_VOICE_OPTIONS;
}

/**
 * When the user switches avatars, automatically pair Gentle Bot with Robot voice,
 * female characters with their signature female voice, and male characters with a male voice.
 */
export function resolveVoiceForAvatarChange(
  nextStyle: AvatarStyle,
  currentVoice?: string | null
): string | null {
  if (isRobotAvatar(nextStyle)) {
    return 'Robot';
  }
  if (isFemaleAvatar(nextStyle)) {
    return getDefaultVoiceForAvatar(nextStyle);
  }
  if (isMaleAvatar(nextStyle) && (isFemaleVoice(currentVoice) || isRobotVoice(currentVoice))) {
    return 'Puck';
  }
  return null;
}

/**
 * Enforces that Gentle Bot always uses Robot voice, female characters always use a female voice,
 * and male characters always use a male voice.
 */
export function resolveEffectiveVoiceName(
  voiceName?: string | null,
  avatarStyle?: AvatarStyle | string | null
): string {
  const normalized = normalizeVoiceName(voiceName);
  if (isRobotAvatar(avatarStyle)) {
    return 'Robot';
  }
  if (isFemaleAvatar(avatarStyle) && !isFemaleVoice(normalized)) {
    return getDefaultVoiceForAvatar(avatarStyle);
  }
  if (isMaleAvatar(avatarStyle) && (isFemaleVoice(normalized) || isRobotVoice(normalized))) {
    return 'Puck';
  }
  return normalized;
}

export interface AnbuQuickPulse {
  label: string;
  targetMood: SivamMoodMode;
  hint: string;
}

export const ANBU_QUICK_PULSES: AnbuQuickPulse[] = [
  {
    label: 'Sing a song',
    targetMood: 2,
    hint: 'Anbu thinks of the melody & sings Tamil or English songs aloud',
  },
  {
    label: 'Play music on YouTube',
    targetMood: 2,
    hint: 'Instant full-song YouTube player right inside Anbu’s floating window',
  },
  {
    label: 'Game time',
    targetMood: 2,
    hint: 'Play X/O, Dumb Charades, Rock Paper Scissors, Guess the Movie & more',
  },
  {
    label: 'Give me honest feedback',
    targetMood: 3,
    hint: 'Straight-up, zero-sugarcoating critic take on your idea or plan',
  },
  {
    label: 'Write or talk for me',
    targetMood: 0,
    hint: 'Draft a tricky text, email, pitch, or tough reply together',
  },
  {
    label: 'Lecture time',
    targetMood: 0,
    hint: 'Chapter-by-chapter audio deep dive on any topic',
  },
  {
    label: 'Am I doing good?',
    targetMood: 2,
    hint: 'Honest check-in backed by your real wins & progress',
  },
];

export const USER_FEELING_PRESETS: Array<{
  id: UserFeelingPreset;
  label: string;
  mappedMood: SivamMoodMode | null;
  contextHint: string;
}> = [
  { id: 'auto', label: 'Auto', mappedMood: null, contextHint: 'Anbu matches your vibe automatically' },
  { id: 'heavy', label: 'Heavy', mappedMood: 1, contextHint: 'Real care · zero lectures' },
  { id: 'overthinking', label: 'Overthinking', mappedMood: 3, contextHint: 'Straight talk & honest clarity' },
  { id: 'tired', label: 'Tired', mappedMood: 1, contextHint: 'Chill check-in & zero pressure' },
  { id: 'hopeful', label: 'Hopeful', mappedMood: 0, contextHint: 'Sharp listening & clear thinking' },
  { id: 'fired_up', label: 'Fired Up', mappedMood: 2, contextHint: 'Full best-friend hype' },
];

export const ANBU_GREETINGS: Record<
  SivamMoodMode,
  {
    eyebrow: string;
    message: string;
    tamilWhisper: string;
  }
> = {
  0: {
    eyebrow: 'Straight-Up Friend · Sharp & Real',
    message:
      "Alright, spill it — what's on your mind today? Need an honest take, help writing something, or just wanna hang out?",
    tamilWhisper: 'சொல்லு, என்ன மேட்டர்? நேரா பேசு.',
  },
  1: {
    eyebrow: 'Real Care · Zero Drama',
    message:
      'Hey, pause for a second — you’ve been carrying a lot. Did you actually eat and take a breather, or are we running on fumes again?',
    tamilWhisper: 'முதல்ல கொஞ்சம் மூச்சு விடு. சாப்பிட்டியா இல்லையா?',
  },
  2: {
    eyebrow: 'Best Friend Hype · Receipts Ready',
    message:
      "Look at you pretending you didn't just pull through a wild week. Want me to pull your receipts or are you gonna admit you're doing alright?",
    tamilWhisper: 'நீ சும்மா இல்ல பாஸ் — செம்மயா பண்ணிருக்க.',
  },
  3: {
    eyebrow: 'Honest Critic · Straight Talk',
    message:
      "Want the polite answer or the real one? Pitch me whatever you're thinking — I'll give you the unfiltered version and help make it better.",
    tamilWhisper: 'சும்மா ஐஸ் வைக்க மாட்டேன் — நேர்மையா சொல்லட்டுமா?',
  },
};

export const DEFAULT_PERSONA_CALIBRATION: PersonaCalibration = {
  momWarmth: 65,
  friendHype: 75,
  playfulWit: 80,
  chiefDirectness: 85,
};

export type ToneBalancePreset = 'balanced' | 'nurturing' | 'therapist' | 'hype' | 'witty';

export const TONE_BALANCE_PRESETS: Array<{
  id: ToneBalancePreset;
  label: string;
  description: string;
  calibration: PersonaCalibration;
}> = [
  {
    id: 'balanced',
    label: 'Real Best Friend',
    description: 'Sharp, direct, zero diplomacy, playful sarcasm, and real care underneath.',
    calibration: { momWarmth: 65, friendHype: 75, playfulWit: 80, chiefDirectness: 85 },
  },
  {
    id: 'nurturing',
    label: 'Warm & Caring',
    description: 'Softer ride-or-die care — still real and natural, with gentler teasing.',
    calibration: { momWarmth: 92, friendHype: 60, playfulWit: 35, chiefDirectness: 60 },
  },
  {
    id: 'therapist',
    label: 'Therapist',
    description:
      '50% friend, 50% grounded therapist — listens deeply, helps you settle naturally, and works through things without forced positivity.',
    calibration: { momWarmth: 84, friendHype: 30, playfulWit: 15, chiefDirectness: 55 },
  },
  {
    id: 'hype',
    label: 'Full Hype',
    description: 'High-energy cheerleader friend — loud wins, fast momentum, zero excuses.',
    calibration: { momWarmth: 60, friendHype: 95, playfulWit: 65, chiefDirectness: 85 },
  },
  {
    id: 'witty',
    label: 'Extra Sarcastic',
    description: 'Maximum banter, deadpan roasts, and straight-on-face nudges to get you moving.',
    calibration: { momWarmth: 50, friendHype: 70, playfulWit: 96, chiefDirectness: 92 },
  },
];

export function detectToneBalancePreset(
  calibration?: PersonaCalibration | null
): ToneBalancePreset {
  const cal = calibration || DEFAULT_PERSONA_CALIBRATION;
  if (cal.playfulWit <= 25 && cal.friendHype <= 45) return 'therapist';
  if (cal.momWarmth >= 85 && cal.playfulWit <= 45) return 'nurturing';
  if (cal.friendHype >= 90) return 'hype';
  if (cal.playfulWit >= 90) return 'witty';
  return 'balanced';
}

export function getMoodModeForTonePreset(preset: ToneBalancePreset): SivamMoodMode {
  switch (preset) {
    case 'nurturing':
    case 'therapist':
      return 1;
    case 'hype':
      return 2;
    case 'witty':
      return 3;
    case 'balanced':
    default:
      return 0;
  }
}

export const DEFAULT_CHECKIN_SCHEDULE: CheckInSchedule = {
  pausedAll: false,
  morningEnabled: true,
  morningTime: '08:30',
  afternoonEnabled: true,
  afternoonTime: '14:30',
  eveningEnabled: true,
  eveningTime: '21:00',
  quietHoursEnabled: true,
  quietStart: '22:30',
  quietEnd: '07:00',
};

export function normalizePillarId(raw?: string): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!cleaned || cleaned === 'soul' || cleaned === 'mental' || cleaned === 'mindfulness') {
    return 'mind';
  }
  if (cleaned === 'work' || cleaned === 'job' || cleaned === 'study') return 'career';
  if (cleaned === 'body' || cleaned === 'wellness' || cleaned === 'fitness') return 'health';
  if (
    cleaned === 'money' ||
    cleaned === 'spending' ||
    cleaned === 'budget' ||
    cleaned === 'financial' ||
    cleaned === 'expenses'
  ) {
    return 'finance';
  }
  return cleaned;
}

export function getTodayIsoDate(offsetDays = 0): string {
  return getIstIsoDate(offsetDays);
}

export function getCurrentWeekDates(): Array<{ iso: string; label: string; isToday: boolean }> {
  return getIstWeekDates();
}

export const DEFAULT_CORE_PILLARS: LifePillar[] = [
  {
    id: 'career',
    name: 'Career',
    intention: 'Steady craft, purposeful momentum, and finishing meaningful work without burnout.',
    focusAreas: ['Deep focus', 'Portfolio & projects', 'Skill milestones'],
    isCore: true,
    archived: false,
    goals: [
      {
        id: 'goal-career-1',
        title: 'Protect one distraction-free 45-minute deep work block',
        completed: false,
        steps: [
          { id: 'st-c1', text: 'Pick the single task that matters most today', done: true },
          { id: 'st-c2', text: 'Silence notifications for 45 minutes', done: false },
        ],
        source: 'manual',
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString(),
      },
    ],
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
  },
  {
    id: 'health',
    name: 'Health',
    intention: 'Gentle hydration, nourishing meals, restorative sleep, and daily movement.',
    focusAreas: ['Sleep rhythm', 'Hydration', 'Light movement', 'Recovery'],
    isCore: true,
    archived: false,
    goals: [
      {
        id: 'goal-health-1',
        title: 'Consistent wind-down before midnight and steady water intake',
        completed: false,
        steps: [
          { id: 'st-h1', text: 'Keep a water bottle within arm’s reach', done: true },
          { id: 'st-h2', text: 'Step away from screens 20 minutes before bed', done: false },
        ],
        source: 'manual',
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 16).toISOString(),
      },
    ],
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
  },
  {
    id: 'finance',
    name: 'Finance',
    intention: 'Calm awareness around daily spending, savings cushion, bills, and money clarity.',
    focusAreas: ['Daily spending', 'Savings cushion', 'Bills clarity', 'Financial peace'],
    isCore: true,
    archived: false,
    goals: [
      {
        id: 'goal-finance-1',
        title: 'Keep a simple weekly pulse on spending and protect monthly savings',
        completed: false,
        steps: [
          { id: 'st-f1', text: 'Jot down today’s expenses without judgment', done: false },
          { id: 'st-f2', text: 'Review upcoming bills before the weekend', done: false },
        ],
        source: 'manual',
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 14).toISOString(),
      },
    ],
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
  },
  {
    id: 'mind',
    name: 'Mind',
    intention: 'Inner calm, honest self-awareness, emotional decompression, and kind boundaries.',
    focusAreas: ['Mindfulness', 'Mental load', 'Emotional clarity', 'Boundaries'],
    isCore: true,
    archived: false,
    goals: [
      {
        id: 'goal-mind-1',
        title: 'Decompress mentally each evening without replaying the whole day',
        completed: false,
        steps: [
          { id: 'st-m1', text: 'Take 3 slow exhales when switching off work', done: false },
          { id: 'st-m2', text: 'Name one quiet win from today', done: false },
        ],
        source: 'manual',
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
      },
    ],
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
  },
];

export const DEFAULT_DAILY_ANCHORS: DailyAnchor[] = [
  {
    id: 'anchor-water',
    title: 'Morning hydration & slow shoulder drop',
    pillar: 'health',
    frequency: 'daily',
    completedDates: [getTodayIsoDate(0), getTodayIsoDate(-1)],
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
  },
  {
    id: 'anchor-focus',
    title: 'Pick one realistic priority before checking messages',
    pillar: 'career',
    frequency: 'daily',
    completedDates: [getTodayIsoDate(-1)],
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
  },
  {
    id: 'anchor-finance',
    title: '2-minute calm spend & money check-in',
    pillar: 'finance',
    frequency: 'daily',
    completedDates: [],
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
  },
  {
    id: 'anchor-unwind',
    title: '5-minute quiet reflection or breath check-in',
    pillar: 'mind',
    frequency: 'daily',
    completedDates: [getTodayIsoDate(-2), getTodayIsoDate(-1)],
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
  },
];

export const INITIAL_RESILIENCE_RECEIPTS: ResilienceReceipt[] = [
  {
    id: 'receipt-seed-1',
    title: 'Showed up for my own peace',
    context: 'Took a deliberate pause to check in with myself instead of running on autopilot.',
    pillar: 'mind',
    date: getTodayIsoDate(-1),
    source: 'manual',
  },
  {
    id: 'receipt-seed-2',
    title: 'Protected energy with morning hydration',
    context: 'Started the morning gently with water and a calm breath before rushing into tasks.',
    pillar: 'health',
    date: getTodayIsoDate(0),
    source: 'task',
  },
];

/**
 * Derives a zero-guilt Pillar Pulse from recent completed steps, active intentions,
 * weekly anchor practice, and resilience receipts. Never punitive or red.
 */
export function computePillarPulse(
  pillar: LifePillar,
  tasks: RhythmTask[],
  anchors: DailyAnchor[],
  receipts: ResilienceReceipt[],
  journals: JournalEntry[]
): PillarPulse {
  const weekIsoSet = new Set(getCurrentWeekDates().map((d) => d.iso));
  const pillarTasks = tasks.filter(
    (t) => normalizePillarId(t.pillar) === pillar.id && t.queueStatus !== 'pending_review'
  );
  const completedTasks = pillarTasks.filter((t) => t.completed).length;
  const openTasks = pillarTasks.filter((t) => !t.completed).length;

  const pillarAnchors = anchors.filter((a) => normalizePillarId(a.pillar) === pillar.id);
  const anchorHitsThisWeek = pillarAnchors.reduce(
    (acc, a) => acc + a.completedDates.filter((d) => weekIsoSet.has(d)).length,
    0
  );

  const pillarReceipts = receipts.filter((r) => normalizePillarId(r.pillar) === pillar.id).length;
  const completedGoals = pillar.goals.filter((g) => g.completed).length;
  const linkedJournals = journals.filter((j) =>
    (j.linkedPillars || []).map((p) => normalizePillarId(p)).includes(pillar.id)
  ).length;

  const momentumScore =
    completedTasks * 2 + anchorHitsThisWeek + pillarReceipts * 2 + completedGoals * 3 + linkedJournals;

  if (momentumScore >= 5) return 'Thriving';
  if (momentumScore >= 2) return 'Steady';
  return openTasks > 0 || pillar.goals.some((g) => !g.completed) ? 'Needs Care' : 'Steady';
}

export function buildReminderNudgeCopy(task: RhythmTask, pillarName: string): string {
  const tone = task.reminderTone || 'mom_care';
  const snoozes = task.snoozeCount || 0;

  if (tone === 'witty_roast') {
    if (snoozes >= 3) {
      return `Snooze #${snoozes} on "${task.title}"? At this rate this task qualifies for heritage landmark status. Give it 3 gloriously messy minutes and watch it vanish.`;
    }
    if (snoozes === 2) {
      return `Alright legend, you've snoozed "${task.title}" twice now—staring at it won't summon a fairy godmother. Knock out the first tiny step for your ${pillarName} pillar and I'll hype you right after.`;
    }
    return `Friendly side-eye check: "${task.title}" (${pillarName}) is still waiting. Beat procrastination in 2 minutes flat—start ugly!`;
  }

  if (tone === 'best_friend') {
    return `Hey champ—quick nudge on "${task.title}" for your ${pillarName} pillar. Future-you is going to feel SO relieved once this tiny win is logged!`;
  }

  // mom_care default
  return `Gentle check-in, kanna: whenever you've had a sip of water and a breath, "${task.title}" (${pillarName}) is ready for you—no rush, just one soft step.`;
}

export function buildPersonaPreviewSample(
  calibration: PersonaCalibration,
  languageMode: ConversationLanguageMode = 'ta',
  userName = ''
): { text: string; moodMode: SivamMoodMode; label: string } {
  const name = userName && userName !== 'Friend' ? userName : 'friend';
  const preset = detectToneBalancePreset(calibration);
  const metaMap: Record<ToneBalancePreset, { mood: SivamMoodMode; label: string }> = {
    balanced: { mood: 0, label: 'Balanced Best Friend' },
    nurturing: { mood: 1, label: 'Extra Nurturing Care' },
    therapist: { mood: 1, label: 'Therapist' },
    hype: { mood: 2, label: 'Extra Hype Crew' },
    witty: { mood: 3, label: 'Playful / Witty Banter' },
  };
  const top = metaMap[preset];

  if (languageMode === 'ta') {
    if (preset === 'therapist') {
      return {
        moodMode: 1,
        label: top.label,
        text: `சொல்லுங்க ${name}, என்ன நடக்குதுன்னு பொறுமையா சொல்லுங்க — நான் முழுசா கேக்குறேன். கட்டாயமா எல்லாம் நல்லாதான் இருக்கும்னு சும்மா சொல்லாம, உங்க மனசை கொஞ்சம் ஆசுவாசப்படுத்திட்டு என்ன பண்ணலாம்னு சேர்ந்து பார்க்கலாம்.`,
      };
    }
    if (preset === 'nurturing') {
      return {
        moodMode: 1,
        label: top.label,
        text: `வாங்க ${name}, முதல்ல கொஞ்சம் தண்ணீர் குடிச்சிட்டு ரிலாக்ஸ் பண்ணுங்க. சாப்பிட்டீங்களா? அவசரமே இல்ல — நாம பொறுமையா பார்த்துக்கலாம், நான் இங்கே இருக்கேன்!`,
      };
    }
    if (preset === 'hype') {
      return {
        moodMode: 2,
        label: top.label,
        text: `செம ${name}! நீங்க நினைக்கிறதை விட ரொம்ப ஸ்ட்ராங் — இந்த வாரம் நீங்க முடிச்ச சின்ன சின்ன வெற்றிகளே சூப்பர் ப்ரூஃப். கமான், அடுத்த மூவ் போடலாம்!`,
      };
    }
    if (preset === 'witty') {
      return {
        moodMode: 3,
        label: top.label,
        text: `சரி சரி, அந்த வேலையைப் பார்த்துக்கிட்டே இருந்தா அது தானா முடிஞ்சுடுமா? சும்மா ஐஸ் வைக்காம சொல்றேன் — 3 நிமிஷம் டைமர் வச்சு ஆரம்பிங்க, சிரிச்சிட்டே முடிச்சுடலாம்!`,
      };
    }
    return {
      moodMode: 0,
      label: top.label,
      text: `ஹாய் ${name}! என்ன சீன் இன்னைக்கு? முக்கியமான ரெண்டு ஈஸி வெற்றிகளை முடிச்சிட்டு, மீதியை கூலா நாளைக்கு மாத்திடலாம் — சொல்லு, நேரா விஷயத்துக்கு வருவோம்.`,
    };
  }

  if (languageMode === 'tanglish') {
    if (preset === 'therapist') {
      return {
        moodMode: 1,
        label: top.label,
        text: `Hey ${name}, enna nadakkudhu nu slow-aa sollu, naan muzhusa kekkuren. Edhuvum force panni positive-aa pesama, unga mind-a konjam settle pannitu, adutha step-a serndhu paapom.`,
      };
    }
    if (preset === 'nurturing') {
      return {
        moodMode: 1,
        label: top.label,
        text: `Hey ${name}, saptingala? Modhalla konjam thanni kudichitu relax pannunga. Ellathayum innaike mudikkanum nu tension vendaam — porumaiya paathukalam, naan koodave irukken.`,
      };
    }
    if (preset === 'hype') {
      return {
        moodMode: 2,
        label: top.label,
        text: `Semma ${name}! Neenga ninaikuradha vida romba strong-aa panringa — unga Win Wall-la irukkara wins ellam solid proof. Vanga, adutha move-a super-aa podalam!`,
      };
    }
    if (preset === 'witty') {
      return {
        moodMode: 3,
        label: top.label,
        text: `Seri seri, andha task-a paathukitte irundha adhu thaana mudinjiduma? Ice vekkama solren — oru 3-minute timer pottu start pannunga, sirichitte mudichidalam!`,
      };
    }
    return {
      moodMode: 0,
      label: top.label,
      text: `Hey ${name}, saptingala? Innaiku enna plan? Mukkiyamana rendu quick wins-a mudichitu, meedhiya cool-aa nalaiku shift pannidalam!`,
    };
  }

  // English / Auto
  if (preset === 'therapist') {
    return {
      moodMode: 1,
      label: top.label,
      text: `Hey ${name}, I’m listening — tell me what’s actually going on. No forced silver linings or rushing to fix it right away; let’s slow the noise down together and sort out what helps next.`,
    };
  }
  if (preset === 'nurturing') {
    return {
      moodMode: 1,
      label: top.label,
      text: `Hey ${name}, grab a glass of water and drop your shoulders for a second. Have you eaten properly today? No rush on anything — we’ll take it one gentle step at a time.`,
    };
  }
  if (preset === 'hype') {
    return {
      moodMode: 2,
      label: top.label,
      text: `Main-character check-in, ${name}! You’re doing way better than you give yourself credit for — your Win Wall has the receipts, so let’s grab one more fun win today!`,
    };
  }
  if (preset === 'witty') {
    return {
      moodMode: 3,
      label: top.label,
      text: `Bold strategy staring at that task until it gets shy and finishes itself! Give me 3 gloriously messy minutes on it and I’ll handle the victory lap.`,
    };
  }
  return {
    moodMode: 0,
    label: top.label,
    text: `Hey ${name}! Ready to roll? Let’s pick 1–2 quick wins that’ll make today feel solid and park the extra noise for tomorrow.`,
  };
}

export interface DetectedSilentTask {
  title: string;
  flow: RhythmFlow;
  pillar: string;
  scheduledDay?: 'today' | 'tomorrow';
  scheduledTime?: string;
}

export interface DetectedPillarFocus {
  pillar: string;
  focus: string;
}

export interface DetectedResilienceWin {
  title: string;
  content: string;
  pillar: string;
}

export interface AutonomousExtraction {
  task: DetectedSilentTask | null;
  pillarFocus: DetectedPillarFocus | null;
  resilienceWin: DetectedResilienceWin | null;
}

const TASK_PATTERNS: RegExp[] = [
  /(?:remind me to|don['’]?t let me forget to|note to self:?|add (?:a )?task(?: to)?)\s+([^.!?\n]{3,90})/i,
  /(?:i need to|i have to|i gotta|i should|i must|need to|have to)\s+([^.!?\n]{3,90})/i,
  /(?:please schedule|schedule|book|renew|call|email|send|finish|submit|buy|drink|walk|stretch|meditate|review|pay)\s+([^.!?\n]{2,80})/i,
];

const PILLAR_FOCUS_PATTERNS: RegExp[] = [
  /(?:focus more on|work on my|prioritize|improve my|take better care of my|want to build a habit of)\s+([^.!?\n]{3,85})/i,
  /(?:need more|need better)\s+(sleep|rest|water|exercise|peace|balance|focus|career growth|boundaries|calm|savings|budget|creativity|relationships)([^.!?\n]{0,50})/i,
];

const WIN_PATTERNS: RegExp[] = [
  /\b(i finally|i actually did it|i stood up for myself|i finished|i completed|proud of myself|small win|breakthrough|i got through|i overcame|i nailed|i survived|i said no)\b/i,
];

export function inferFlowFromText(text: string): RhythmFlow {
  const lower = text.toLowerCase();
  if (/\b(morning|breakfast|am|7\s*am|8\s*am|9\s*am|10\s*am|11\s*am|early|wake)\b/.test(lower)) {
    return 'morning';
  }
  if (/\b(evening|night|tonight|dinner|sleep|bed|unwind|6\s*pm|7\s*pm|8\s*pm|9\s*pm|10\s*pm)\b/.test(lower)) {
    return 'evening';
  }
  if (/\b(afternoon|lunch|noon|midday|1\s*pm|2\s*pm|3\s*pm|4\s*pm|5\s*pm)\b/.test(lower)) {
    return 'afternoon';
  }
  return 'anytime';
}

export function inferCurrentFlowFallback(): 'morning' | 'afternoon' | 'evening' {
  const hr = getIstHour();
  if (hr < 12) return 'morning';
  if (hr < 17) return 'afternoon';
  return 'evening';
}

export function inferScheduledDay(text: string): 'today' | 'tomorrow' {
  return /\b(tomorrow|tmrw|next day)\b/i.test(text) ? 'tomorrow' : 'today';
}

export function inferMemoryCategory(text: string): 'preference' | 'boundary' | 'coping' | 'context' {
  const lower = text.toLowerCase();
  if (/\b(don't|do not|hate|avoid|boundary|never|stop asking|no lectures|prefer not)\b/.test(lower)) {
    return 'boundary';
  }
  if (/\b(calm|helps me|ground|breathe|walk|music|reset|when stressed|when anxious|recharge)\b/.test(lower)) {
    return 'coping';
  }
  if (/\b(prefer|like|love|favorite|favourite|tanglish|tamil|english|tone|morning person|night owl)\b/.test(lower)) {
    return 'preference';
  }
  return 'context';
}

export function pickQuestCelebration(itemTitle: string, pillarName: string): string {
  const short = itemTitle.length > 46 ? `${itemTitle.slice(0, 44).trimEnd()}…` : itemTitle;
  const templates = [
    `Boom! “${short}” is done — your ${pillarName} momentum just leveled up!`,
    `Look at you go! Knocked out “${short}” and gave ${pillarName} a solid boost.`,
    `High-five! “${short}” is off the list — future-you is smiling right now.`,
    `Another win on the board! “${short}” done, ${pillarName} looking strong.`,
  ];
  const idx = Math.abs(short.length + pillarName.length) % templates.length;
  return templates[idx];
}

export interface ExtractedStoryStandouts {
  win: { title: string; context: string; pillar: string } | null;
  memory: { text: string; category: 'preference' | 'boundary' | 'coping' | 'context' } | null;
}

/**
 * Extracts standout wins (for Win Wall) and durable personal facts/people/goals
 * (for What SIVAM Remembers) from a journal note or woven story without duplicating existing entries.
 */
export function extractStoryStandouts(params: {
  text: string;
  pillars: LifePillar[];
  existingWinTitles: string[];
  existingMemoryTexts: string[];
}): ExtractedStoryStandouts {
  const { text, pillars, existingWinTitles, existingMemoryTexts } = params;
  const cleaned = text.trim();
  if (cleaned.length < 12) return { win: null, memory: null };

  const sentences = cleaned
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 8);

  const normalizedExistingWins = new Set(
    existingWinTitles.map((t) => t.trim().toLowerCase())
  );
  const normalizedExistingMemories = new Set(
    existingMemoryTexts.map((m) => m.trim().toLowerCase())
  );

  // 1. Detect standout win sentence
  const winRegex =
    /\b(finished|completed|shipped|nailed|proud|win|milestone|crushed|got through|overcame|pulled off|stood up|said no|followed through|kept going|breakthrough|promoted|passed|cleared|launched|ran|worked out|cooked|stayed calm)\b/i;

  let win: ExtractedStoryStandouts['win'] = null;
  const winSentence = sentences.find((s) => winRegex.test(s));
  if (winSentence) {
    const concise =
      winSentence.length > 96
        ? `${winSentence.slice(0, 93).replace(/[.,;:\s]+$/, '')}…`
        : winSentence.replace(/\.$/, '');
    const key = concise.toLowerCase();
    if (!normalizedExistingWins.has(key)) {
      win = {
        title: concise,
        context: 'Captured automatically from your Story.',
        pillar: inferPillarFromText(winSentence, pillars),
      };
    }
  }

  // 2. Detect durable life detail (people, goals, preferences, coping habits)
  const memoryRegex =
    /\b(my mom|my dad|amma|appa|my sister|my brother|my partner|my best friend|my friend|my goal|working toward|training for|preparing for|i love|i really enjoy|helps me calm|helps me recharge|prefer|hate when|trying to build|learning to|moving to|starting a new)\b/i;

  let memory: ExtractedStoryStandouts['memory'] = null;
  const memSentence = sentences.find((s) => memoryRegex.test(s) && s !== winSentence) ||
    sentences.find((s) => memoryRegex.test(s));
  if (memSentence) {
    const concise =
      memSentence.length > 110
        ? `${memSentence.slice(0, 107).replace(/[.,;:\s]+$/, '')}…`
        : memSentence.replace(/\.$/, '');
    const key = concise.toLowerCase();
    if (!normalizedExistingMemories.has(key)) {
      memory = {
        text: concise,
        category: inferMemoryCategory(concise),
      };
    }
  }

  return { win, memory };
}

function inferClockTime(text: string): string | undefined {
  const m = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (!m) return undefined;
  let hour = parseInt(m[1], 10);
  const minute = m[2] ? parseInt(m[2], 10) : 0;
  const meridiem = m[3].toLowerCase();
  if (hour < 1 || hour > 12 || minute < 0 || minute > 59) return undefined;
  if (meridiem === 'pm' && hour < 12) hour += 12;
  if (meridiem === 'am' && hour === 12) hour = 0;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function inferPillarFromText(text: string, pillars?: LifePillar[]): string {
  const lower = text.toLowerCase();

  // Check active custom pillars first so Finance, Hobbies, Relationships, Creativity, etc. auto-match immediately
  if (Array.isArray(pillars)) {
    for (const p of pillars) {
      if (p.archived || p.isCore) continue;
      const keywords = [p.name, ...p.focusAreas]
        .map((k) => k.trim().toLowerCase())
        .filter((k) => k.length >= 3);
      if (keywords.some((kw) => lower.includes(kw))) {
        return p.id;
      }
      // Common natural synonyms for popular custom pillars
      const pLower = p.name.toLowerCase();
      if (
        (pLower.includes('financ') || pLower.includes('money')) &&
        /\b(bank|budget|save|savings|rent|bill|bills|tax|invest|expense|salary|emi|loan)\b/.test(lower)
      ) {
        return p.id;
      }
      if (
        (pLower.includes('relation') || pLower.includes('family') || pLower.includes('social')) &&
        /\b(mom|dad|amma|appa|partner|friend|family|call home|date|sister|brother|parents)\b/.test(lower)
      ) {
        return p.id;
      }
      if (
        (pLower.includes('hobb') || pLower.includes('creativ') || pLower.includes('art')) &&
        /\b(paint|draw|guitar|music|write|novel|photo|craft|sketch|cook|bake|garden|piano)\b/.test(lower)
      ) {
        return p.id;
      }
    }
  }

  if (
    /\b(financ|money|bank|budget|save|savings|rent|bill|bills|tax|invest|expense|spent|spend|salary|emi|loan|upi|rupees?|inr)\b/.test(
      lower
    )
  ) {
    return 'finance';
  }
  if (
    /\b(water|hydrat|sleep|walk|gym|run|stretch|eat|lunch|dinner|breakfast|doctor|meds|rest|nap|workout|health|body|energy|yoga)\b/.test(
      lower
    )
  ) {
    return 'health';
  }
  if (
    /\b(mom|dad|amma|appa|friend|family|journal|meditat|pray|breathe|music|read|gratitude|temple|peace|call home|soul|mind|calm|mindfulness|boundaries|anxiety|overthink|therapy|quiet)\b/.test(
      lower
    )
  ) {
    return 'mind';
  }
  return 'career';
}

function cleanExtractedTitle(raw: string): string {
  const trimmed = raw
    .replace(/^(to\s+|that\s+i\s+)/i, '')
    .replace(/\s+(please|thanks|thank you|okay|ok|da|machan)$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * Silent Conversational Action Detection:
 * Extracts actionable tasks/reminders seamlessly from natural conversation.
 */
export function detectSilentTask(userText: string, pillars?: LifePillar[]): DetectedSilentTask | null {
  const text = userText.trim();
  if (text.length < 6) return null;
  if (/^(am i even doing good|am i doing good|hype me up|give me a 10-?min side quest|i feel drained|roast me|help me sort)/i.test(text)) {
    return null;
  }

  for (let i = 0; i < TASK_PATTERNS.length; i++) {
    const match = text.match(TASK_PATTERNS[i]);
    if (match) {
      const rawTask = i === 2 ? match[0] : match[1];
      const title = cleanExtractedTitle(rawTask);
      if (/^focus more on/i.test(title)) return null;
      if (title.length >= 4 && title.length <= 96) {
        return {
          title,
          flow: inferFlowFromText(text),
          pillar: inferPillarFromText(`${title} ${text}`, pillars),
          scheduledDay: inferScheduledDay(text),
          scheduledTime: inferClockTime(text),
        };
      }
    }
  }
  return null;
}

/**
 * Detects Life Pillar goals/habit intentions and personal breakthroughs / resilience wins
 * across Core (Career, Health, Finance, Mind) AND any Custom Pillars.
 */
export function detectAutonomousActions(
  userText: string,
  pillars?: LifePillar[]
): AutonomousExtraction {
  const text = userText.trim();
  if (text.length < 6) {
    return { task: null, pillarFocus: null, resilienceWin: null };
  }

  let pillarFocus: DetectedPillarFocus | null = null;
  for (const pat of PILLAR_FOCUS_PATTERNS) {
    const m = text.match(pat);
    if (m) {
      const raw = m[2] ? `${m[1]}${m[2]}` : m[1];
      const cleaned = cleanExtractedTitle(raw);
      if (cleaned.length >= 3) {
        pillarFocus = {
          pillar: inferPillarFromText(`${cleaned} ${text}`, pillars),
          focus: cleaned.slice(0, 100),
        };
        break;
      }
    }
  }

  const task = pillarFocus ? null : detectSilentTask(text, pillars);

  let resilienceWin: DetectedResilienceWin | null = null;
  if (!task && !pillarFocus && WIN_PATTERNS.some((re) => re.test(text))) {
    resilienceWin = {
      title: `Receipt of Resilience · ${formatIstDate(new Date(), {
        month: 'short',
        day: 'numeric',
      }, 'en-US')}`,
      content: text.slice(0, 600),
      pillar: inferPillarFromText(text, pillars),
    };
  }

  return { task, pillarFocus, resilienceWin };
}

/**
 * Dynamically chooses the most fitting adaptive persona mode for the user's message.
 */
export function detectPersonaMood(
  userText: string,
  currentMood: SivamMoodMode
): SivamMoodMode {
  const lower = userText.toLowerCase();

  if (
    /\b(side quest|10-?min|roast|procrastinat|lazy|scroll|staring at|blank|avoiding|distract|kick me|push me|meme|overthink)\b/.test(
      lower
    )
  ) {
    return 3; // Witty / Playful Confidant
  }
  if (
    /\b(drained|exhausted|tired|burnout|burnt out|cry|heartbreak|overwhelmed|heavy|can't handle|cant handle|lonely|hurt|sad|sleepy|stressed|mudiyala|kashtam)\b/.test(
      lower
    )
  ) {
    return 1; // Warm Nurturing Care
  }
  if (
    /\b(hype me up|pep talk|cheer me|am i even doing good|am i doing good|doing enough|stagnant|imposter|self-doubt|doubt myself|behind in life|failing|proud|win|made it|hyped|fired up|finally did)\b/.test(
      lower
    )
  ) {
    return 2; // Best Friend Hype
  }
  if (/\b(sort out|plan|schedule|priorit|organize|organise|clarity|head today)\b/.test(lower)) {
    return 0; // Sharp Chief-of-Staff
  }
  return currentMood;
}

export function hasTamilScript(text: string): boolean {
  return /[\u0B80-\u0BFF]/.test(text);
}

function usesTanglish(text: string): boolean {
  return /\b(saptingala|saptiya|sapten|epdi|eppadi|irukinga|irukka|irukken|sollunga|sollu|pannunga|pannalam|pannu|vendaam|vendam|venum|innaiku|nalaiku|seri|sari|aama|illa|poren|varen|theriyala|puriyala|kashtam|kastam|semma|da|di|machan|machi|anna|akka|amma|appa|romba|konjam|mudiyala|enna|seriya|nalla|paravala|paravailla|vaanga|vanga|ponga|vanakkam|anbe|thanni|kudichitu|paathukalam)\b/i.test(
    text
  );
}

function isPurposefulLanguageRequest(text: string): boolean {
  return (
    /\b(translate|translation|meaning|mean|how (do you|to) say|how is .* said|say .* in|speak .* to|talk to .* (in|who speaks)|communicate|interpreter|learn|teach me|phrase|phrases|words in)\b/i.test(
      text
    ) ||
    /(மொழிபெயர்|அர்த்தம்|எப்படி சொல்ல|எப்படி சொல்றது|கத்துக்க|epdi solradhu|epdi sollanum|meaning enna)/i.test(
      text
    )
  );
}

const TAMIL_LANGUAGE_LABELS: Record<string, string> = {
  Malayalam: 'மலையாளம்',
  Hindi: 'ஹிந்தி',
  Telugu: 'தெலுங்கு',
  Kannada: 'கன்னடம்',
  Arabic: 'அரபிக்',
};

function detectUnsupportedLanguage(text: string): string | null {
  if (isPurposefulLanguageRequest(text)) return null;
  if (/[\u0D00-\u0D7F]/.test(text)) return 'Malayalam';
  if (/[\u0900-\u097F]/.test(text)) return 'Hindi';
  if (/[\u0C00-\u0C7F]/.test(text)) return 'Telugu';
  if (/[\u0C80-\u0CFF]/.test(text)) return 'Kannada';
  if (/[\u0600-\u06FF]/.test(text)) return 'Arabic';
  if (/[\u0400-\u04FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF\u0980-\u09FF\u0A80-\u0AFF\u0A00-\u0A7F]/.test(text)) {
    return 'unknown';
  }
  if (
    !hasTamilScript(text) &&
    !usesTanglish(text) &&
    /\b(enthokke|sukhamano|manasilayo|cheyyunnu|evideya|njan\b|ningal|sughamano|malayalam)\b/i.test(text)
  ) {
    return 'Malayalam';
  }
  if (
    !hasTamilScript(text) &&
    !usesTanglish(text) &&
    /\b(kya haal|kaise ho|kahan ja|mujhe samajh|theek hai|kaisa hai)\b/i.test(text)
  ) {
    return 'Hindi';
  }
  return null;
}

/**
 * Generates an immediate, deeply human, persona-matched fallback reply grounded in
 * ANBU'DEN's four philosophical axioms (Presence, Receipts of Resilience,
 * Safety, and Empathy paired with Agency).
 */
export function buildAnbuPersonaReply(params: {
  userText: string;
  mood: SivamMoodMode;
  db: SivamDatabase;
  capturedTask: DetectedSilentTask | null;
  capturedPillar?: DetectedPillarFocus | null;
  capturedWin?: DetectedResilienceWin | null;
}): string {
  const { userText, mood, db, capturedTask, capturedPillar, capturedWin } = params;
  const lower = userText.toLowerCase();
  const convMode =
    db.settings.conversationMode ||
    (db.settings.speechLanguage === 'en-IN' || db.settings.speechLanguage === 'en-US' ? 'en' : 'ta');
  const isTamil = convMode === 'ta' || (convMode === 'auto' && hasTamilScript(userText));
  const isTanglish = convMode === 'tanglish' || (convMode === 'auto' && usesTanglish(userText));
  const name = db.profile.name && db.profile.name !== 'Friend' ? db.profile.name : '';

  const detectedForeignLang = detectUnsupportedLanguage(userText);
  if (detectedForeignLang) {
    if (detectedForeignLang === 'unknown') {
      if (isTamil) {
        return `எனக்கு அது சரியா புரியல${name ? ` ${name}` : ''} — தமிழ்ல இல்ல இங்கிலீஷ்ல சொல்ல முடியுமா?`;
      }
      if (isTanglish) {
        return `Enakku adhu sariyaa puriyala${name ? ` ${name}` : ''} — Tamil illa English-la solla mudiyumaa?`;
      }
      return `I didn't quite understand that${name ? `, ${name}` : ''} — can you tell me in Tamil or English?`;
    }
    const taLang = TAMIL_LANGUAGE_LABELS[detectedForeignLang] || detectedForeignLang;
    if (isTamil) {
      return `எனக்கு கொஞ்சம் புரியுது — அது ${taLang}-ஆ? கன்ஃபார்ம் பண்ணினா இல்ல தமிழ்/இங்கிலீஷ்ல சொன்னா, நான் தமிழ்ல இல்ல இங்கிலீஷ்ல பதில் சொல்றேன்!`;
    }
    if (isTanglish) {
      return `Konjam puriyudhu — adhu ${detectedForeignLang}-aa? Confirm pannunga illa Tamil/English-la sollunga, naan Tamil illa English-la reply panren!`;
    }
    return `I can understand that to an extent — is that ${detectedForeignLang}? Once you confirm or tell me in Tamil or English, I'll reply in Tamil or English!`;
  }

  const completedTasks = (db.rhythmTasks || []).filter((t) => t.completed);
  const openTasks = (db.rhythmTasks || []).filter(
    (t) => !t.completed && t.queueStatus !== 'pending_review'
  );
  const receipts = db.resilienceReceipts || [];
  const topReceipt = receipts[0];
  const topCompleted = completedTasks[0];
  const receiptsLine = topReceipt || topCompleted
    ? `Look at the actual receipts from your My Life & Story: ${
        topCompleted ? `you already knocked out "${topCompleted.title}"` : ''
      }${topCompleted && topReceipt ? ' and ' : ''}${
        topReceipt ? `logged "${topReceipt.title}"` : ''
      } — that's ${completedTasks.length} completed step${
        completedTasks.length === 1 ? '' : 's'
      } and ${receipts.length} saved win${receipts.length === 1 ? '' : 's'} right there.`
    : `You've been showing up even on messy days, keeping your goals moving, and checking in instead of coasting on autopilot — that's real momentum.`;
  const tanglishReceiptsLine = topReceipt || topCompleted
    ? `Unga My Life & Story-la neraiya real proof irukku: ${
        topCompleted ? `"${topCompleted.title}" mudichitinga` : ''
      }${topCompleted && topReceipt ? ', adhodu ' : ''}${
        topReceipt ? `"${topReceipt.title}" Win Wall-la save aagi irukku` : ''
      } — moththam ${completedTasks.length} tasks done, ${receipts.length} wins irukku!`
    : `Kashtamana days-layum neenga vidama try panringa — adhuve periya win dhaan!`;

  if (/10-?min side quest|side quest/.test(lower)) {
    const nextOpen = openTasks[0];
    const nextGoal = (db.pillars || [])
      .flatMap((p) => p.goals.filter((g) => !g.completed).map((g) => ({ pillar: p.name, title: g.title })))[0];
    const target = nextOpen
      ? `knock out the first messy 10 minutes of "${nextOpen.title}"`
      : nextGoal
      ? `do a quick 10-minute sprint toward "${nextGoal.title}" (${nextGoal.pillar})`
      : 'put on your favorite track, drink a full glass of water, and clear just ONE tiny thing sitting on your desk or phone';
    if (isTamil) {
      return `சைடு குவெஸ்ட் ரெடி! அடுத்த 10 நிமிஷம் டைமர் வச்சு ${nextOpen ? `"${nextOpen.title}" வேலையை` : 'ஒரு சின்ன வேலையை'} ஜாலியா ஆரம்பிச்சுடுங்க—முடிச்ச உடனே வந்து சொல்லுங்க, செலிப்ரேட் பண்ணலாம்!`;
    }
    if (isTanglish) {
      return `Side quest ready${name ? ` ${name}` : ''}! Oru 10-minute timer pottu, favorite song on pannitu, ${
        nextOpen ? `"${nextOpen.title}" task-a` : 'oru chinna task-a'
      } jolly-aa start pannunga — perfection vendaam, mudichadhum vandhu sollunga, celebrate pannalam!`;
    }
    return `Side quest unlocked${name ? `, ${name}` : ''}! Set a 10-minute timer, queue up one hype track, and ${target}. No perfection allowed—just beat the clock and come collect your high-five!`;
  }

  if (/hype me up|pep talk|cheer me/.test(lower)) {
    if (isTamil) {
      return `ஏய்${name ? ` ${name}` : ''}, சும்மா சொல்றேன்—நீங்க ஏற்கனவே நிறைய கஷ்டமான நாட்களைத் தாண்டி வந்திருக்கீங்க! இன்னைக்கும் நீங்க நினைச்சதை விட அசத்தலா பண்ணப் போறீங்க—தலையை நிமிர்த்தி ஆரம்பிங்க!`;
    }
    if (isTanglish) {
      return `Hey${name ? ` ${name}` : ''}, unmaiya solren — neenga erkanave neraiya tough days-a thaandi vandhurukinga! ${tanglishReceiptsLine} Innaikum neenga ninaikuradha vida semma-yaa panna poringa, dhairyama start pannunga!`;
    }
    return `Okay${name ? ` ${name}` : ''}, main-character check-in: you are way stronger, sharper, and more capable than your brain is giving you credit for right now! ${receiptsLine} Grab a sip of water, shake off the hesitation, and go crush the next move—I’ve got your back!`;
  }

  if (mood === 2 || /am i (even )?doing good|stagnant|doing enough/.test(lower)) {
    const base = isTamil
      ? `நிச்சயமா${name ? ` ${name}` : ''} — நீங்க நினைக்கிறதை விட ரொம்ப நல்லாவே பண்ணிட்டு இருக்கீங்க! ${receiptsLine} சின்ன சின்ன வெற்றிகளும் பெரிய முன்னேற்றம்தான்.`
      : isTanglish
      ? `Kandippa${name ? ` ${name}` : ''} — neenga ninaikuradha vida romba nallave panringa! ${tanglishReceiptsLine} Chinna chinna wins-um periya progress dhaan, doubt-e vendaam!`
      : `Short answer${name ? `, ${name}` : ''}? Yes—you're doing way better than you think! ${receiptsLine} Steady everyday progress counts big time, even when it feels quiet.`;
    return capturedTask
      ? `${base} Also tucked "${capturedTask.title}" into your My Life inbox so you don't have to keep it in your head.`
      : base;
  }

  const tonePreset = detectToneBalancePreset(db.settings.personaCalibration);

  if (tonePreset === 'therapist' && mood !== 3) {
    const base = isTamil
      ? `சொல்லுங்க${name ? ` ${name}` : ''}, என்ன நடக்குதுன்னு பொறுமையா சொல்லுங்க — நான் முழுசா கேக்குறேன். அவசரம் இல்லாம கொஞ்சம் ஆசுவாசப்படுத்திட்டு சேர்ந்து பார்க்கலாம்.`
      : isTanglish
      ? `Sollunga${name ? ` ${name}` : ''}, enna nadakkudhu nu slow-aa sollu — naan muzhusa kekkuren. Force pannama konjam settle aayitu adutha step paapom.`
      : `I’m here and listening${name ? `, ${name}` : ''} — tell me what’s actually sitting on your mind right now. No rushing to slap a silver lining on it; let’s sort through it steadily.`;
    return capturedTask
      ? `${base} Also saved "${capturedTask.title}" quietly in your My Life list so it doesn't crowd your head.`
      : base;
  }

  if (mood === 1 || (mood === 0 && tonePreset === 'nurturing')) {
    const base = isTamil
      ? `பரவாயில்லை${name ? ` ${name}` : ''}, கொஞ்சம் பிரேக் எடுங்க. முதல்ல ஒரு டம்ளர் தண்ணீர் குடிச்சிட்டு ரிலாக்ஸ் பண்ணுங்க—அவசரமில்லாத வேலைகளை நாளைக்குப் பார்த்துக்கலாம்.`
      : isTanglish
      ? `Paravailla${name ? ` ${name}` : ''}, konjam break edunga. Modhalla saptingala? Oru glass thanni kudichitu relax pannunga — avasaram illadha work-a nalaiku paathukalam.`
      : `Hey${name ? ` ${name}` : ''}, take a quick breather—you don't have to sprint through today on empty. Grab some water, drop the non-urgent stuff for tomorrow, and let's keep the rest super light.`;
    return capturedTask
      ? `${base} I also queued "${capturedTask.title}" in your My Life inbox so you can rest without forgetting it.`
      : base;
  }

  if (/sing.*song|tamil song|பாட்டு.*பாடு|பாடு|paatu.*paadu/i.test(lower)) {
    if (isTamil) {
      return `ஆஹா ரெடி! ♪ முன்பே வா என் அன்பே வா, பூவே வா உயிரே வா... நான் நானா கேட்டேன் என்னை நானே, நான் நீயா நெஞ்சம் சொன்னதே... ♪ அடுத்த எந்த பாட்டு வேணும் சொல்லு, பாடி அசத்தலாம்!`;
    }
    if (isTanglish) {
      return `Ready machi! ♪ Munbe vaa en anbe vaa, poovae vaa uyirae vaa... Naan naana ketten ennai naane, naan neeya nenjam sonnadhe... ♪ Vera endha song venum sollu, full feel-oda paadalam!`;
    }
    return `Say less, clearing my throat! ♪ Munbe vaa en anbe vaa, poovae vaa uyirae vaa... Naan naana ketten ennai naane, naan neeya nenjam sonnadhe... ♪ Drop any Tamil classic, melody, or kuthu banger you want next!`;
  }

  if (/honest feedback|critique|roast my|straight talk|real opinion/i.test(lower)) {
    return isTamil
      ? `சரி, சும்மா ஐஸ் வைக்காம நேர்மையா சொல்றேன். உன் ஐடியா, மெசேஜ், இல்ல பிளான் என்னன்னு சொல்லு — எது சூப்பர், எதை மாத்தணும்னு நேரா சொல்லிடுறேன்.`
      : isTanglish
      ? `Done, zero sugarcoating mode on. Un idea, message, illa plan-a sollu — edhu strong, edha fix pannanum-nu straight-aa solren.`
      : `Zero sugarcoating, deal. Lay out the idea, draft, or decision — I'll tell you what actually works, what's weak, and how to make it sharper.`;
  }

  if (/write or talk for me|draft.*message|talk for me|reply for me/i.test(lower)) {
    return isTamil
      ? `சொல்லு, யாருக்கு என்ன அனுப்பணும் இல்ல என்ன பேசணும்? கொஞ்சம் சூழல் சொல்லு — உன் ஸ்டைல்ல செம்மையா ரெடி பண்ணித் தர்றேன்.`
      : isTanglish
      ? `Sollu, yaaruku enna message anuppanum illa enna pesanum? Context mattum kudu — un style-la crisp-aa draft panni tharen.`
      : `I've got you — who are we messaging or talking to, and what's the situation? Give me the rough context and the vibe you want (chill, firm, witty, or polite), and I'll write it for you.`;
  }

  if (mood === 3 || (mood === 0 && tonePreset === 'witty')) {
    const base = isTamil
      ? `சரி, சுத்தி வளைக்காம நேரா சொல்லு${name ? ` ${name}` : ''} — உண்மையா என்ன ஓடுது மனசுல? ஜாலியா பேசணுமா இல்ல நேர்மையான ஒப்பீனியன் வேணுமா?`
      : isTanglish
      ? `Seri${name ? ` ${name}` : ''}, suthi valaikkama straight-aa sollu — unmaiya enna scene? Honest opinion venuma illa summa fun banter-aa?`
      : `Alright${name ? `, ${name}` : ''}, skip the polite warm-up and give me the real version — what's actually going on? Want my honest critique or are we just messing around?`;
    return capturedTask
      ? `${base} Also tucked "${capturedTask.title}" into your My Life list so you don't have to hold it in your head.`
      : base;
  }

  if (tonePreset === 'hype' && mood === 0) {
    const base = isTamil
      ? `கமான்${name ? ` ${name}` : ''}! என்ன சீன் இன்னைக்கு — ஒரு செம வின் எடுக்கலாமா இல்ல ஏதாவது பெரிய பிளான் போடலாமா?`
      : isTanglish
      ? `Vanga${name ? ` ${name}` : ''}, full energy-la irukkom! Innaiku enna goal-a knock out pannalam — sollu, semmaiya start pannuvom!`
      : `Let’s go${name ? `, ${name}` : ''}! What are we knocking out today — a quick win, a big idea, or hyping up your momentum?`;
    return capturedTask
      ? `${base} Already added "${capturedTask.title}" to My Life — let’s crush it!`
      : base;
  }

  if (capturedPillar) {
    const pillarLabel =
      (db.pillars || []).find((p) => p.id === capturedPillar.pillar)?.name || capturedPillar.pillar;
    return isTanglish
      ? `Super! "${capturedPillar.focus}"-a unga ${pillarLabel} pillar-la save panniten. Idha epdi approach pannalam-nu pesalama?`
      : `Love that—I saved "${capturedPillar.focus}" under your ${pillarLabel} goals. Want to map out a real game plan for it or just keep it parked for now?`;
  }

  if (capturedWin) {
    return isTanglish
      ? `Semma win!! Idha unga Story Win Wall-la save panniten — next time doubt vandha idha kaatti hype pannuven!`
      : `YES!! That’s huge—I just saved that win to your Story Win Wall so we have real proof next time doubt tries to sneak in!`;
  }

  if (capturedTask) {
    if (isTamil) {
      return `டேன்! "${capturedTask.title}" என்பதை உங்கள் My Life-ல சேர்த்துட்டேன். வேற என்ன விஷயம்?`;
    }
    if (isTanglish) {
      return `Done! "${capturedTask.title}"-a My Life-la save panniten. Vera enna vishayam?`;
    }
    return `Got it—I tucked "${capturedTask.title}" into your My Life list so it's out of your head. What else is going on?`;
  }

  if (isTamil) {
    return `சொல்லு${name ? ` ${name}` : ''}! என்ன சீன் — சும்மா அரட்டை அடிக்கலாமா, பாட்டு பாடலாமா, கேம் போடலாமா, இல்ல ஏதாவது உதவி வேணுமா?`;
  }
  if (isTanglish) {
    return `Sollu${name ? ` ${name}` : ''}! Enna scene — summa pesalama, oru Tamil song paadalama, game podalama, illa edhavadhu help venuma?`;
  }
  return `I'm all ears${name ? `, ${name}` : ''}! What's the vibe — wanna brainstorm, get an honest take, have me write something for you, sing a song, or play a game?`;
}

export const INITIAL_RHYTHM_TASKS: RhythmTask[] = [
  {
    id: 'rhythm-seed-1',
    title: 'Drink a full glass of warm water & unclench shoulders',
    flow: 'morning',
    pillar: 'health',
    completed: true,
    source: 'manual',
    queueStatus: 'approved',
    reminderTone: 'mom_care',
    scheduledDay: 'today',
    snoozeCount: 0,
    createdAt: new Date(Date.now() - 1000 * 60 * 180).toISOString(),
  },
  {
    id: 'rhythm-seed-2',
    title: 'Pick one meaningful milestone step (no multitasking)',
    flow: 'afternoon',
    pillar: 'career',
    completed: false,
    source: 'manual',
    queueStatus: 'approved',
    reminderTone: 'best_friend',
    scheduledDay: 'today',
    snoozeCount: 0,
    createdAt: new Date(Date.now() - 1000 * 60 * 90).toISOString(),
  },
  {
    id: 'rhythm-seed-3',
    title: '5-minute evening wind-down & one receipt of resilience',
    flow: 'evening',
    pillar: 'mind',
    completed: false,
    source: 'manual',
    queueStatus: 'approved',
    reminderTone: 'mom_care',
    scheduledDay: 'today',
    snoozeCount: 0,
    createdAt: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
  },
];

export interface LifeSnapshotSummary {
  generatedAt: string;
  userName: string;
  todayQuestStats: {
    openCount: number;
    completedCount: number;
    openQuests: Array<{ id: string; title: string; pillar: string; timeWindow: RhythmFlow }>;
    completedQuests: Array<{ id: string; title: string; pillar: string }>;
  };
  pillars: Array<{
    id: string;
    name: string;
    pulse: PillarPulse;
    activeGoals: Array<{ id: string; title: string }>;
    completedGoalsCount: number;
    openQuestsCount: number;
    completedQuestsCount: number;
  }>;
  winWall: Array<{ id: string; title: string; context: string; pillar: string; date: string }>;
  memories: Array<{ id: string; category: string; text: string; pinned?: boolean }>;
  recentMood: string | null;
  streakDays: number;
  dailyTracker: DailyTrackerEntry;
  streaks: DailyTrackerStreaks;
}

export function createEmptyDailyTracker(loggedDate = getTodayIsoDate(0)): DailyTrackerEntry {
  return {
    loggedDate,
    sleepTime: '',
    wakeTime: '',
    waterLiters: 0,
    meals: [],
    exercise: '',
    updatedAt: '',
  };
}

export function shiftIsoDateByDays(isoDate: string, deltaDays: number): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return getTodayIsoDate(deltaDays);
  }
  const utcMs = Date.UTC(parts[0], parts[1] - 1, parts[2]) + deltaDays * 86_400_000;
  return new Date(utcMs).toISOString().slice(0, 10);
}

export function computeDailyStreaks(params: {
  dailyTrackers?: Record<string, DailyTrackerEntry>;
  microLogs?: MicroLogEntry[];
  rhythmTasks?: RhythmTask[];
  dailyAnchors?: DailyAnchor[];
  resilienceReceipts?: ResilienceReceipt[];
  todayIso?: string;
}): DailyTrackerStreaks {
  const todayIso = params.todayIso || getTodayIsoDate(0);
  const trackers = params.dailyTrackers || {};
  const microLogs = params.microLogs || [];
  const tasks = params.rhythmTasks || [];
  const anchors = params.dailyAnchors || [];
  const receipts = params.resilienceReceipts || [];

  const waterByDate = new Map<string, number>();
  const sleepLoggedDates = new Set<string>();
  const questCompletedDates = new Set<string>();

  for (const [dateKey, entry] of Object.entries(trackers)) {
    const key = entry.loggedDate || dateKey;
    if (typeof entry.waterLiters === 'number' && entry.waterLiters > 0) {
      waterByDate.set(key, Math.max(waterByDate.get(key) || 0, entry.waterLiters));
    }
    if ((entry.sleepTime && entry.sleepTime.trim()) || (entry.wakeTime && entry.wakeTime.trim())) {
      sleepLoggedDates.add(key);
    }
  }

  for (const log of microLogs) {
    const dateKey = log.loggedDate || toIstIsoDate(log.createdAt);
    if (log.kind === 'water') {
      waterByDate.set(dateKey, (waterByDate.get(dateKey) || 0) + Number(log.quantity || 0));
    } else if (log.kind === 'sleep' && Number(log.quantity || 0) > 0) {
      sleepLoggedDates.add(dateKey);
    }
  }

  for (const a of anchors) {
    for (const d of a.completedDates || []) {
      questCompletedDates.add(d);
    }
  }
  for (const r of receipts) {
    const d = r.date ? r.date.slice(0, 10) : '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      questCompletedDates.add(d);
    }
  }
  if (tasks.some((t) => t.completed && (t.scheduledDay || 'today') === 'today')) {
    questCompletedDates.add(todayIso);
  }

  const countConsecutive = (hasDay: (dateIso: string) => boolean): number => {
    let streak = 0;
    const todayHit = hasDay(todayIso);
    const startOffset = todayHit ? 0 : -1;
    for (let i = startOffset; i > startOffset - 60; i--) {
      const d = shiftIsoDateByDays(todayIso, i);
      if (hasDay(d)) {
        streak++;
      } else {
        break;
      }
    }
    return streak;
  };

  return {
    hydration: countConsecutive((d) => (waterByDate.get(d) || 0) >= 1.5),
    sleep: countConsecutive((d) => sleepLoggedDates.has(d)),
    quests: countConsecutive((d) => questCompletedDates.has(d)),
  };
}

/**
 * Computes a structured, real-time snapshot of the user's My Life & Story state
 * used by Anbu's `get_life_snapshot()` tool and Proactive Pattern Intelligence.
 */
export function buildLifeSnapshot(db: SivamDatabase): LifeSnapshotSummary {
  const pillars = (db.pillars && db.pillars.length > 0 ? db.pillars : DEFAULT_CORE_PILLARS).filter(
    (p) => !p.archived
  );
  const allTasks = db.rhythmTasks || [];
  const todayIso = getTodayIsoDate(0);
  const todayTasks = allTasks.filter((t) => (t.scheduledDay || 'today') === 'today');
  const openToday = todayTasks.filter((t) => !t.completed);
  const completedToday = todayTasks.filter((t) => t.completed);
  const anchors = db.dailyAnchors || [];
  const receipts = db.resilienceReceipts || [];
  const journals = db.journalEntries || [];

  // Calculate consecutive active days across receipts + daily anchors + daily trackers
  const activeDateSet = new Set<string>();
  receipts.forEach((r) => {
    if (r.date) activeDateSet.add(r.date);
  });
  anchors.forEach((a) => {
    a.completedDates.forEach((d) => activeDateSet.add(d));
  });
  Object.keys(db.dailyTrackers || {}).forEach((d) => activeDateSet.add(d));
  if (completedToday.length > 0) {
    activeDateSet.add(todayIso);
  }
  let streakDays = 0;
  for (let offset = 0; offset < 14; offset++) {
    if (activeDateSet.has(getTodayIsoDate(-offset))) {
      streakDays++;
    } else if (offset > 0) {
      break;
    }
  }

  const todayTracker =
    db.dailyTrackers?.[todayIso] || createEmptyDailyTracker(todayIso);
  const streaks = computeDailyStreaks({
    dailyTrackers: db.dailyTrackers,
    microLogs: db.microLogs,
    rhythmTasks: allTasks,
    dailyAnchors: anchors,
    resilienceReceipts: receipts,
    todayIso,
  });

  const pillarSummaries = pillars.map((p) => {
    const pTasks = todayTasks.filter((t) => normalizePillarId(t.pillar) === p.id);
    return {
      id: p.id,
      name: p.name,
      pulse: computePillarPulse(p, allTasks, anchors, receipts, journals),
      activeGoals: p.goals
        .filter((g) => !g.completed)
        .map((g) => ({ id: g.id, title: g.title })),
      completedGoalsCount: p.goals.filter((g) => g.completed).length,
      openQuestsCount: pTasks.filter((t) => !t.completed).length,
      completedQuestsCount: pTasks.filter((t) => t.completed).length,
    };
  });

  const latestMood = db.moodCheckIns[0]
    ? `${db.moodCheckIns[0].emotion} (${db.moodCheckIns[0].intensity}/10)`
    : journals[0]?.moodStamp || null;

  return {
    generatedAt: new Date().toISOString(),
    userName: db.profile.name || 'Friend',
    todayQuestStats: {
      openCount: openToday.length,
      completedCount: completedToday.length,
      openQuests: openToday.slice(0, 12).map((t) => ({
        id: t.id,
        title: t.title,
        pillar: t.pillar,
        timeWindow: t.flow,
      })),
      completedQuests: completedToday.slice(0, 10).map((t) => ({
        id: t.id,
        title: t.title,
        pillar: t.pillar,
      })),
    },
    pillars: pillarSummaries,
    winWall: receipts.slice(0, 10).map((r) => ({
      id: r.id,
      title: r.title,
      context: r.context,
      pillar: r.pillar,
      date: r.date,
    })),
    memories: (db.settings.memoryEnabled ? db.memories || [] : []).slice(0, 14).map((m) => ({
      id: m.id,
      category: m.category,
      text: m.text,
      pinned: m.pinned,
    })),
    recentMood: latestMood,
    streakDays,
    dailyTracker: todayTracker,
    streaks,
  };
}

/**
 * Proactive Pattern & Overload Intelligence:
 * Inspects the live snapshot and surfaces ONE friend-like, helpful proactive nudge.
 */
export function analyzeProactiveNudge(
  db: SivamDatabase
): import('../types').ProactiveNudge | null {
  const snap = buildLifeSnapshot(db);
  const name = snap.userName && snap.userName !== 'Friend' ? snap.userName : 'friend';
  const hour = getIstHour();

  // 1. Heavy task list / Overload detection
  if (snap.todayQuestStats.openCount >= 5) {
    const deferCandidates = snap.todayQuestStats.openQuests.slice(3).map((q) => q.id);
    return {
      id: `nudge-overload-${snap.todayQuestStats.openCount}-${getTodayIsoDate(0)}`,
      kind: 'overload',
      eyebrow: 'Overload check',
      message: `Hey ${name}, you've got ${snap.todayQuestStats.openCount} quests stacked for today — want me to shift ${deferCandidates.length} lighter ones to tomorrow so today feels doable?`,
      actionLabel: `Shift ${deferCandidates.length} to tomorrow`,
      secondaryLabel: 'Pick top 10-min sprint',
      actionType: 'lighten_list',
      deferTaskIds: deferCandidates,
    };
  }

  // 2. Career overload with neglected Health / Mind
  const career = snap.pillars.find((p) => p.id === 'career');
  const health = snap.pillars.find((p) => p.id === 'health');
  const mind = snap.pillars.find((p) => p.id === 'mind');
  const careerLoad = (career?.openQuestsCount || 0) + (career?.completedQuestsCount || 0);
  const neglectedPillar =
    health && health.pulse === 'Needs Care' && health.completedQuestsCount === 0
      ? health
      : mind && mind.pulse === 'Needs Care' && mind.completedQuestsCount === 0
      ? mind
      : null;

  if (careerLoad >= 3 && neglectedPillar) {
    return {
      id: `nudge-balance-${neglectedPillar.id}-${getTodayIsoDate(0)}`,
      kind: 'imbalance',
      eyebrow: `Friend check-in`,
      message: `You've been going all-in on Career lately while ${neglectedPillar.name} took a back seat. Wanna take a quick breather, play a round of something fun, or chill with a song?`,
      actionLabel: `Play a quick game`,
      actionType: 'send_prompt',
      pillarId: neglectedPillar.id,
      promptText: 'Game time',
    };
  }

  // 3. Evening highlight wrap-up if user completed quests today and hasn't woven today's story
  const todayIso = getTodayIsoDate(0);
  const hasStoryToday = (db.journalEntries || []).some(
    (j) => j.entryType === 'auto_story' && toIstIsoDate(j.createdAt) === todayIso
  );
  if (hour >= 19 && snap.todayQuestStats.completedCount >= 1 && !hasStoryToday) {
    return {
      id: `nudge-evening-${todayIso}`,
      kind: 'evening_wrap',
      eyebrow: 'Evening highlight',
      message: `Solid day — you knocked out ${snap.todayQuestStats.completedCount} thing${
        snap.todayQuestStats.completedCount === 1 ? '' : 's'
      } you planned. Wanna save today's highlight in Story?`,
      actionLabel: 'Save in Story',
      actionType: 'open_story',
    };
  }

  // 4. Multi-day momentum streak celebration (fun & zero pressure)
  if (snap.streakDays >= 2) {
    return {
      id: `nudge-streak-${snap.streakDays}-${todayIso}`,
      kind: 'streak',
      eyebrow: `${snap.streakDays}-day momentum`,
      message: `Low-key flex, ${name}: you've been showing up ${snap.streakDays} days straight! Want a victory song or a quick game to celebrate?`,
      actionLabel: 'Sing a victory song',
      actionType: 'send_prompt',
      promptText: 'Sing a Tamil celebration song for me',
    };
  }

  return null;
}

/**
 * Picks a single concrete, fun micro-task for a 10-minute Focus Sprint
 * grounded in the user's real open quests or active pillar goals.
 */
export function pickMicroSprintTask(db: SivamDatabase): { title: string; pillar: string } {
  const openToday = (db.rhythmTasks || []).filter(
    (t) => !t.completed && (t.scheduledDay || 'today') === 'today'
  );
  if (openToday.length > 0) {
    return { title: openToday[0].title, pillar: normalizePillarId(openToday[0].pillar) };
  }
  const pillars = (db.pillars || DEFAULT_CORE_PILLARS).filter((p) => !p.archived);
  for (const p of pillars) {
    const openGoal = p.goals.find((g) => !g.completed);
    if (openGoal) {
      return { title: `10-min starter push: ${openGoal.title}`, pillar: p.id };
    }
  }
  return {
    title: 'Clear one tiny nagging task & drink a full glass of water',
    pillar: 'mind',
  };
}

export interface DetectedMicroLog {
  kind: MicroLogKind;
  summary: string;
  amountInr: number | null;
  quantity: number | null;
  unit: string | null;
  loggedDate: string;
}

/**
 * Effortless 1-sentence Habit & Money Micro-Log parser supporting English, Tanglish, and Tamil.
 */
export function detectMicroLogFromText(rawText: string): DetectedMicroLog | null {
  const clean = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (clean.length < 4 || clean.length > 260) return null;
  // Do not accidentally misclassify direct questions
  if (/^\s*(how much|what is|can you|why|where|should i|epdi)\b/i.test(clean) && clean.endsWith('?')) {
    return null;
  }

  const todayDate = getTodayIsoDate(0);
  const lower = clean.toLowerCase();

  // 1. Water / Hydration
  const waterLiters = clean.match(
    /(?:drank|drink|water|thanni|thanneer|hydrated|தண்ணீர்|குடிச்சேன்)[^.\n]{0,30}?(\d+(?:\.\d+)?)\s*(l|liters?|litres?|ml|glasses?|cups?|லிட்டர்)\b/i
  ) || clean.match(
    /(\d+(?:\.\d+)?)\s*(l|liters?|litres?|ml|glasses?|cups?|லிட்டர்)\s*(?:of\s*)?(?:water|thanni|thanneer|தண்ணீர்)/i
  );
  if (waterLiters) {
    const rawNum = Number(waterLiters[1]);
    const rawUnit = waterLiters[2].toLowerCase();
    if (Number.isFinite(rawNum) && rawNum > 0 && rawNum <= 5000) {
      let liters = rawNum;
      if (rawUnit === 'ml') {
        liters = Number((rawNum / 1000).toFixed(2));
      } else if (rawUnit.startsWith('glass') || rawUnit.startsWith('cup')) {
        liters = Number((rawNum * 0.25).toFixed(2));
      }
      liters = Math.min(20, Math.max(0.05, liters));
      return {
        kind: 'water',
        summary: `Drank ${liters}L water`,
        amountInr: null,
        quantity: liters,
        unit: 'L',
        loggedDate: todayDate,
      };
    }
  }

  // 2. Sleep
  const sleepMatch =
    clean.match(
      /(?:slept|sleep|sleeping|thookam|thoonginen|தூக்கம்|தூங்கினேன்)[^.\n]{0,28}?(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|மணி)/i
    ) ||
    clean.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|மணி)\s*(?:of\s*)?(?:sleep|thookam|தூக்கம்)/i);
  if (sleepMatch) {
    const hrs = Number(sleepMatch[1]);
    if (Number.isFinite(hrs) && hrs > 0 && hrs <= 24) {
      const rounded = Number(hrs.toFixed(1));
      return {
        kind: 'sleep',
        summary: `Slept ${rounded} hrs`,
        amountInr: null,
        quantity: rounded,
        unit: 'hrs',
        loggedDate: todayDate,
      };
    }
  }

  // 3. Workout / Steps / Movement
  const workoutMatch =
    clean.match(
      /(?:gym|workout|worked out|exercise|walk(?:ed)?|run|ran|jog(?:ged)?|yoga|cycling|cardio|stretch(?:ed)?|உடற்பயிற்சி|நடந்தேன்|ஜிம்)[^.\n]{0,30}?(\d+(?:\.\d+)?)\s*(mins?|minutes?|hours?|hrs?|h|km|steps?|நிமிஷம்|மணி)/i
    ) ||
    clean.match(
      /(\d+(?:\.\d+)?)\s*(mins?|minutes?|hours?|hrs?|km|steps?|நிமிஷம்)\s*(?:of\s*)?(?:gym|workout|walk|run|jog|yoga|cycling|cardio|exercise|ஜிம்)/i
    );
  if (workoutMatch) {
    const rawNum = Number(workoutMatch[1]);
    const rawUnit = workoutMatch[2].toLowerCase();
    if (Number.isFinite(rawNum) && rawNum > 0 && rawNum <= 50000) {
      let qty = rawNum;
      let unit = 'mins';
      if (rawUnit === 'km') {
        unit = 'km';
      } else if (rawUnit.startsWith('step')) {
        unit = 'steps';
      } else if (rawUnit.startsWith('h') || rawUnit === 'மணி') {
        qty = Math.round(rawNum * 60);
        unit = 'mins';
      } else {
        qty = Math.round(rawNum);
      }
      return {
        kind: 'workout',
        summary: clean.slice(0, 100),
        amountInr: null,
        quantity: qty,
        unit,
        loggedDate: todayDate,
      };
    }
  }

  // 4. Expense / Money Spending
  const hasExpenseCue =
    /(?:spent|paid|expense|bought|cost|bill|uber|ola|swiggy|zomato|lunch|dinner|breakfast|coffee|tea|tea-?kadai|grocery|groceries|petrol|auto|metro|rs\.?|inr|rupees?|₹|செலவு|கொடுத்தேன்|வாங்கினேன்|சாப்பாடு)/i.test(
      lower
    );
  const currencyNumMatch =
    clean.match(/(?:₹|rs\.?|inr)\s*(\d[\d,]*(?:\.\d+)?)/i) ||
    clean.match(/(\d[\d,]*(?:\.\d+)?)\s*(?:₹|rs\.?|inr|rupees?|ரூபாய்)/i) ||
    (hasExpenseCue &&
      clean.match(
        /(?:spent|paid|cost|bought|expense|செலவு)[^.\n]{0,20}?(\d[\d,]*(?:\.\d+)?)/i
      ));
  if (hasExpenseCue && currencyNumMatch) {
    const parsedAmt = Number(String(currencyNumMatch[1]).replace(/,/g, ''));
    if (Number.isFinite(parsedAmt) && parsedAmt > 0 && parsedAmt <= 10_000_000) {
      return {
        kind: 'expense',
        summary: clean.slice(0, 110),
        amountInr: Math.round(parsedAmt),
        quantity: 1,
        unit: 'INR',
        loggedDate: todayDate,
      };
    }
  }

  // 5. Nutrition / Meal micro-log
  if (
    /(?:^|\b)(?:i\s+)?(?:had|ate|cooked|made|drank|skipped)\s+(?:a\s+)?(?:healthy|light|home[- ]?cooked|protein|oats|salad|fruits|breakfast|lunch|dinner|no\s+sugar|sugar[- ]?free)/i.test(
      lower
    ) ||
    /\b(?:no\s+sugar\s+today|no\s+junk\s+today|healthy\s+meal|clean\s+eating)\b/i.test(lower)
  ) {
    return {
      kind: 'nutrition',
      summary: clean.slice(0, 110),
      amountInr: null,
      quantity: 1,
      unit: 'meal',
      loggedDate: todayDate,
    };
  }

  return null;
}

export interface MicroLogSummary {
  todaySpentInr: number;
  weekSpentInr: number;
  todayWaterL: number;
  weekWaterL: number;
  todaySleepHrs: number;
  avgSleep7d: number;
  todayWorkoutMins: number;
  weekWorkoutMins: number;
  todayCount: number;
  weekCount: number;
}

export function summarizeMicroLogs(logs: MicroLogEntry[] = []): MicroLogSummary {
  const todayIso = getTodayIsoDate(0);
  const weekIsoSet = new Set(getCurrentWeekDates().map((d) => d.iso));

  let todaySpentInr = 0;
  let weekSpentInr = 0;
  let todayWaterL = 0;
  let weekWaterL = 0;
  let todaySleepHrs = 0;
  let weekSleepSum = 0;
  let weekSleepCount = 0;
  let todayWorkoutMins = 0;
  let weekWorkoutMins = 0;
  let todayCount = 0;
  let weekCount = 0;

  for (const log of logs) {
    const date = log.loggedDate || toIstIsoDate(log.createdAt);
    const inToday = date === todayIso;
    const inWeek = inToday || weekIsoSet.has(date);
    if (inToday) todayCount += 1;
    if (inWeek) weekCount += 1;

    if (log.kind === 'expense') {
      const amt = Number(log.amountInr || 0);
      if (inToday) todaySpentInr += amt;
      if (inWeek) weekSpentInr += amt;
    } else if (log.kind === 'water') {
      const qty = Number(log.quantity || 0);
      if (inToday) todayWaterL += qty;
      if (inWeek) weekWaterL += qty;
    } else if (log.kind === 'sleep') {
      const hrs = Number(log.quantity || 0);
      if (inToday) todaySleepHrs += hrs;
      if (inWeek && hrs > 0) {
        weekSleepSum += hrs;
        weekSleepCount += 1;
      }
    } else if (log.kind === 'workout') {
      const qty = log.unit === 'km' ? Math.round(Number(log.quantity || 0) * 10) : Number(log.quantity || 0);
      if (inToday) todayWorkoutMins += qty;
      if (inWeek) weekWorkoutMins += qty;
    }
  }

  return {
    todaySpentInr: Math.round(todaySpentInr),
    weekSpentInr: Math.round(weekSpentInr),
    todayWaterL: Number(todayWaterL.toFixed(2)),
    weekWaterL: Number(weekWaterL.toFixed(2)),
    todaySleepHrs: Number(todaySleepHrs.toFixed(1)),
    avgSleep7d: weekSleepCount > 0 ? Number((weekSleepSum / weekSleepCount).toFixed(1)) : 0,
    todayWorkoutMins: Math.round(todayWorkoutMins),
    weekWorkoutMins: Math.round(weekWorkoutMins),
    todayCount,
    weekCount,
  };
}

export function classifySongVibeBucket(
  query: string,
  feelingPreset: UserFeelingPreset = 'auto',
  moodMode: SivamMoodMode = 0
): { bucket: SongMoodAffinity['moodBucket']; feelingContext: string } {
  const lower = String(query || '').toLowerCase();
  if (
    feelingPreset === 'heavy' ||
    feelingPreset === 'tired' ||
    feelingPreset === 'overthinking' ||
    moodMode === 1 ||
    /\b(comfort|calm|melody|melodies|soothing|chill|late[- ]?night|ilaiyaraaja|ilayaraja|rain|lofi|sleep|sad|broken|peace|relax|healing)\b/.test(
      lower
    )
  ) {
    return {
      bucket: 'comfort',
      feelingContext: feelingPreset !== 'auto' ? feelingPreset : 'calm / unwinding',
    };
  }
  if (
    feelingPreset === 'fired_up' ||
    feelingPreset === 'hopeful' ||
    moodMode === 2 ||
    /\b(gym|workout|upbeat|kuthu|party|dance|hype|energy|energetic|mass|anirudh|celebrat|motivation|running|cardio)\b/.test(
      lower
    )
  ) {
    return {
      bucket: 'uplift',
      feelingContext: feelingPreset !== 'auto' ? feelingPreset : 'upbeat / energized',
    };
  }
  return {
    bucket: 'focus',
    feelingContext: feelingPreset !== 'auto' ? feelingPreset : 'everyday listening',
  };
}

// ---------------------------------------------------------------------------
// Living User Brain: Compact <5 KB Persona, Deduplicated Memories & Fast Learn
// ---------------------------------------------------------------------------

export const MAX_ACTIVE_MEMORIES = 30;
export const MAX_PERSONA_BYTES = 5120;

const LIVING_MEMORY_CATEGORIES: Set<MemoryCategory> = new Set([
  'preference',
  'goal',
  'health',
  'taste',
  'context',
  'boundary',
  'coping',
]);

export function normalizeMemoryCategory(raw?: string | null): MemoryCategory {
  const clean = String(raw || 'preference').toLowerCase().trim() as MemoryCategory;
  return LIVING_MEMORY_CATEGORIES.has(clean) ? clean : 'preference';
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'has', 'had',
  'was', 'were', 'are', 'but', 'not', 'you', 'your', 'about', 'just', 'very',
  'really', 'also', 'into', 'they', 'them', 'their', 'been', 'will', 'would',
  'like', 'love', 'loves', 'user', 'prefers', 'want', 'wants', 'today',
]);

function tokenizeForMatch(text: string): Set<string> {
  const tokens = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(tokens);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersect = 0;
  for (const tok of a) {
    if (b.has(tok)) intersect += 1;
  }
  const union = a.size + b.size - intersect;
  return union > 0 ? intersect / union : 0;
}

const CATEGORY_SIGNAL_KEYWORDS: Record<MemoryCategory, RegExp> = {
  health: /\b(sleep|slept|wake|water|drink|hydrat|diet|eat|food|meal|gym|workout|run|walk|tired|energy|nap|stress|headache|coffee|tea)\b/i,
  goal: /\b(goal|plan|launch|career|job|promote|exam|study|learn|build|save|money|target|dream|project|business|ship)\b/i,
  taste: /\b(song|music|movie|film|series|show|food|restaurant|biryani|coffee|tea|book|game|hobby|favorite|favourite|genre|artist|director|ilaiyaraaja|rahman|anirudh)\b/i,
  preference: /\b(prefer|call me|don't like|hate|love|mode|english|tamil|tanglish|tone|style|quiet|voice)\b/i,
  boundary: /\b(never|don't|stop|avoid|uncomfortable|trigger|boundary|privacy|secret|topic)\b/i,
  coping: /\b(calm|breath|anxiety|overthink|sad|heavy|comfort|relax|stressed|vent|grounding|walk)\b/i,
  context: /\b(family|daughter|son|wife|husband|mom|dad|sister|brother|friend|boss|colleague|trip|wedding|birthday|deadline|week|month|moving)\b/i,
};

export function selectRelevantMemories(
  memories: MemoryItem[],
  queryText: string,
  limit = 8
): MemoryItem[] {
  if (!Array.isArray(memories) || memories.length === 0) return [];
  const safeLimit = Math.max(1, Math.min(20, Math.round(limit)));
  const qTokens = tokenizeForMatch(queryText);
  const qLower = String(queryText || '').toLowerCase();

  const matchedCats = new Set<MemoryCategory>();
  (Object.keys(CATEGORY_SIGNAL_KEYWORDS) as MemoryCategory[]).forEach((cat) => {
    if (CATEGORY_SIGNAL_KEYWORDS[cat].test(qLower)) matchedCats.add(cat);
  });

  const scored = memories.map((m, idx) => {
    let score = 0;
    if (m.pinned) score += 100;
    const mTokens = tokenizeForMatch(m.text);
    for (const tok of qTokens) {
      if (mTokens.has(tok)) score += 14;
    }
    if (matchedCats.has(m.category)) score += 8;
    // Slight recency boost (first items are usually newest)
    const updatedMs = m.updatedAt ? Date.parse(m.updatedAt) : 0;
    if (Number.isFinite(updatedMs) && updatedMs > 0) {
      const ageDays = Math.max(0, (Date.now() - updatedMs) / 86_400_000);
      score += Math.max(0, 6 - ageDays * 0.15);
    } else {
      score += Math.max(0, 4 - idx * 0.1);
    }
    return { item: m, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, safeLimit).map((s) => s.item);
}

export function mergeOrDedupeMemory(
  existing: MemoryItem[],
  candidate: { text: string; category: MemoryCategory; nowIso?: string; idFactory?: () => string },
  maxActive = MAX_ACTIVE_MEMORIES
): {
  action: 'merge' | 'create';
  item: MemoryItem;
  previous?: MemoryItem;
  evictIds: string[];
  nextMemories: MemoryItem[];
} {
  const nowIso = candidate.nowIso || new Date().toISOString();
  const cleanText = candidate.text.replace(/\s+/g, ' ').trim().slice(0, 240);
  const cleanCategory = normalizeMemoryCategory(candidate.category);
  const candLower = cleanText.toLowerCase();
  const candTokens = tokenizeForMatch(cleanText);

  let matchIndex = -1;
  let bestScore = 0;

  for (let i = 0; i < existing.length; i += 1) {
    const cur = existing[i];
    const curLower = cur.text.trim().toLowerCase();
    if (!curLower) continue;
    if (curLower === candLower || curLower.includes(candLower) || candLower.includes(curLower)) {
      matchIndex = i;
      bestScore = 1;
      break;
    }
    const sim = jaccardSimilarity(candTokens, tokenizeForMatch(cur.text));
    const compatibleCategory =
      cur.category === cleanCategory ||
      (cur.category === 'preference' && cleanCategory === 'taste') ||
      (cur.category === 'taste' && cleanCategory === 'preference');
    const threshold = compatibleCategory ? 0.5 : 0.65;
    if (sim >= threshold && sim > bestScore) {
      matchIndex = i;
      bestScore = sim;
    }
  }

  if (matchIndex >= 0) {
    const previous = existing[matchIndex];
    const mergedText =
      cleanText.length >= previous.text.length * 0.7 ? cleanText : previous.text;
    const updatedItem: MemoryItem = {
      ...previous,
      text: mergedText.slice(0, 240),
      category: cleanCategory,
      updatedAt: nowIso,
    };
    const nextMemories = [
      updatedItem,
      ...existing.filter((_, i) => i !== matchIndex),
    ];
    return {
      action: 'merge',
      item: updatedItem,
      previous,
      evictIds: [],
      nextMemories,
    };
  }

  const newId = candidate.idFactory
    ? candidate.idFactory()
    : `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const newItem: MemoryItem = {
    id: newId,
    text: cleanText,
    category: cleanCategory,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  let pool = [newItem, ...existing];
  const evictIds: string[] = [];

  if (pool.length > maxActive) {
    // Prefer archiving/evicting oldest unpinned low-priority 'context' first, then oldest unpinned
    const candidatesToEvict = pool
      .slice(1) // never evict the brand new item
      .filter((m) => !m.pinned)
      .sort((a, b) => {
        const aIsCtx = a.category === 'context' ? 0 : 1;
        const bIsCtx = b.category === 'context' ? 0 : 1;
        if (aIsCtx !== bIsCtx) return aIsCtx - bIsCtx;
        return (a.updatedAt || a.createdAt || '').localeCompare(b.updatedAt || b.createdAt || '');
      });
    let idx = 0;
    while (pool.length > maxActive && idx < candidatesToEvict.length) {
      const victim = candidatesToEvict[idx];
      evictIds.push(victim.id);
      pool = pool.filter((m) => m.id !== victim.id);
      idx += 1;
    }
  }

  return {
    action: 'create',
    item: newItem,
    evictIds,
    nextMemories: pool,
  };
}

const TRIVIAL_MESSAGE_RE =
  /^(hi+|hey+|hello+|yo+|sup|ok+|okay|k|hmm+|hm+|yes|yeah|yep|yup|no|nope|nah|thanks|thank you|thx|ty|cool|nice|good|great|bye|good\s?night|gn|gm|good\s?morning|haha+|hehe+|lol+|lmao|sure|fine|alright|vanakkam|seri|sari|hmm okay|ok thanks)[!.\s,?]*$/i;

const STRONG_PERSONAL_SIGNAL_RE =
  /\b(i (am|was|live|work|study|love|like|hate|dislike|prefer|usually|always|never|sleep|wake|eat|drink|plan|want|dream|need|enjoy)|my (name|wife|husband|daughter|son|mom|mother|dad|father|sister|brother|friend|boss|colleague|goal|dream|job|work|favorite|favourite|pet peeve|birthday|routine|habit|target|diet|sleep|coffee|tea|movie|song|music|hobby)|call me|remember (that|this)|don't call me|allergic to|vegetarian|vegan|eggetarian|non[- ]?veg)\b/i;

export function shouldTriggerBackgroundLearn(params: {
  userText: string;
  exchangesSinceLastLearn: number;
  memoryEnabled: boolean;
  kidMode: boolean;
}): boolean {
  if (!params.memoryEnabled || params.kidMode) return false;
  const clean = String(params.userText || '').trim();
  if (clean.length < 14) return false;
  if (TRIVIAL_MESSAGE_RE.test(clean)) return false;
  const hasStrongSignal = STRONG_PERSONAL_SIGNAL_RE.test(clean);
  if (hasStrongSignal) return true;
  return params.exchangesSinceLastLearn >= 3 && clean.split(/\s+/).length >= 6;
}

function mergeStringArrayCap(
  base: string[] | undefined,
  add: string[] | undefined,
  remove: string[] | undefined,
  maxItems: number,
  maxLen: number
): { list: string[]; changed: boolean } {
  const current = Array.isArray(base) ? base.map((s) => String(s).trim()).filter(Boolean) : [];
  const removeSet = new Set(
    (Array.isArray(remove) ? remove : [])
      .map((r) => String(r || '').trim().toLowerCase())
      .filter(Boolean)
  );
  let changed = false;
  let next = current.filter((item) => {
    const low = item.toLowerCase();
    const shouldDrop = [...removeSet].some((r) => low === r || low.includes(r));
    if (shouldDrop) changed = true;
    return !shouldDrop;
  });

  const existingKeys = new Set(next.map((item) => item.toLowerCase()));
  for (const raw of Array.isArray(add) ? add : []) {
    const clean = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (existingKeys.has(key)) continue;
    if ([...existingKeys].some((k) => k.includes(key) || key.includes(k))) continue;
    existingKeys.add(key);
    next.push(clean);
    changed = true;
  }
  if (next.length > maxItems) {
    next = next.slice(next.length - maxItems);
    changed = true;
  }
  return { list: next, changed };
}

export function applyPersonaDiffPatch(
  current: UserPersonaFile,
  patch?: LearnPersonaDiffPatch['personaPatch'] | null,
  nowIso = new Date().toISOString()
): { next: UserPersonaFile; changed: boolean } {
  if (!patch || typeof patch !== 'object') {
    return { next: current, changed: false };
  }
  let changed = false;
  const next: UserPersonaFile = {
    ...current,
    goals: [...(current.goals || [])],
    keyPeople: [...(current.keyPeople || [])],
    recentContext: [...(current.recentContext || [])],
    health: {
      sleepRhythm: current.health?.sleepRhythm || '',
      waterTarget: current.health?.waterTarget || '',
      dietaryPrefs: current.health?.dietaryPrefs || '',
      energyPatterns: current.health?.energyPatterns || '',
    },
    tastes: {
      foods: [...(current.tastes?.foods || [])],
      music: [...(current.tastes?.music || [])],
      movies: [...(current.tastes?.movies || [])],
      hobbies: [...(current.tastes?.hobbies || [])],
      commStyle: current.tastes?.commStyle || '',
      petPeeves: [...(current.tastes?.petPeeves || [])],
    },
  };

  if (typeof patch.summary === 'string') {
    const clean = patch.summary.replace(/\s+/g, ' ').trim().slice(0, 280);
    if (clean && clean !== next.summary) {
      next.summary = clean;
      changed = true;
    }
  }

  const goalsRes = mergeStringArrayCap(next.goals, patch.goalsAdd, patch.goalsRemove, 8, 120);
  if (goalsRes.changed) {
    next.goals = goalsRes.list;
    changed = true;
  }

  if (patch.health && typeof patch.health === 'object') {
    const h = next.health!;
    const fields: Array<keyof NonNullable<UserPersonaFile['health']>> = [
      'sleepRhythm',
      'waterTarget',
      'dietaryPrefs',
      'energyPatterns',
    ];
    for (const f of fields) {
      const val = patch.health[f];
      if (typeof val === 'string') {
        const clean = val.replace(/\s+/g, ' ').trim().slice(0, f === 'waterTarget' ? 80 : 120);
        if (clean && clean !== h[f]) {
          h[f] = clean;
          changed = true;
        }
      }
    }
  }

  if (patch.tastes && typeof patch.tastes === 'object') {
    const t = next.tastes!;
    const fRes = mergeStringArrayCap(t.foods, patch.tastes.foodsAdd, undefined, 8, 80);
    if (fRes.changed) { t.foods = fRes.list; changed = true; }
    const mRes = mergeStringArrayCap(t.music, patch.tastes.musicAdd, undefined, 8, 80);
    if (mRes.changed) { t.music = mRes.list; changed = true; }
    const mvRes = mergeStringArrayCap(t.movies, patch.tastes.moviesAdd, undefined, 8, 80);
    if (mvRes.changed) { t.movies = mvRes.list; changed = true; }
    const hbRes = mergeStringArrayCap(t.hobbies, patch.tastes.hobbiesAdd, undefined, 8, 80);
    if (hbRes.changed) { t.hobbies = hbRes.list; changed = true; }
    const ppRes = mergeStringArrayCap(t.petPeeves, patch.tastes.petPeevesAdd, undefined, 8, 80);
    if (ppRes.changed) { t.petPeeves = ppRes.list; changed = true; }
    if (typeof patch.tastes.commStyle === 'string') {
      const clean = patch.tastes.commStyle.replace(/\s+/g, ' ').trim().slice(0, 100);
      if (clean && clean !== t.commStyle) {
        t.commStyle = clean;
        changed = true;
      }
    }
  }

  const pplRes = mergeStringArrayCap(next.keyPeople, patch.keyPeopleAdd, undefined, 6, 100);
  if (pplRes.changed) {
    next.keyPeople = pplRes.list;
    changed = true;
  }

  const ctxRes = mergeStringArrayCap(next.recentContext, patch.recentContextAdd, undefined, 5, 140);
  if (ctxRes.changed) {
    next.recentContext = ctxRes.list;
    changed = true;
  }

  if (changed) {
    next.updatedAt = nowIso;
  }
  return { next, changed };
}

export function estimatePersonaFootprintBytes(persona?: UserPersonaFile | null): number {
  if (!persona) return 0;
  try {
    const serialized = JSON.stringify(persona);
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(serialized).length;
    }
    return serialized.length;
  } catch {
    return 0;
  }
}

