import type {
  CheckInSchedule,
  ConversationLanguageMode,
  DailyAnchor,
  JournalEntry,
  LifePillar,
  PersonaCalibration,
  PillarPulse,
  ResilienceReceipt,
  RhythmFlow,
  RhythmTask,
  SivamDatabase,
  SivamMoodMode,
  UserFeelingPreset,
} from '../types';

export interface SivamVoiceOption {
  id: string;
  label: string;
  gender: 'male' | 'female';
  tagline: string;
}

export const SIVAM_VOICE_OPTIONS: SivamVoiceOption[] = [
  { id: 'Puck', label: 'Arun', gender: 'male', tagline: 'Casual, sharp & witty' },
  { id: 'Charon', label: 'Bala', gender: 'male', tagline: 'Chill, deep & grounded' },
  { id: 'Zephyr', label: 'Selvi', gender: 'female', tagline: 'Natural everyday buddy' },
  { id: 'Kore', label: 'Suba', gender: 'female', tagline: 'Crisp & straight-talking' },
  { id: 'Aoede', label: 'Sree', gender: 'female', tagline: 'Playful, warm & expressive' },
];

const VALID_VOICE_IDS = new Set(SIVAM_VOICE_OPTIONS.map((v) => v.id));

const VOICE_NAME_ALIASES: Record<string, string> = {
  arun: 'Puck',
  akhil: 'Puck',
  bala: 'Charon',
  selvi: 'Zephyr',
  suba: 'Kore',
  sree: 'Aoede',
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

export interface AnbuQuickPulse {
  label: string;
  targetMood: SivamMoodMode;
  hint: string;
}

export const ANBU_QUICK_PULSES: AnbuQuickPulse[] = [
  {
    label: 'Lecture time',
    targetMood: 0,
    hint: 'Chapter-by-chapter audio deep dive on any topic',
  },
  {
    label: 'Game time',
    targetMood: 2,
    hint: 'Play X/O, Dumb Charades, Guess the Movie, Find a Word & more with Anbu',
  },
  {
    label: 'Am I doing good?',
    targetMood: 2,
    hint: 'Real proof from your My Life & Story wins',
  },
  {
    label: 'Hype me up',
    targetMood: 2,
    hint: 'Honest best-friend hype',
  },
  {
    label: 'Give me a 10-min side quest',
    targetMood: 3,
    hint: 'Quick, no-excuse 10-min action',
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
  { id: 'overthinking', label: 'Overthinking', mappedMood: 3, contextHint: 'Straight talk & playful snap-out' },
  { id: 'tired', label: 'Tired', mappedMood: 1, contextHint: 'Chill check-in & zero pressure' },
  { id: 'hopeful', label: 'Hopeful', mappedMood: 0, contextHint: 'Sharp listening & straight plan' },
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
      "Alright, spill it — what's actually going on today, no sugarcoating?",
    tamilWhisper: 'சொல்லு, என்ன மேட்டர்? நேரா பேசு.',
  },
  1: {
    eyebrow: 'Real Care · Zero Drama',
    message:
      'Okay pause for two seconds. You’ve been grinding nonstop — did you actually eat and drink water, or are we running on vibes again?',
    tamilWhisper: 'டேய் முதல்ல கொஞ்சம் மூச்சு விடு. சாப்பிட்டியா இல்லையா?',
  },
  2: {
    eyebrow: 'Best Friend Hype · Receipts Ready',
    message:
      "Look at you pretending you didn't just pull through a wild week. Want me to pull your receipts or are you gonna admit you're doing alright?",
    tamilWhisper: 'நீ சும்மா இல்ல பாஸ் — செம்மயா பண்ணிருக்க.',
  },
  3: {
    eyebrow: 'Sarcastic Sidekick · Action Mode',
    message:
      "Still staring at that one task hoping it finishes itself? Tell me what you're dodging and let's knock out 10 minutes right now.",
    tamilWhisper: 'சரி போதும் யோசிச்சது, 10 நிமிஷம் இறங்கி முடிப்போம் வா.',
  },
};

export const DEFAULT_PERSONA_CALIBRATION: PersonaCalibration = {
  momWarmth: 65,
  friendHype: 75,
  playfulWit: 80,
  chiefDirectness: 85,
};

export type ToneBalancePreset = 'balanced' | 'nurturing' | 'hype' | 'witty';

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

export function detectToneBalancePreset(calibration: PersonaCalibration): ToneBalancePreset {
  if (calibration.momWarmth >= 85 && calibration.playfulWit <= 45) return 'nurturing';
  if (calibration.friendHype >= 90) return 'hype';
  if (calibration.playfulWit >= 90) return 'witty';
  return 'balanced';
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
  return cleaned;
}

export function getTodayIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getCurrentWeekDates(): Array<{ iso: string; label: string; isToday: boolean }> {
  const today = new Date();
  const dayOfWeek = today.getDay(); // 0 = Sun, 1 = Mon
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(today);
  monday.setDate(today.getDate() + diffToMonday);
  const todayIso = getTodayIsoDate(0);
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return labels.map((label, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    return { iso, label, isToday: iso === todayIso };
  });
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
  languageMode: ConversationLanguageMode = 'auto',
  userName = ''
): { text: string; moodMode: SivamMoodMode; label: string } {
  const name = userName && userName !== 'Friend' ? userName : 'friend';
  const preset = detectToneBalancePreset(calibration);
  const metaMap: Record<ToneBalancePreset, { mood: SivamMoodMode; label: string }> = {
    balanced: { mood: 0, label: 'Balanced Best Friend' },
    nurturing: { mood: 1, label: 'Extra Nurturing Care' },
    hype: { mood: 2, label: 'Extra Hype Crew' },
    witty: { mood: 3, label: 'Playful / Witty Banter' },
  };
  const top = metaMap[preset];

  if (languageMode === 'ta') {
    if (top.mood === 1) {
      return {
        moodMode: 1,
        label: top.label,
        text: `வாங்க ${name}, முதல்ல கொஞ்சம் தண்ணீர் குடிச்சிட்டு ரிலாக்ஸ் பண்ணுங்க. அவசரமே இல்ல — நாம பொறுமையா பார்த்துக்கலாம், நான் இங்கே இருக்கேன்!`,
      };
    }
    if (top.mood === 2) {
      return {
        moodMode: 2,
        label: top.label,
        text: `செம ${name}! நீங்க நினைக்கிறதை விட ரொம்ப ஸ்ட்ராங் — இந்த வாரம் நீங்க முடிச்ச சின்ன சின்ன வெற்றிகளே சூப்பர் ப்ரூஃப். கமான், அடுத்த மூவ் போடலாம்!`,
      };
    }
    if (top.mood === 3) {
      return {
        moodMode: 3,
        label: top.label,
        text: `சரி சரி, அந்த வேலையைப் பார்த்துக்கிட்டே இருந்தா அது தானா முடிஞ்சுடுமா? 3 நிமிஷம் டைமர் வச்சு ஆரம்பிங்க, சிரிச்சிட்டே முடிச்சுடலாம்!`,
      };
    }
    return {
      moodMode: 0,
      label: top.label,
      text: `ஹாய் ${name}! இன்னைக்கு என்ன பிளான்? முக்கியமான ரெண்டு ஈஸி வெற்றிகளை லாக் பண்ணிட்டு, மீதியை கூலா நாளைக்கு மாத்திடலாம்.`,
    };
  }

  if (languageMode === 'tanglish') {
    if (top.mood === 1) {
      return {
        moodMode: 1,
        label: top.label,
        text: `Hey ${name}, saptingala? Modhalla konjam thanni kudichitu relax pannunga. Ellathayum innaike mudikkanum nu tension vendaam — porumaiya paathukalam, naan koodave irukken.`,
      };
    }
    if (top.mood === 2) {
      return {
        moodMode: 2,
        label: top.label,
        text: `Semma ${name}! Neenga ninaikuradha vida romba strong-aa panringa — unga Win Wall-la irukkara wins ellam solid proof. Vanga, adutha move-a super-aa podalam!`,
      };
    }
    if (top.mood === 3) {
      return {
        moodMode: 3,
        label: top.label,
        text: `Seri seri, andha task-a paathukitte irundha adhu thaana mudinjiduma? Oru 3-minute timer pottu start pannunga — sirichitte mudichidalam, naan cheer panren!`,
      };
    }
    return {
      moodMode: 0,
      label: top.label,
      text: `Hey ${name}, saptingala? Innaiku enna plan? Mukkiyamana rendu quick wins-a mudichitu, meedhiya cool-aa nalaiku shift pannidalam!`,
    };
  }

  // English / Auto
  if (top.mood === 1) {
    return {
      moodMode: 1,
      label: top.label,
      text: `Hey ${name}, grab a glass of water and drop your shoulders for a second. Have you eaten properly today? No rush on anything — we’ll take it one easy step at a time.`,
    };
  }
  if (top.mood === 2) {
    return {
      moodMode: 2,
      label: top.label,
      text: `Main-character check-in, ${name}! You’re doing way better than you give yourself credit for — your Win Wall has the receipts, so let’s grab one more fun win today!`,
    };
  }
  if (top.mood === 3) {
    return {
      moodMode: 3,
      label: top.label,
      text: `Bold strategy staring at that task until it gets shy and finishes itself! Give me 3 gloriously messy minutes on it and I’ll handle the victory lap.`,
    };
  }
  return {
    moodMode: 0,
    label: top.label,
    text: `Hey ${name}! Ready to roll? Let’s pick 1–2 quick wins that’ll make today feel awesome and park the extra noise for tomorrow.`,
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
  const hr = new Date().getHours();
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
 * across Core (Career, Health, Mind) AND any Custom Pillars.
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
      title: `Receipt of Resilience · ${new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      })}`,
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

/**
 * Generates an immediate, deeply human, persona-matched fallback reply grounded in
 * Anbe — SIVAM's four philosophical axioms (Presence, Receipts of Resilience,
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
  const convMode = db.settings.conversationMode || 'auto';
  const isTamil = convMode === 'ta' || (convMode === 'auto' && hasTamilScript(userText));
  const isTanglish = convMode === 'tanglish' || (convMode === 'auto' && usesTanglish(userText));
  const name = db.profile.name && db.profile.name !== 'Friend' ? db.profile.name : '';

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

  if (mood === 1) {
    const base = isTamil
      ? `பரவாயில்லை${name ? ` ${name}` : ''}, கொஞ்சம் பிரேக் எடுங்க. முதல்ல ஒரு டம்ளர் தண்ணீர் குடிச்சிட்டு ரிலாக்ஸ் பண்ணுங்க—அவசரமில்லாத வேலைகளை நாளைக்குப் பார்த்துக்கலாம்.`
      : isTanglish
      ? `Paravailla${name ? ` ${name}` : ''}, konjam break edunga. Modhalla saptingala? Oru glass thanni kudichitu relax pannunga — avasaram illadha work-a nalaiku paathukalam.`
      : `Hey${name ? ` ${name}` : ''}, take a quick breather—you don't have to sprint through today on empty. Grab some water, drop the non-urgent stuff for tomorrow, and let's keep the rest super light.`;
    return capturedTask
      ? `${base} I also queued "${capturedTask.title}" in your My Life inbox so you can rest without forgetting it.`
      : base;
  }

  if (mood === 3) {
    const base = isTamil
      ? `சரி சரி, அந்த வேலையைப் பார்த்துக்கிட்டே இருந்தா அது தானா முடிஞ்சுடுமா? ஒரு 5 நிமிஷம் டைமர் வச்சு ஜாலியா முதல் ஸ்டெப் ஆரம்பிங்க—அப்புறம் பாருங்க!`
      : isTanglish
      ? `Seri seri, andha task-a paathukitte irundha adhu thaana mudinjiduma? Oru 3-minute timer pottu modha chinna step-a start pannunga — apram paarunga speed-a!`
      : `Bold strategy—staring at that task until it gets shy and finishes itself! Give me 3 gloriously messy minutes on it right now and I'll handle the victory lap.`;
    return capturedTask
      ? `${base} And yep, I already tucked "${capturedTask.title}" into your My Life inbox so it can't hide!`
      : base;
  }

  if (capturedPillar) {
    const pillarLabel =
      (db.pillars || []).find((p) => p.id === capturedPillar.pillar)?.name || capturedPillar.pillar;
    return isTanglish
      ? `Super! "${capturedPillar.focus}"-a unga ${pillarLabel} pillar-la save panniten. Idha start panna oru chinna 5-minute step enna podalam?`
      : `Love that—I added "${capturedPillar.focus}" to your ${pillarLabel} pillar in My Life! What’s one quick 5-minute move to kick it off?`;
  }

  if (capturedWin) {
    return isTanglish
      ? `Semma win!! Idha unga Story Win Wall-la save panniten — next time doubt vandha idha kaatti hype pannuven!`
      : `YES!! That’s huge—I just saved that win to your Story Receipts of Resilience so we can brag about it next time doubt tries to sneak in!`;
  }

  if (capturedTask) {
    if (isTamil) {
      return `டேன்! "${capturedTask.title}" என்பதை உங்கள் My Life inbox-ல சேர்த்துட்டேன். வேற என்ன பிளான் இன்னைக்கு?`;
    }
    if (isTanglish) {
      return `Done! "${capturedTask.title}"-a unga My Life-la add panniten, neenga mind-la vechu tension aaga vendaam. Vera enna plan innaiku?`;
    }
    return `On it—I quietly dropped "${capturedTask.title}" into your My Life inbox so your brain stays clutter-free. What else is on your radar today?`;
  }

  if (isTamil) {
    return `சொல்லுங்க${name ? ` ${name}` : ''}! இன்னைக்கு என்ன நடக்குது—ஒரு சின்ன வெற்றியைப் பகிரலாமா, இல்ல அடுத்த பிளான் போடலாமா?`;
  }
  if (isTanglish) {
    return `Sollunga${name ? ` ${name}` : ''}! Saptingala? Innaiku enna nadakkudhu — oru chinna win share pannalama, illa adutha plan podalama?`;
  }
  return `I'm all ears${name ? `, ${name}` : ''}! What's the vibe right now—want to brainstorm, celebrate a small win, or just chat it out?`;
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
  const todayTasks = allTasks.filter((t) => (t.scheduledDay || 'today') === 'today');
  const openToday = todayTasks.filter((t) => !t.completed);
  const completedToday = todayTasks.filter((t) => t.completed);
  const anchors = db.dailyAnchors || [];
  const receipts = db.resilienceReceipts || [];
  const journals = db.journalEntries || [];

  // Calculate consecutive active days across receipts + daily anchors
  const activeDateSet = new Set<string>();
  receipts.forEach((r) => {
    if (r.date) activeDateSet.add(r.date);
  });
  anchors.forEach((a) => {
    a.completedDates.forEach((d) => activeDateSet.add(d));
  });
  if (completedToday.length > 0) {
    activeDateSet.add(getTodayIsoDate(0));
  }
  let streakDays = 0;
  for (let offset = 0; offset < 14; offset++) {
    if (activeDateSet.has(getTodayIsoDate(-offset))) {
      streakDays++;
    } else if (offset > 0) {
      break;
    }
  }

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
  const hour = new Date().getHours();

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

  if (careerLoad >= 2 && neglectedPillar) {
    return {
      id: `nudge-balance-${neglectedPillar.id}-${getTodayIsoDate(0)}`,
      kind: 'imbalance',
      eyebrow: `${neglectedPillar.name} check-in`,
      message: `You've been pushing hard on Career while ${neglectedPillar.name} has been quiet. Want a quick 10-min ${neglectedPillar.name.toLowerCase()} reset sprint right now?`,
      actionLabel: `Start 10-min ${neglectedPillar.name} reset`,
      actionType: 'start_breather_sprint',
      pillarId: neglectedPillar.id,
      promptText:
        neglectedPillar.id === 'health'
          ? 'Stretch, drink a full glass of water, and take a 10-minute screen-free walk'
          : 'Put your phone face-down, breathe slowly, and clear one noisy thought for 10 minutes',
    };
  }

  // 3. Evening highlight wrap-up if user completed quests today and hasn't woven today's story
  const todayIso = getTodayIsoDate(0);
  const hasStoryToday = (db.journalEntries || []).some(
    (j) => j.entryType === 'auto_story' && j.createdAt.slice(0, 10) === todayIso
  );
  if (hour >= 19 && snap.todayQuestStats.completedCount >= 1 && !hasStoryToday) {
    return {
      id: `nudge-evening-${todayIso}`,
      kind: 'evening_wrap',
      eyebrow: 'Evening highlight',
      message: `You knocked out ${snap.todayQuestStats.completedCount} quest${
        snap.todayQuestStats.completedCount === 1 ? '' : 's'
      } today — ready to weave today's highlight in Story and call it a win?`,
      actionLabel: 'Open Story & Weave',
      actionType: 'open_story',
    };
  }

  // 4. Multi-day momentum streak celebration
  if (snap.streakDays >= 2) {
    return {
      id: `nudge-streak-${snap.streakDays}-${todayIso}`,
      kind: 'streak',
      eyebrow: `${snap.streakDays}-day momentum`,
      message: `Low-key flex, ${name}: you've logged wins ${snap.streakDays} days in a row! Ready to lock in one quick 10-min side quest to keep the streak glowing?`,
      actionLabel: 'Give me a 10-min side quest',
      actionType: 'send_prompt',
      promptText: 'Give me a 10-min side quest',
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
