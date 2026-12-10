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

export interface AnbuQuickPulse {
  label: string;
  targetMood: SivamMoodMode;
  hint: string;
}

export const ANBU_QUICK_PULSES: AnbuQuickPulse[] = [
  {
    label: 'Am I even doing good in life?',
    targetMood: 2,
    hint: 'Loyal Best Friend · Receipts of Resilience',
  },
  {
    label: 'Roast me out of procrastinating',
    targetMood: 3,
    hint: 'Witty Confidant · Playful Momentum',
  },
  {
    label: 'Help me sort out my head today',
    targetMood: 0,
    hint: 'Sharp Chief-of-Staff · Clear Next Step',
  },
];

export const USER_FEELING_PRESETS: Array<{
  id: UserFeelingPreset;
  label: string;
  mappedMood: SivamMoodMode | null;
  contextHint: string;
}> = [
  { id: 'auto', label: 'Auto', mappedMood: null, contextHint: 'SIVAM adapts automatically from your words' },
  { id: 'heavy', label: 'Heavy', mappedMood: 1, contextHint: 'Nurturing Mom Comfort · Warmth first' },
  { id: 'overthinking', label: 'Overthinking', mappedMood: 3, contextHint: 'Playful grounding & clarity' },
  { id: 'tired', label: 'Tired', mappedMood: 1, contextHint: 'Gentle rest & low pressure' },
  { id: 'hopeful', label: 'Hopeful', mappedMood: 0, contextHint: 'Calm listening & steady direction' },
  { id: 'fired_up', label: 'Fired Up', mappedMood: 2, contextHint: 'Best Friend Hype · Momentum' },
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
    eyebrow: 'Calm / Listening · Chief-of-Staff',
    message:
      "Hey hero, you've been carrying a lot today. How's your heart holding up right now?",
    tamilWhisper: 'அமைதியாகப் பேசுங்கள் — நான் இங்கே கேட்கிறேன்.',
  },
  1: {
    eyebrow: 'Nurturing Mom Comfort · Warm Sanctuary',
    message:
      'Come sit for a minute, kanna. Put the heavy weight down—have you eaten and had some water today?',
    tamilWhisper: 'எல்லாம் சரியாகும். கொஞ்சம் மூச்சு விடுங்க.',
  },
  2: {
    eyebrow: 'Best Friend Hype · Receipts Ready',
    message:
      "Look who's still standing tall after everything this week threw at them. Want the receipts on how far you've actually come?",
    tamilWhisper: 'நீங்க நினைச்சதை விட ரொம்ப ஸ்ட்ராங்.',
  },
  3: {
    eyebrow: 'Witty Confidant · Playful Nudge',
    message:
      "Still staring at that one task hoping it finishes itself by osmosis? Tell me what you're dodging and we'll break the spell.",
    tamilWhisper: 'சரி, சிரிச்சிட்டே முதல் சின்ன அடி எடுத்து வைப்போம்.',
  },
};

export const DEFAULT_PERSONA_CALIBRATION: PersonaCalibration = {
  momWarmth: 75,
  friendHype: 65,
  playfulWit: 45,
  chiefDirectness: 60,
};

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
  if (openTasks >= 3 || (pillar.goals.filter((g) => !g.completed).length >= 2 && momentumScore === 0)) {
    return 'Needs Care';
  }
  return 'Quiet';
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
  const name = userName && userName !== 'Friend' ? userName : 'kanna';
  const entries: Array<{ key: keyof PersonaCalibration; val: number; mood: SivamMoodMode; label: string }> = [
    { key: 'momWarmth', val: calibration.momWarmth, mood: 1, label: 'Nurturing Mom Lead' },
    { key: 'friendHype', val: calibration.friendHype, mood: 2, label: 'Best Friend Hype Lead' },
    { key: 'playfulWit', val: calibration.playfulWit, mood: 3, label: 'Witty Confidant Lead' },
    { key: 'chiefDirectness', val: calibration.chiefDirectness, mood: 0, label: 'Chief-of-Staff Lead' },
  ];
  entries.sort((a, b) => b.val - a.val);
  const top = entries[0];

  if (languageMode === 'ta') {
    if (top.mood === 1) {
      return {
        moodMode: 1,
        label: top.label,
        text: `வாங்க ${name}, முதல்ல கொஞ்சம் தண்ணீர் குடிச்சிட்டு அமைதியா உட்காருங்க. இன்னைக்கு மனசுல இருக்கிற பாரத்தை மெதுவா இறக்கி வச்சுடலாம்.`,
      };
    }
    if (top.mood === 2) {
      return {
        moodMode: 2,
        label: top.label,
        text: `நீங்க சும்மா நினைக்கிறதை விட ரொம்ப ஸ்ட்ராங்! இந்த வாரம் நீங்க தாண்டி வந்த விஷயங்களே உங்களுக்குப் பெரிய சாட்சி.`,
      };
    }
    if (top.mood === 3) {
      return {
        moodMode: 3,
        label: top.label,
        text: `சரி சரி, அந்த வேலையைத் தள்ளிப் போட்டுட்டே இருந்தா அது தானா முடிஞ்சுடுமா? ரெண்டு நிமிஷம் ஆரம்பிப்போம், சிரிச்சிட்டே முடிச்சுடலாம்!`,
      };
    }
    return {
      moodMode: 0,
      label: top.label,
      text: `வணக்கம் ${name}. இன்னைக்கு முக்கியமான ரெண்டு விஷயத்தை மட்டும் தெளிவா பிரிச்சு வச்சுட்டு, மீதியை நிம்மதியா நாளைக்கு மாத்திடலாம்.`,
    };
  }

  if (languageMode === 'tanglish') {
    if (top.mood === 1) {
      return {
        moodMode: 1,
        label: top.label,
        text: `Hey ${name}, first konjam thanni kudichitu deep breath edu. Everything-ayum innaike mudikkanum nu avasiyam illa—I'm right here with you.`,
      };
    }
    if (top.mood === 2) {
      return {
        moodMode: 2,
        label: top.label,
        text: `Macha, real talk—you've handled way tougher weeks than this and still showed up. Un receipts ellam solid-aa irukku, keep going!`,
      };
    }
    if (top.mood === 3) {
      return {
        moodMode: 3,
        label: top.label,
        text: `Dei, antha task-a paathukitte iruntha automatic-aa complete aaguma? 3-minute timer podu, messy first step start pannu—naan cheer panren!`,
      };
    }
    return {
      moodMode: 0,
      label: top.label,
      text: `Alright ${name}, mental tabs ellam clear pannalam. Top 2 priorities mattum lock pannitu, rest-a guilt illama tomorrow-ku shift pannidalam.`,
    };
  }

  // English / Auto
  if (top.mood === 1) {
    return {
      moodMode: 1,
      label: top.label,
      text: `Hey ${name}, drop your shoulders for a second. Have you had water and a real meal today? Whatever feels heavy right now, you don't have to carry it alone.`,
    };
  }
  if (top.mood === 2) {
    return {
      moodMode: 2,
      label: top.label,
      text: `Real talk—you are doing so much better than your tired brain is telling you right now. Look at the receipts you've already built just by showing up.`,
    };
  }
  if (top.mood === 3) {
    return {
      moodMode: 3,
      label: top.label,
      text: `Bold move staring at that task until it gets intimidated and finishes itself! Give me 3 gloriously imperfect minutes on it and I'll handle the celebration.`,
    };
  }
  return {
    moodMode: 0,
    label: top.label,
    text: `I'm here and listening closely. Let's pick the 2 things that actually move the needle today and gently park the rest so your head stays clear.`,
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

function inferFlowFromText(text: string): RhythmFlow {
  const lower = text.toLowerCase();
  if (/\b(morning|breakfast|am|7\s*am|8\s*am|9\s*am|10\s*am|11\s*am|early)\b/.test(lower)) {
    return 'morning';
  }
  if (/\b(evening|night|tonight|dinner|sleep|bed|6\s*pm|7\s*pm|8\s*pm|9\s*pm|10\s*pm)\b/.test(lower)) {
    return 'evening';
  }
  if (/\b(afternoon|lunch|noon|1\s*pm|2\s*pm|3\s*pm|4\s*pm|5\s*pm)\b/.test(lower)) {
    return 'afternoon';
  }
  return 'anytime';
}

function inferScheduledDay(text: string): 'today' | 'tomorrow' {
  return /\b(tomorrow|tmrw|next day)\b/i.test(text) ? 'tomorrow' : 'today';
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
  if (/^(am i even doing good|am i doing good|i feel drained|roast me|help me sort)/i.test(text)) {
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
    /\b(roast|procrastinat|lazy|scroll|staring at|blank|avoiding|distract|kick me|push me|meme|overthink)\b/.test(
      lower
    )
  ) {
    return 3; // Witty / Sarcastic Confidant
  }
  if (
    /\b(drained|exhausted|tired|burnout|burnt out|cry|heartbreak|overwhelmed|heavy|can't handle|cant handle|lonely|hurt|sad|sleepy|stressed|mudiyala|kashtam)\b/.test(
      lower
    )
  ) {
    return 1; // Nurturing Mom Comfort
  }
  if (
    /\b(am i even doing good|am i doing good|doing enough|stagnant|imposter|self-doubt|doubt myself|behind in life|failing|proud|win|made it|hyped|fired up|finally did)\b/.test(
      lower
    )
  ) {
    return 2; // Best Friend Hype
  }
  if (/\b(sort out|plan|schedule|priorit|organize|organise|clarity|head today)\b/.test(lower)) {
    return 0; // Calm Listening / Sharp Chief-of-Staff
  }
  return currentMood;
}

export function hasTamilScript(text: string): boolean {
  return /[\u0B80-\u0BFF]/.test(text);
}

function usesTanglish(text: string): boolean {
  return /\b(da|machan|machi|anna|akka|amma|appa|romba|konjam|mudiyala|enna|epdi|seriya|kashtam|nalla|paravala|vaanga|ponga|vanakkam|anbe)\b/i.test(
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

  const completedTasksCount = (db.rhythmTasks || []).filter((t) => t.completed).length;
  const receipts = db.resilienceReceipts || [];
  const topReceipt = receipts[0];
  const journalCount = db.journalEntries.length;
  const receiptsLine = topReceipt
    ? `Look at your real receipts: "${topReceipt.title}" (${topReceipt.date}), plus ${completedTasksCount} completed rhythm step${completedTasksCount === 1 ? '' : 's'} and ${receipts.length} logged resilience win${receipts.length === 1 ? '' : 's'}.`
    : journalCount > 0 || completedTasksCount > 0
    ? `Your resilience ledger already holds ${journalCount} honest reflection${journalCount === 1 ? '' : 's'} and ${completedTasksCount} completed rhythm step${completedTasksCount === 1 ? '' : 's'}—real proof you keep showing up.`
    : `Look at your real receipts: you've navigated 100% of the tough weeks you once thought would flatten you, you still care deeply about doing right by your life, and you're here checking in instead of going numb.`;

  if (mood === 2 || /am i (even )?doing good|stagnant|doing enough/.test(lower)) {
    const base = isTamil
      ? `உண்மையாகச் சொல்கிறேன்${name ? ` ${name}` : ''} — நீங்க நினைக்கிறதை விட ரொம்ப நல்லாவே போயிட்டு இருக்கீங்க. ${receiptsLine} சோர்வு இருக்கும்போது முன்னேற்றம் மங்கலாகத் தெரியும்; ஆனால் உங்கள் உழைப்பு வீண் போகல.`
      : isTanglish
      ? `Unmaiya solren macha${name ? ` ${name}` : ''} — nee ninaikuratha vida romba nalla dhaan panra. ${receiptsLine} Exhausted-aa irukkumbothu progress slow-aa theriyum, but you're genuinely building something solid.`
      : `Real talk${name ? `, ${name}` : ''}? Yes—you are doing far better than the loud inner critic gives you credit for. ${receiptsLine} Tired minds blur progress into "stagnant," but steady quiet effort still counts as momentum.`;
    return capturedTask
      ? `${base} Also, I quietly tucked "${capturedTask.title}" into your Rhythm & Tasks capture queue so it doesn't clutter your head.`
      : base;
  }

  if (mood === 1) {
    const base = isTamil
      ? `பரவாயில்லை கண்ணா. இன்னைக்கு எல்லாத்தையும் நீங்களே சுமக்க வேண்டாம். முதல்ல ஒரு டம்ளர் தண்ணீர் குடிச்சிட்டு, தோள்பட்டைகளைத் தளர்த்துங்க—மிச்சம் இருக்கிற அவசரமில்லாத வேலைகளை நாளைக்குப் பார்த்துக்கலாம்.`
      : isTanglish
      ? `Paravala kanna, innaiku ellathayum nee thaniya sumakka vendaam. First konjam thanni kudichitu, saptingala nu paaru—urgent illatha things ellam namma quietly tomorrow-ku thallidalam.`
      : `Hey, exhale and set the heavy bag down for a minute. You don't have to earn rest by collapsing first—grab a glass of water, drop your shoulders, and let's gently push anything non-urgent off tonight's plate.`;
    return capturedTask
      ? `${base} I also queued "${capturedTask.title}" in Rhythm & Tasks for you so you don't have to hold it in memory while you rest.`
      : base;
  }

  if (mood === 3) {
    const base = isTamil
      ? `சரி சரி, அந்த ஒரு வேலையைப் பார்த்துக்கிட்டே இருந்தா அது தானா முடிஞ்சுடுமா என்ன? ரெண்டு நிமிஷம் டைமர் வச்சு முதல் அசிங்கமான டிராஃப்ட் மட்டும் ஆரம்பிங்க—பெர்ஃபெக்ஷன் அப்புறம் பார்த்துக்கலாம்!`
      : isTanglish
      ? `Adengappa, antha same screen-a paathukitte iruntha task automatic-aa mudinjiduma? Perfectionism-a side-la vei macha—just 3 minutes timer podu, ugly first step mattum start pannu, I'm watching.`
      : `Bold strategy—staring intensely at the task until it gets uncomfortable and finishes itself! Let's break the perfectionism loop: give me one gloriously messy 3-minute micro-step right now, and I'll hype you the second you hit send.`;
    return capturedTask
      ? `${base} And yes, I already tucked "${capturedTask.title}" into your Rhythm & Tasks queue so it can't hide from us anymore.`
      : base;
  }

  if (/sort out my head/.test(lower)) {
    return `Let's clear the mental tabs together—no rush, no worksheets. Dump the top two things making the most noise in your head right now, and we'll separate what actually needs action today from what can safely wait.`;
  }

  if (capturedPillar) {
    const pillarLabel =
      (db.pillars || []).find((p) => p.id === capturedPillar.pillar)?.name || capturedPillar.pillar;
    return `Heard you loud and clear—I've added "${capturedPillar.focus}" under your ${pillarLabel} Life Pillar so we keep it gently in view without any guilt. What's one tiny way you'd like to protect that tonight?`;
  }

  if (capturedWin) {
    return `Pause for a second and actually let that sink in—that matters. I tucked this win into your Journal & Story Receipts of Resilience Vault so the next time self-doubt talks loud, we have real proof.`;
  }

  if (capturedTask) {
    if (isTamil) {
      return `கேட்டுட்டேன்—"${capturedTask.title}" என்பதை உங்கள் Rhythm & Tasks வரிசையில் அமைதியாகச் சேர்த்துட்டேன். இப்போ உங்கள் மனசு கொஞ்சம் இலகுவாக இருக்கா?`;
    }
    return `Got it—I've quietly captured "${capturedTask.title}" into your Rhythm & Tasks capture queue so your mind doesn't have to keep repeating it. Want to unpack anything else that's sitting on your shoulders?`;
  }

  if (isTamil) {
    return `நீங்க பகிர்ந்ததை முழுசா கேட்கிறேன். அவசரப்பட்டு எந்தத் தீர்வும் சொல்லாமல், இப்போ உங்களுக்கு எது அதிக பாரமாக இருக்குன்னு கொஞ்சம் சொல்லுங்களேன்—நான் கூடவே இருக்கேன்.`;
  }
  if (isTanglish) {
    return `Nalla sollu, naan full-aa kekuren. Rush panni advice kudukka vendaam—ippo un manasula romba heavy-aa odittu irukkurathu enna nu share pannu, we'll untangle it slowly.`;
  }
  return `I'm right here with you, no rush and no judgment. Tell me what part of today feels heaviest—or if you just want quiet company while we sort your thoughts into something lighter.`;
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
