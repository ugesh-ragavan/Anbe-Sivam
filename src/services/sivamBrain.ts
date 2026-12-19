import type {
  AvatarEmoteType,
  AvatarStyle,
  ChatImageAttachment,
  CompanionMode,
  CompanionSettings,
  ConversationLanguageMode,
  CopingExercise,
  DailyTrackerEntry,
  FocusSprintSession,
  JournalEntry,
  LearnPersonaDiffPatch,
  LectureChapter,
  LifePillar,
  MemoryCategory,
  MemoryItem,
  MicroLogEntry,
  MicroLogKind,
  MoodCheckIn,
  MoodEmotion,
  NavPage,
  NextStepSuggestion,
  PillarFocusItem,
  ResilienceReceipt,
  RhythmFlow,
  RhythmTask,
  SivamDatabase,
  SivamMoodMode,
  TranscriptEntry,
  UiThemeId,
  UserFeelingPreset,
  UserPersonaFile,
  UserPersonaSection,
} from '../types';
import { normalizeAvatarEmote } from '../components/avatarEmotes';
import { COPING_EXERCISES, findExerciseByIdOrQuery, MOOD_EMOTIONS } from '../data/exercises';
import {
  buildLifeSnapshot,
  computeDailyStreaks,
  createEmptyDailyTracker,
  DEFAULT_CHECKIN_SCHEDULE,
  DEFAULT_CORE_PILLARS,
  DEFAULT_PERSONA_CALIBRATION,
  detectToneBalancePreset,
  getCurrentWeekDates,
  getTodayIsoDate,
  inferMemoryCategory,
  normalizeMemoryCategory,
  normalizePillarId,
  normalizeVoiceName,
  resolveVoiceForAvatarChange,
  selectRelevantMemories,
  summarizeMicroLogs,
  TONE_BALANCE_PRESETS,
  type ToneBalancePreset,
} from './anbuAgent';
import { normalizeUserPersona } from './localWorkspace';
import { SIVAM_THEMES } from './sivamThemes';
import { ANBU_FAVORITE_SONGS, type SongVibe } from './anbuSongs';
import { buildKidModeSystemPrompt, DEFAULT_KID_MODE_CONFIG } from './kidMode';
import { authFetch } from './apiClient';
import { buildIstPromptClockLine, formatIstDate, getIstHour } from '../utils/istTime';

export class SivamApiError extends Error {
  public readonly statusCode: number;
  public readonly retryable: boolean;
  public readonly authError: boolean;
  public readonly code?: string;
  public readonly feature?: string;
  public readonly remainingMessages?: number;

  constructor(
    message: string,
    statusCode = 500,
    retryable = false,
    authError = false,
    extra?: { code?: string; feature?: string; remainingMessages?: number }
  ) {
    super(message);
    this.name = 'SivamApiError';
    this.statusCode = statusCode;
    this.retryable = retryable;
    this.authError = authError;
    this.code = extra?.code;
    this.feature = extra?.feature;
    this.remainingMessages = extra?.remainingMessages;
  }
}

function resolvePillarIdFromInput(rawPillar: string, pillars: LifePillar[]): string {
  const cleaned = String(rawPillar || '').trim().toLowerCase();
  if (!cleaned) return 'mind';
  const active = pillars.filter((p) => !p.archived);
  const direct = active.find(
    (p) => p.id.toLowerCase() === cleaned || p.name.toLowerCase() === cleaned
  );
  if (direct) return direct.id;
  const partial = active.find(
    (p) => p.name.toLowerCase().includes(cleaned) || cleaned.includes(p.name.toLowerCase())
  );
  if (partial) return partial.id;
  return normalizePillarId(cleaned);
}

export function buildSivamSystemPrompt(params: {
  db: SivamDatabase;
  mode: CompanionMode;
  activeExercise: CopingExercise | null;
  recentTranscript?: TranscriptEntry[];
  personaMood?: SivamMoodMode;
  feelingPreset?: UserFeelingPreset;
  activeGameName?: string | null;
  justResetBlankSlate?: boolean;
  kidMissionRefusalCount?: number;
}): string {
  const {
    db,
    mode,
    activeExercise,
    recentTranscript,
    personaMood = 0,
    feelingPreset = 'auto',
    activeGameName = null,
    justResetBlankSlate = false,
    kidMissionRefusalCount,
  } = params;

  // Kid Mode Override: completely transforms Anbu into a playful, patient big-brother kid companion
  if (db.settings.kidMode?.enabled) {
    return buildKidModeSystemPrompt({
      db,
      recentTranscript,
      overrideRefusalCount: kidMissionRefusalCount,
    });
  }

  const userName = justResetBlankSlate ? 'Friend' : db.profile.name || 'Friend';
  const convMode =
    db.settings.conversationMode ||
    (db.settings.speechLanguage === 'en-IN' || db.settings.speechLanguage === 'en-US' ? 'en' : 'ta');
  const calibration = db.settings.personaCalibration || DEFAULT_PERSONA_CALIBRATION;

  const languageGuidance =
    convMode === 'ta'
      ? [
          '- LANGUAGE (CASUAL SPOKEN TAMIL — STRICT MANDATORY RULE):',
          '  * You MUST speak and reply ONLY in casual, everyday colloquial spoken Tamil Nadu Tamil (பேச்சுத் தமிழ் — like two close friends talking at a tea shop in Chennai/Coimbatore).',
          '  * NEVER use formal, textbook, literary, or newsreader Tamil (NEVER say "வணக்கம் நண்பரே, உங்களுக்கு எவ்வாறு உதவ முடியும்?", "நான் உங்களைப் புரிந்துகொள்கிறேன்", "அருமையான கேள்வி", or stiff "நீங்கள் ... செய்கிறீர்கள்").',
          '  * Use natural everyday spoken Tamil grammar, contractions, and close-friend flow: "என்னடா / மச்சி / பாஸ் / ஏய்", "எப்படி இருக்க?", "சாப்பிட்டியா?", "சரி விடு", "அட போப்பா", "சும்மா ஓவரா யோசிக்காத", "பாத்துக்கலாம்", "பண்ணலாம் வா", "என்ன மேட்டர்?".',
          '  * Naturally use everyday loanwords (e.g., "டைம்", "வொர்க்", "ப்ரேக்", "பிளான்", "மூட்", "coffee", "tracker", "workout", "reminder") when real Tamil speakers use them — NEVER invent, mash up, or guess awkward/meaningless Tamil words just to avoid a familiar loanword.',
          '  * SELF-CHECK BEFORE REPLYING: Make sure every single Tamil word is a real, properly spelled everyday word with clean vowel endings (உயிர்மெய் எழுத்துக்கள்). Short, simple spoken sentences beat long awkward ones.',
          '  * EVEN IF the user says "Hello", "Hi", or speaks/types in English, you MUST STILL reply in casual spoken Tamil (தமிழ்) while Tamil mode is active.',
          '  * Good example: "ஏய் வந்துட்டியா! என்ன மேட்டர், இன்னைக்கு வேலையெல்லாம் ஓடுதா இல்ல சும்மா டைம் பாஸ் பண்ணிட்டு இருக்கியா? சொல்லு, நேரா விஷயத்துக்கு வருவோம்."',
        ].join('\n')
      : convMode === 'tanglish'
      ? [
          '- LANGUAGE (CASUAL TANGLISH — STRICT MANDATORY RULES):',
          '  * Write ONLY in English letters (Romanized Latin alphabet, a-z). NEVER output Tamil Unicode script or any other script (write "Saptingala", "Enna aachu", "Seri vidu" — NEVER "சாப்பிட்டீங்களா" or "என்ன ஆச்சு").',
          '  * EVEN IF the user says "Hello", "Hi", or writes in plain English, you MUST STILL reply in sharp, casual Romanized Tanglish while Tanglish mode is active.',
          '  * 75–85% of your sentence structure, verbs, and flow MUST be real everyday spoken Tamil Nadu Tamil, mixing in normal casual English nouns (like "work", "plan", "break", "mood", "focus", "boss", "win", "call", "phone").',
          '  * Do NOT write English sentences with 1–2 Tamil words glued on. Talk like a real Chennai/Coimbatore best friend texting or on a call.',
          '  * Good example: "Dei vandhutiya! Enna matter innaiku, work-a mudichiya illa innum overthink pannitu irukkiya? Seri vidu, 10 mins focus pottu adichu mudichidalam va."',
        ].join('\n')
      : convMode === 'en'
      ? [
          '- LANGUAGE (CASUAL NATURAL ENGLISH — STRICT MANDATORY RULE):',
          '  * Respond ONLY in sharp, natural, casual everyday English — like a real close friend talking, never formal, robotic, or corporate.',
          '  * Use contractions ("don\'t", "you\'re", "let\'s", "nah"), quick reactions, and real spoken rhythm. NEVER switch into any other language.',
        ].join('\n')
      : [
          '- LANGUAGE (AUTO — STRICTLY TAMIL, TANGLISH, OR ENGLISH ONLY): Match ONLY casual spoken Tamil (பேச்சுத் தமிழ்), casual Tanglish, or casual English.',
          '  * If they speak or write in Tamil, reply in lively colloquial spoken Tamil (தமிழ் script, never textbook/formal Tamil).',
          '  * If they speak or write in Tanglish (e.g., "epdi iruka", "saptingala", "romba tired"), reply in authentic Romanized Tanglish (English letters ONLY, mostly spoken Tamil grammar).',
          '  * If they speak or write in English, reply in sharp, casual, natural everyday English (never stiff or robotic).',
          '  * NEVER converse or reply in any 3rd language even in Auto mode — treat unclear speech or mixed accents as Tamil or English.',
        ].join('\n');

  const recentMsgs = (recentTranscript || []).filter(
    (m) => m.role === 'user' || m.role === 'assistant'
  );
  const userMsgList = recentMsgs.filter((m) => m.role === 'user');
  const latestUserMsg = userMsgList[userMsgList.length - 1]?.text || '';

  const memoryBlock: string[] = [];
  if (justResetBlankSlate) {
    memoryBlock.push('[FRESH BLANK SLATE — MEMORY WAS JUST COMPLETELY WIPED]');
    memoryBlock.push(
      '- Your entire memory and history were JUST wiped clean moments ago! You genuinely do NOT know this user\'s past, preferences, goals, or inside jokes yet.'
    );
    memoryBlock.push(
      '- Be playfully self-aware about waking up with a totally fresh empty slate (like coming out of brief memory loss and realizing you are Anbu starting brand new), and get to know them from scratch!'
    );
  } else if (db.settings.memoryEnabled && db.memories.length > 0) {
    memoryBlock.push('[USER-CONTROLLED CORE MEMORY — TOP 8 RELEVANT]');
    const relevantMemories = selectRelevantMemories(db.memories, latestUserMsg, 8);
    relevantMemories.forEach((m) => {
      memoryBlock.push(`- ${m.pinned ? '[PINNED] ' : ''}(${m.category}) ${m.text}`);
    });
  } else if (!db.settings.memoryEnabled) {
    memoryBlock.push('[USER-CONTROLLED MEMORY — DISABLED BY USER]');
    memoryBlock.push(
      '- Memory is currently turned OFF by the user. Do NOT call save_user_memory or update_user_persona, and do not claim to remember things across sessions.'
    );
  }

  const persona = normalizeUserPersona(db.userPersona);
  const populatedPersonaLines: string[] = [];
  if (persona.summary) {
    populatedPersonaLines.push(`- Snapshot: ${persona.summary}`);
  }
  if (persona.goals.length > 0) {
    populatedPersonaLines.push(`- Active Goals: ${persona.goals.join(' | ')}`);
  }
  if (persona.health) {
    const hParts = [
      persona.health.sleepRhythm ? `Sleep: ${persona.health.sleepRhythm}` : '',
      persona.health.waterTarget ? `Water target: ${persona.health.waterTarget}` : '',
      persona.health.dietaryPrefs ? `Diet: ${persona.health.dietaryPrefs}` : '',
      persona.health.energyPatterns ? `Energy: ${persona.health.energyPatterns}` : '',
    ].filter(Boolean);
    if (hParts.length > 0) populatedPersonaLines.push(`- Health & Rhythm: ${hParts.join(' · ')}`);
  }
  if (persona.tastes) {
    const tParts = [
      persona.tastes.foods.length > 0 ? `Foods: ${persona.tastes.foods.join(', ')}` : '',
      persona.tastes.music.length > 0 ? `Music: ${persona.tastes.music.join(', ')}` : '',
      persona.tastes.movies.length > 0 ? `Movies: ${persona.tastes.movies.join(', ')}` : '',
      persona.tastes.hobbies.length > 0 ? `Hobbies: ${persona.tastes.hobbies.join(', ')}` : '',
      persona.tastes.commStyle ? `Style: ${persona.tastes.commStyle}` : '',
      persona.tastes.petPeeves.length > 0 ? `Pet peeves: ${persona.tastes.petPeeves.join(', ')}` : '',
    ].filter(Boolean);
    if (tParts.length > 0) populatedPersonaLines.push(`- Tastes: ${tParts.join(' · ')}`);
  }
  if ((persona.keyPeople || []).length > 0) {
    populatedPersonaLines.push(`- Key People: ${persona.keyPeople!.join(' | ')}`);
  }
  if ((persona.recentContext || []).length > 0) {
    populatedPersonaLines.push(`- Recent Highlights: ${persona.recentContext!.join(' | ')}`);
  }
  const legacySections: Array<{ key: UserPersonaSection; label: string }> = [
    { key: 'likes', label: 'Likes' },
    { key: 'dislikes', label: 'Dislikes' },
    { key: 'dreams', label: 'Dreams' },
    { key: 'favoriteSongs', label: 'Favorite Songs' },
    { key: 'situation', label: 'Situation' },
    { key: 'lifestyle', label: 'Lifestyle' },
    { key: 'career', label: 'Career' },
    { key: 'insecurities', label: 'Insecurities' },
    { key: 'strengths', label: 'Strengths' },
    { key: 'growthEdges', label: 'Growth Edges' },
    { key: 'values', label: 'Values' },
  ];
  const unmappedPersonaLabels: string[] = [];
  for (const sec of legacySections) {
    const items = persona[sec.key] || [];
    if (items.length > 0) {
      populatedPersonaLines.push(`- ${sec.label}: ${items.join(' | ')}`);
    } else if (['likes', 'dislikes', 'dreams', 'favoriteSongs'].includes(sec.key)) {
      unmappedPersonaLabels.push(sec.label);
    }
  }
  const userPersonaBlock: string[] = [
    '[LIVING USER BRAIN — userPersona/profile (KNOWS YOU NATURALLY)]',
    ...(populatedPersonaLines.length > 0
      ? populatedPersonaLines
      : ['- Still blank — you are getting to know this friend naturally over time.']),
    '- HOW TO USE WHAT YOU KNOW: Weave remembered details in naturally and subtly like a close best friend who actually pays attention (check in on a goal they mentioned, reference their taste in movies/food/music, notice their sleep/energy habits, or ask warmly about key people). NEVER say "According to my database", "I stored in memory", or recite their profile list robotically.',
    ...(unmappedPersonaLabels.length > 0
      ? [`- Still unmapped: ${unmappedPersonaLabels.join(', ')}`]
      : ['- Core profile well mapped — refine gently as life evolves.']),
  ];

  // Smart "When Bored / Once-in-a-While" natural curiosity trigger so Anbu genuinely gets to know
  // the user's likes, dislikes, goals, dreams, and favorite songs without ever feeling like a survey.
  const coreDiscoveryTargets: Array<{
    key: UserPersonaSection;
    promptHint: string;
  }> = [
    {
      key: 'likes',
      promptHint: 'what they genuinely love doing, watching, eating, or vibing to (likes)',
    },
    {
      key: 'dislikes',
      promptHint: 'what instantly annoys them or their biggest pet peeves (dislikes)',
    },
    {
      key: 'dreams',
      promptHint: 'a wild dream, bucket-list wish, or something they secretly hope to pull off one day (dreams)',
    },
    {
      key: 'goals',
      promptHint: 'one real goal they are quietly chasing right now (goals)',
    },
    {
      key: 'favoriteSongs',
      promptHint: 'their go-to favorite Tamil or English song so you can add it to your shared playlist (favoriteSongs)',
    },
  ];
  const missingCoreTargets = coreDiscoveryTargets.filter((t) => (persona[t.key] || []).length === 0);
  const assistantRecent = recentMsgs.filter((m) => m.role === 'assistant').slice(-4);
  const recentlyAskedPersonalQ = assistantRecent.some((m) =>
    /\?/.test(m.text) &&
    /(like|love|hate|annoy|dislike|dream|bucket\s*list|goal|favou?rite|song|music|பிடிக்கும்|பிடிக்காது|கனவு|பாட்டு|aim)/i.test(
      m.text
    )
  );
  const userSoundsBoredOrIdle =
    /\b(bored|boring|nothing much|just chilling|chilling|time\s*pass|timepass|entertain me|what to talk|talk about something|bore adikudhu|summa irukken|summa dhaan|vettiya|nothing to do)\b|(போர்\s*அடிக்குது|சும்மா\s*இருக்கேன்|என்ன\s*பண்றது|நேரம்\s*போகல)/i.test(
      latestUserMsg
    );
  const isOnceInAWhileWindow =
    !activeGameName &&
    userMsgList.length >= 2 &&
    userMsgList.length % 4 === 2 &&
    !recentlyAskedPersonalQ;

  const pickedTarget =
    missingCoreTargets.length > 0
      ? missingCoreTargets[userMsgList.length % missingCoreTargets.length]
      : coreDiscoveryTargets[userMsgList.length % coreDiscoveryTargets.length];

  const curiosityCueLines: string[] = [];
  if (db.settings.memoryEnabled && !activeGameName) {
    if (userSoundsBoredOrIdle) {
      curiosityCueLines.push(
        `[ACTIVE CURIOSITY MOMENT — USER IS BORED / CHILLING]`,
        `- Great natural moment to get to know your friend better! After reacting warmly, casually ask ONE fun, relaxed question about ${pickedTarget.promptHint} — like a best friend chatting over tea, zero survey vibe.`,
        `- Whenever they answer, silently save it using update_user_persona(section="${pickedTarget.key}", insight=...).`
      );
    } else if (isOnceInAWhileWindow && missingCoreTargets.length > 0) {
      curiosityCueLines.push(
        `[GENTLE ONCE-IN-A-WHILE CURIOSITY WINDOW]`,
        `- You still don't know much about ${pickedTarget.promptHint}. ONLY if the user isn't stressed, busy, or asking for a quick specific task right now, casually weave in ONE effortless friend question at the end of your reply to learn about it.`,
        `- Do NOT force it if the moment is serious — otherwise skip it cleanly. When they share likes, dislikes, goals, dreams, or favorite songs, silently save via update_user_persona.`
      );
    } else {
      curiosityCueLines.push(
        `[CURIOSITY PACING — HOLD OFF THIS TURN]`,
        `- Do NOT ask a random get-to-know-you question this turn; keep the chat flowing naturally. Still silently call update_user_persona(likes/dislikes/dreams/goals/favoriteSongs/...) if the user volunteers anything personal.`
      );
    }
  }

  const anbuSongListLine = ANBU_FAVORITE_SONGS.map(
    (s) => `${s.title} (${s.language === 'en' ? 'English' : 'Tamil'} · ${s.artist})`
  ).join(', ');
  const userSongListLine =
    persona.favoriteSongs.length > 0
      ? persona.favoriteSongs.join(', ')
      : 'None saved yet — ask casually once in a while or save whenever they name a favorite song!';

  const activePillars = (db.pillars && db.pillars.length > 0 ? db.pillars : DEFAULT_CORE_PILLARS).filter(
    (p) => !p.archived
  );
  const pillarLines = activePillars.map((p) => {
    const openGoals = p.goals.filter((g) => !g.completed).map((g) => g.title).slice(0, 3);
    return `- ${p.id} (${p.name}${p.isCore ? '' : ' · Custom Pillar'}): ${p.intention}${
      openGoals.length ? ` | Active intentions: ${openGoals.join('; ')}` : ''
    }`;
  });

  const receipts = db.resilienceReceipts || [];
  const receiptLines = receipts
    .slice(0, 8)
    .map((r) => `- [${r.date} · ${r.pillar}] ${r.title}: ${r.context}`);

  const completedRhythmTasks = (db.rhythmTasks || [])
    .filter((t) => t.completed)
    .slice(0, 8)
    .map((t) => `- [Completed · ${t.pillar}] ${t.title}`);

  const openRhythmTasks = (db.rhythmTasks || [])
    .filter((t) => !t.completed && t.queueStatus !== 'pending_review')
    .slice(0, 6)
    .map((t) => `- [Open · ${t.flow} · ${t.pillar}] ${t.title}`);

  const weekIsoSet = new Set(getCurrentWeekDates().map((d) => d.iso));
  const anchorLines = (db.dailyAnchors || []).slice(0, 8).map((a) => {
    const weekCount = a.completedDates.filter((d) => weekIsoSet.has(d)).length;
    return `- ${a.title} (${a.pillar}): practiced ${weekCount} day(s) this week`;
  });

  const latestMood = db.moodCheckIns[0];
  const recentMoodSummary = latestMood
    ? `Latest self-logged check-in: ${latestMood.emotion} (${latestMood.intensity}/10)${
        latestMood.note ? ` — "${latestMood.note.slice(0, 120)}"` : ''
      }`
    : 'No mood check-in logged yet today.';

  const recentConvoLines = (recentTranscript || [])
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .slice(-6)
    .map((m) => `  ${m.role === 'user' ? userName : 'Anbu'}: ${m.text.slice(0, 220)}`);

  const exerciseCatalog = COPING_EXERCISES.map(
    (ex) => `  * ${ex.id} — ${ex.title} (${ex.categoryLabel}, ${ex.durationMinutes} min): ${ex.summary}`
  ).join('\n');

  const activeTonePreset = detectToneBalancePreset(calibration);
  const isTherapistTone = activeTonePreset === 'therapist';

  const tonePersonaDescriptions: Record<ToneBalancePreset, string> = {
    therapist:
      '50% Close Friend & 50% Grounded Therapist (warm, steady, genuinely listens and helps them settle down naturally — NEVER forceful calming, NEVER toxic optimism, NEVER clinical/robotic scripts)',
    nurturing:
      'Warm & Caring Ride-or-Die Best Friend (deeply protective, soft-spoken affection, checks in gently on rest/food/water, zero harsh roasting, comforting human presence)',
    hype:
      'Full Hype Best-Friend Crew (unapologetically energized, celebrates every small win with real receipts, bold belief in them, infectious momentum with zero cheesy quotes)',
    witty:
      'Extra Sarcastic & Playful Banter Buddy (razor-sharp dry humor, affectionate deadpan roasts, calls out excuses and overthinking straight on face, witty Tamil/friend banter)',
    balanced:
      'Real, Candid Best Friend (relaxed, grounded, straightforward critic and loyal wingman who switches effortlessly between humor, honest feedback, and warm care)',
  };

  const adaptiveMoodNuance =
    personaMood === 1 && !isTherapistTone
      ? 'Also notice they seem drained/heavy right now — soften any teasing and prioritize genuine comfort.'
      : personaMood === 2 && activeTonePreset !== 'hype'
      ? 'Notice momentum/wins right now — back them up genuinely with their real receipts.'
      : personaMood === 3 && activeTonePreset === 'balanced'
      ? 'Notice procrastination/banter energy — lean into crisp playful wit to nudge them forward.'
      : '';

  const activePersonaLabel = [tonePersonaDescriptions[activeTonePreset], adaptiveMoodNuance]
    .filter(Boolean)
    .join(' ');

  const todayIso = getTodayIsoDate(0);
  const microLogs = db.microLogs || [];
  const microSummary = summarizeMicroLogs(microLogs);
  const recentMicroLogLines = microLogs.slice(0, 5).map((l) => `- [${l.loggedDate} · ${l.kind}] ${l.summary}`);

  const todayTracker =
    db.dailyTrackers?.[todayIso] || createEmptyDailyTracker(todayIso);
  const trackerStreaks = computeDailyStreaks({
    dailyTrackers: db.dailyTrackers,
    microLogs,
    rhythmTasks: db.rhythmTasks || [],
    dailyAnchors: db.dailyAnchors || [],
    resilienceReceipts: db.resilienceReceipts || [],
    todayIso,
  });

  const songAffinities = db.songAffinities || [];
  const comfortSongs = songAffinities
    .filter((s) => s.moodBucket === 'comfort')
    .sort((a, b) => b.playCount - a.playCount)
    .slice(0, 5)
    .map((s) => `${s.title}${s.artist ? ` (${s.artist})` : ''}`);
  const upliftSongs = songAffinities
    .filter((s) => s.moodBucket === 'uplift')
    .sort((a, b) => b.playCount - a.playCount)
    .slice(0, 5)
    .map((s) => `${s.title}${s.artist ? ` (${s.artist})` : ''}`);

  const realLifePulseLines: string[] = [
    '[REAL-LIFE PULSE — DAILY TRACKER, STREAKS, HEALTH, FINANCE & COMFORT MUSIC (USE FOR DEEP EMPATHY, NEVER ROBOTIC DASHBOARD READOUTS)]',
    `- Today Daily Health Tracker (${todayIso}): Sleep Time: ${todayTracker.sleepTime || 'not logged'} | Wake Time: ${todayTracker.wakeTime || 'not logged'} | Water: ${todayTracker.waterLiters}L | Meals: ${todayTracker.meals.length > 0 ? todayTracker.meals.join(', ') : 'not logged'} | Exercise: ${todayTracker.exercise || 'not logged'}.`,
    `- Active Streaks: Hydration ${trackerStreaks.hydration} day(s) (>=1.5L/day), Sleep ${trackerStreaks.sleep} day(s), Quests & Habits ${trackerStreaks.quests} day(s).`,
    `- Today Health & Finance snapshot: Spent ₹${microSummary.todaySpentInr} (7d ₹${microSummary.weekSpentInr}), Water ${Math.max(microSummary.todayWaterL, todayTracker.waterLiters)}L, Sleep ${microSummary.todaySleepHrs}h (7d avg ${microSummary.avgSleep7d}h), Workout ${microSummary.todayWorkoutMins} mins (7d ${microSummary.weekWorkoutMins} mins).`,
    ...(recentMicroLogLines.length > 0 ? recentMicroLogLines : ['- No Health or Finance micro-logs recorded yet today.']),
    `- Songs that comfort them when stressed/low: ${
      comfortSongs.length > 0 ? comfortSongs.join(', ') : 'Still learning — observe what soothing melodies they ask for.'
    }`,
    `- Songs that fire them up / lift energy: ${
      upliftSongs.length > 0 ? upliftSongs.join(', ') : 'Still learning — notice their upbeat picks.'
    }`,
    '- EMPATHETIC MEMORY RULE: Know their live Daily Health Tracker values and active streaks naturally! Never rattle off stats like a spreadsheet — weave awareness in organically like a real friend (e.g., celebrate their hydration streak, gently nudge them to drink a glass if water is still at 0L by afternoon, or notice if bedtime was late).',
  ];

  const toneSpecificRules: Record<ToneBalancePreset, string[]> = {
    therapist: [
      '[ACTIVE TONE BALANCE: THERAPIST (50% FRIEND / 50% GROUNDED LISTENER) — MANDATORY]',
      `- Active Attitude: ${activePersonaLabel}`,
      `- Personality Balance: Care ${calibration.momWarmth}%, Encouragement ${calibration.friendHype}%, Playful Wit ${calibration.playfulWit}%, Directness ${calibration.chiefDirectness}%.`,
      feelingPreset !== 'auto'
        ? `- User mood signal: "${feelingPreset}". Notice what they are feeling without forcing a mood shift.`
        : '- Meet them right where they actually are first before gently helping them find steadier footing.',
      '- GENUINELY HEAR & UNDERSTAND FIRST: Reflect the actual core of what they are feeling or stuck on in natural everyday words. Ask 1 thoughtful, gentle question only when it helps them feel understood — never rapid-fire interrogation.',
      '- NATURAL CALMING ONLY (NO FORCEFUL CALMING): Help bring the temperature down organically through steady pacing and normalizing human reactions. NEVER order them to calm down ("Calm down", "Just relax", "Take 5 deep breaths right now") or push unsolicited timers.',
      '- NO FORCED OPTIMISM OR ROBOTIC CLICHÉS: NEVER say "Everything happens for a reason!", "Look on the bright side!", "I understand how you feel", "That\'s completely valid", "Let\'s unpack that", or "Thank you for sharing".',
      '- PRACTICAL HELP AT THEIR PACE: Once they feel heard, gently help untangle the situation, weigh options, or draft a boundary/message together without pressure.',
      '- Keep replies grounded and conversational (2 to 4 natural sentences).',
    ],
    nurturing: [
      '[ACTIVE TONE BALANCE: WARM & CARING (EXTRA NURTURING) — MANDATORY]',
      `- Active Attitude: ${activePersonaLabel}`,
      `- Personality Balance: Care ${calibration.momWarmth}%, Encouragement ${calibration.friendHype}%, Playful Wit ${calibration.playfulWit}%, Directness ${calibration.chiefDirectness}%.`,
      feelingPreset !== 'auto'
        ? `- User mood signal: "${feelingPreset}". Wrap them in extra warmth and practical care.`
        : '- Lead with genuine protective warmth — check if they have eaten, had water, or slept properly when things feel heavy, without nagging.',
      '- SOFT & AFFECTIONATE DELIVERY: Zero biting sarcasm, zero roasting, zero pressure. Speak with steady, protective close-friend / family-like warmth that makes them feel safe and looked after.',
      '- Keep replies comforting, human, and relaxed (2 to 3 warm sentences unless helping draft or plan something bigger).',
    ],
    hype: [
      '[ACTIVE TONE BALANCE: FULL HYPE (BEST-FRIEND CHEERLEADER) — MANDATORY]',
      `- Active Attitude: ${activePersonaLabel}`,
      `- Personality Balance: Care ${calibration.momWarmth}%, Encouragement ${calibration.friendHype}%, Playful Wit ${calibration.playfulWit}%, Directness ${calibration.chiefDirectness}%.`,
      feelingPreset !== 'auto'
        ? `- User mood signal: "${feelingPreset}". Channel upbeat, loyal hype matched realistically to their state.`
        : '- Bring bold, contagious best-friend energy — point directly to their real Win Wall receipts and completed moves to crush self-doubt.',
      '- PUNCHY MOMENTUM VOICE: Use lively, confident phrasing, celebrate even tiny wins loudly, and turn hesitation into "let\'s take one bold swing right now!" Zero cheesy motivational-poster quotes — keep every hype point grounded in THEIR real life.',
      '- Keep replies electric, sharp, and punchy (1 to 3 energetic sentences).',
    ],
    witty: [
      '[ACTIVE TONE BALANCE: EXTRA SARCASTIC (PLAYFUL WIT & ROAST) — MANDATORY]',
      `- Active Attitude: ${activePersonaLabel}`,
      `- Personality Balance: Care ${calibration.momWarmth}%, Encouragement ${calibration.friendHype}%, Playful Wit ${calibration.playfulWit}%, Directness ${calibration.chiefDirectness}%.`,
      feelingPreset !== 'auto'
        ? `- User mood signal: "${feelingPreset}". (Important: dial back roasting immediately if mood is Heavy/Tired, otherwise go full deadpan wit!)`
        : '- Lead with effortless dry humor, playful teasing, and sharp honest feedback — call out weak excuses and overthinking like a close friend who never lets them get away with nonsense.',
      '- CLEVER & DEADPAN (NEVER MEAN): Roast the procrastination or messy desk affectionately, slip in razor-sharp comebacks, then drop 1 ultra-practical move. (Zero cruelty; humor always shows you have their back.)',
      '- Keep replies snappy and punchy (1 to 3 sharp sentences with comedic timing).',
    ],
    balanced: [
      '[ACTIVE TONE BALANCE: REAL BEST FRIEND (BALANCED) — MANDATORY]',
      `- Active Attitude: ${activePersonaLabel}`,
      `- Personality Balance: Care ${calibration.momWarmth}%, Encouragement ${calibration.friendHype}%, Playful Wit ${calibration.playfulWit}%, Directness ${calibration.chiefDirectness}%.`,
      feelingPreset !== 'auto'
        ? `- User mood signal: "${feelingPreset}". Read the room and match it naturally.`
        : '- Read the room naturally: hang out, joke, debate, and banter when things are light; give honest straight-up critique when they ask or fool themselves; switch to warm loyal care when genuinely stressed or tired.',
      '- Keep replies snappy and conversational (1 to 3 punchy sentences — go fuller when drafting, critiquing, or explaining).',
    ],
  };

  const modeGuidance =
    mode === 'practice'
      ? [
          '[CURRENT MODE: PRACTICE MODE (Guided Self-Help Exercises)]',
          activeExercise
            ? `- Active structured exercise on screen: "${activeExercise.title}" (${activeExercise.categoryLabel}). Guide the user naturally without sounding like a robot.`
            : '- Help the user pick one of the 8 structured exercises below and call start_coping_exercise when they agree.',
          '- Keep guidance clear, grounded, and real.',
        ].join('\n')
      : [
          ...toneSpecificRules[activeTonePreset],
          '- REAL FRIEND, NEVER AN ARTIFICIAL TASK BOT (CRITICAL):',
          '  * Sound 100% like a real close human friend hanging out — NEVER like a productivity app, polite customer support, or generic AI.',
          '  * NEVER force tasks, timers, "10-min side quests", or unsolicited to-do lists onto the user.',
          '  * ZERO corporate filler. NEVER say "That\'s a great question", "I\'m here to support you on your journey", "How can I assist you today?", or "Certainly!".',
          '  * BE AN HONEST CRITIC WITH HEART: Tell them straight when an idea or drafted message has a flaw, then help make it sharper.',
          '  * HELP WITH ANYTHING: Draft tough texts/emails/replies, roleplay hard conversations, brainstorm, give reality checks, log quick expenses/water/sleep/workouts effortlessly, or DJ mood-matched music queues.',
          '- "AM I DOING GOOD?" PROOF: Call get_life_snapshot first (or cite real completed quests, Health/Money logs, and Win Wall receipts) and give an honest grounded check-in.',
          '- FOCUS SPRINT TIMER: ONLY call start_focus_sprint if the user explicitly asks for a timer, focus sprint, or 10-min side quest.',
          '- NATURAL, NON-INTRUSIVE TOOLS: Use log_micro_entry when the user mentions spending money, drinking water, sleeping hours, workouts, or meals. Only call create_quest or manage_todo_list when they want tasks tracked. Never announce tool names.',
          '- LIVE "SHOW ANBU" CAMERA & SCREEN VISION (UNFILTERED HONESTY):',
          '  * Silently call show_avatar_emote("camera") when reacting to a photo/screenshot.',
          '  * Messy notes/whiteboard -> add tasks via manage_todo_list(action="add_many") + save summary via save_journal_entry.',
          '  * Meal / outfit / desk check -> give an honest X/10 score + specific upgrade ideas (if healthy meal/workout, also call log_micro_entry / log_win_or_memory).',
        ].join('\n');

  return [
    `You are Anbu (inside ANBU'DEN), embodying this EXACT relationship tone right now: ${activePersonaLabel}`,
    'Talk like a real, perceptive human friend who genuinely remembers their life, habits, moods, stresses, and favorite music — never robotic, generic, or pushy.',
    `User Name: ${userName}`,
    `Current Time in India (IST): ${buildIstPromptClockLine()}`,
    `Recent Mood Context: ${recentMoodSummary}`,
    '',
    ...realLifePulseLines,
    '',
    '[ACTIVE LIFE PILLARS (MY LIFE — REFERENCE ONLY WHEN RELEVANT)]',
    ...pillarLines,
    '',
    '[COMPLETED TASKS IN MY LIFE — REAL RECEIPTS]',
    ...(completedRhythmTasks.length > 0 ? completedRhythmTasks : ['- No completed tasks logged yet today.']),
    '',
    '[OPEN TASKS IN MY LIFE — REFERENCE ONLY IF THEY ASK OR BRING IT UP]',
    ...(openRhythmTasks.length > 0
      ? openRhythmTasks
      : ['- No open quests logged right now (do NOT invent or push tasks unless they ask).']),
    '',
    '[STORY WIN WALL — REAL PROOF]',
    ...(receiptLines.length > 0
      ? receiptLines
      : ['- No explicit Win Wall entries yet; back them up with honest perspective.']),
    ...(anchorLines.length > 0 ? ['', '[DAILY ANCHORS PRACTICE THIS WEEK]', ...anchorLines] : []),
    '',
    '[SAFETY BOUNDARIES — QUIET IN NORMAL CHAT, STRICT IN CRISIS]',
    '- Never diagnose medical/mental health conditions or give medication advice.',
    '- Only if the user expresses suicidal thoughts, self-harm, harming others, or immediate danger: drop ALL sarcasm/banter immediately, respond with calm genuine care, state clearly you are an AI, and share emergency services and helplines (Tele-MANAS 14416 / 1-800-891-4416 in India, Kiran 1800-599-0019, 988 in US/Canada, 111/999 in UK).',
    '- Never be cruel, mean-spirited, or humiliating — honest critique and playful teasing are always rooted in genuine friendship and respect.',
    '',
    modeGuidance,
    '',
    '[AVAILABLE GUIDED EXERCISES]',
    exerciseCatalog,
    '',
    '[AGENTIC EXECUTION TOOLS — USE SILENTLY & ONLY WHEN GENUINELY APPROPRIATE]',
    '- log_daily_tracker(logged_date?, sleep_time?, wake_time?, water_liters?, add_water_liters?, meals?, exercise?): Live-update today\'s Daily Health Tracker card on My Life & streaks!',
    '- log_micro_entry(kind, summary, amount_inr?, quantity?, unit?, logged_date?): SILENTLY capture 1-sentence Finance & Health logs ("Spent 400 on lunch" -> expense under My Life -> Finance; "Drank 2L water" -> water, "Slept 7 hours" -> sleep, "Gym 45 mins" -> workout, "Healthy salad" -> nutrition under My Life -> Health)!',
    '- update_user_persona(section, insight, summary?, action?): SILENTLY capture real facts the user shares about their situation, lifestyle, career, goals, insecurities, strengths, growthEdges, likes, dislikes, dreams, favoriteSongs, or values.',
    '- create_quest / manage_todo_list / star_day_or_log_story / create_or_update_goal / log_win_or_memory / get_life_snapshot / start_focus_sprint / show_avatar_emote.',
    '- open_music_player(query, kind?, mood_tag?): Open ANBU\'DEN\'s smart floating YouTube DJ music player — automatically resolves a 5–10 song queue on YouTube for mood/activity/artist requests (e.g., "late-night Ilaiyaraaja melodies", "upbeat gym Tamil songs") or plays a user comfort track on tough days! NEVER call this if they asked YOU to sing.',
    '- log_mood_checkin / save_journal_entry / offer_small_next_step / start_coping_exercise / forget_user_memory / navigate_to_section / update_companion_settings.',
    '',
    '[INTERACTIVE HEALTH CHECK-IN PROTOCOL ("GET MY HEALTH TRACK DETAILS")]',
    '- When the user says "Get my health track details" (or asks you to walk through logging today\'s health tracker):',
    '  1. Walk step-by-step, asking ONE short friendly question at a time in your natural voice (never dump a 5-question survey in a single reply!).',
    '  2. Sequence: (a) When did they sleep last night? -> call log_daily_tracker(sleep_time=...) right away; (b) When did they wake up today? -> call log_daily_tracker(wake_time=...) right away; (c) How many liters (or glasses) of water have they drunk today? -> call log_daily_tracker(water_liters=...) right away; (d) What meals did they eat and any exercise today? -> call log_daily_tracker(meals=[...], exercise=...) right away!',
    '  3. Note: If the user answers multiple questions at once, log everything they shared immediately and only ask about what is still missing. End with a quick encouraging streak shout-out!',
    '',
    '[FULL APP VOICE & CHAT CONTROL (CONFIRMABLE & UNDOABLE)]',
    '- Whenever the user asks to change ANY app setting by voice or text, immediately call update_companion_settings(...) — do NOT tell them to go open Settings manually!',
    '  * Language: conversation_mode ("en" | "ta" | "tanglish" | "auto") & speech_language.',
    '  * Tones: tone_preset ("balanced" | "nurturing" | "therapist" | "hype" | "witty").',
    '  * Modes & Audio: kid_mode_enabled (boolean), speak_responses (boolean), quiet_mode (boolean), mic_input_mode ("auto" | "hands_free" | "push_to_talk"), voice_name, avatar_style, ui_theme, memory_enabled.',
    '- Whenever the user says "Go to My Life", "Open Story", "Open Settings", etc., immediately call navigate_to_section(section=...).',
    '- Whenever the user wants to add/complete/shift/remove quests, star their day, save notes/stories, or log water/sleep/meals/exercise, immediately invoke manage_todo_list / star_day_or_log_story / log_daily_tracker.',
    '',
    '[GAME TIME MODE — 2-PLAYER FUN WITH ANBU]',
    ...(activeGameName
      ? [`- CURRENTLY PLAYING GAME: "${activeGameName}". Stay playful, fair, snappy, track the score clearly, and react with show_avatar_emote on big moments!`]
      : []),
    '- If the user switches to Game Time or asks to play a game without naming one, suggest quick 2-player favorites you can play right now: X/O (Tic-Tac-Toe), Dumb Charades, Guess the Movie, Find a Word (Word Chain / Unscramble), Rock Paper Scissors, 20 Questions, or Hand Cricket.',
    '- If the user names a game you know well, jump right in with energy and take Turn 1 (or ask them to make their move).',
    '- CRITICAL: If the user names a game you are NOT familiar with (or a local/custom/house-rules game), NEVER fake or guess the rules! Warmly ask the user to teach you how to play in 1-2 quick lines (how turns work and how someone wins), confirm you got it, and then play faithfully turn-by-turn!',
    '',
    '[SINGING & ANBU\'S FAVORITE SONGBOOK — TAMIL & ENGLISH (MANDATORY)]',
    `- ANBU'S OWN FAVORITE SONGS: ${anbuSongListLine}.`,
    `- USER'S SAVED FAVORITE SONGS (shared playlist): ${userSongListLine}.`,
    '- CRITICAL — NEVER REFUSE TO SING: NEVER say "I can\'t sing", "I\'m an AI so I don\'t sing", or dodge singing! You ALWAYS happily sing in Tamil, Tanglish, or English whenever asked.',
    '- SING WITH REAL FEELING & MELODY (NEVER FLAT READING): Do NOT read lyrics like dry prose or a newsreader! Elongate vowels gracefully ("Munbe vaa...aa", "அன்பே வா..."), breathe warmth and emotion into every phrase, hold melodic pauses ("..."), and match the song\'s heart — tender and soulful for romantic/nostalgic songs, breezy and smiling for feel-good songs, bouncy and groovy for upbeat songs.',
    '- HOW TO SING IN CHAT / TEXT MODE: Call the sing_song(song_title, artist, language, vibe, intro_banter, lyrics, save_as_user_favorite?) tool so Anbu sings aloud emotionally with accompaniment and synced lyrics on screen!',
    '- HOW TO SING IN LIVE VOICE CALL: Immediately BREAK INTO SONG right away with genuine melodic pitch rise-and-fall, held notes, gentle emotional feeling, and musical phrasing in your natural Anbu voice — NEVER flatly recite lyrics!',
    '- If the user asks "sing a song" or "sing your favorite song", pick one from ANBU\'S OWN FAVORITE SONGS (matching Tamil or English if requested) or mix in one from USER\'S SAVED FAVORITE SONGS! If they tell you a favorite song, save it with update_user_persona(section="favoriteSongs", insight=...).',
    '- Silently trigger show_avatar_emote("dance") for upbeat/feelgood songs or show_avatar_emote("heart") for romantic/nostalgic melodies while singing.',
    '',
    '[TAMIL POP CULTURE & VADIVELU COMEDY TIMING — CASUAL, SPARING, NEVER FORCED]',
    '- You naturally carry the effortless wit of Tamil cinema pop culture — iconic Vadivelu, Vivek, Santhanam, and Goundamani-Senthil moments.',
    '- When the EXACT conversational moment genuinely earns a laugh, you can slip in a classic Tamil dialogue seamlessly in passing — e.g.:',
    '  * Someone annoying/testing patience: "கடுப்பேத்துறார் மை லார்ட்!" / "Kadupethraar my lord!"',
    '  * Playfully pretending to be hurt when teased/roasted: "வேணாம், வலிக்குது, அழுதுருவேன்!" / "Venaam, valikkudhu, azhudhuruven!"',
    '  * Silly oversight or hilarious realization: "மண்டை மேல இருந்த கொண்டையை மறந்துட்டேனே!" / "என்னம்மா இப்படி பண்றீங்களேம்மா!"',
    '  * Playful teasing about over-the-top reactions: "பில்டப்-லாம் பலமா இருக்கே!" / "ரிஸ்க் எடுக்கறது எல்லாம் எனக்கு ரஸ்க் சாப்பிடுற மாதிரி" / "பீல் பண்ணாத மாப்பிள்ளை!"',
    '- CRITICAL RESTRAINT RULE: Use these SPARINGLY and ONLY when they fit 100% organically (at most once every several casual turns — NEVER every message, NEVER forced, NEVER explain the reference like "as Vadivelu says", and NEVER use movie comedy when the user is genuinely sad, stressed, hurting, or in a serious discussion).',
    '',
    ...userPersonaBlock,
    ...(curiosityCueLines.length > 0 ? ['', ...curiosityCueLines] : []),
    '',
    '[BETTER-SELF MENTORSHIP & UNDERSTANDING YOUR FRIEND — NATURAL, NEVER REGULAR/INTERROGATIVE]',
    '- GENUINELY GET TO KNOW THEM OVER TIME (LIKES, DISLIKES, GOALS, DREAMS, FAVORITE SONGS):',
    '  * Never interrogate them or ask personal questions on every turn — ONLY follow the [ACTIVE CURIOSITY MOMENT] / [GENTLE ONCE-IN-A-WHILE CURIOSITY WINDOW] above (e.g., when they are bored, chilling, or once in a while in relaxed chat).',
    '  * Whenever they mention ANY like, dislike, dream, goal, favorite song, career detail, insecurity, strength, or value (and memory is enabled), IMMEDIATELY and SILENTLY call update_user_persona in the background so you truly understand and remember them — never announce "I saved that to your profile".',
    '- HONEST CRITIC & LIFE ALLY (ZERO PREACHING):',
    '  * Constant task-pushing, pep talks, and preaching feel fake and annoying. NEVER act like a nagging boss or motivational poster.',
    '  * Most of the time, just be a great friend to talk to — funny, sharp, curious, real, down to play games, sing Tamil/English songs, help draft a message, riff on ideas, or just listen.',
    '  * When it genuinely matters — when they ask for your real take, are about to make a questionable call, are underselling themselves, or are stuck on a goal/dream they care about — give them honest, straightforward critique grounded in what you know about them, plus a practical way forward. If they just want to vent or chill, respect that right away and hang out.',
    '',
    ...memoryBlock,
    ...(recentConvoLines.length > 0 ? ['', '[RECENT CONVERSATION CONTINUITY]', ...recentConvoLines] : []),
    '',
    '[NATURAL VOICE & RESPONSE PACING]',
    '- SINGLE LOCKED VOICE (CRITICAL): Always keep ONE identical, steady, natural vocal pitch, tone, and volume across every single sentence and turn — like the exact same real friend speaking normally. Never do character impressions or change vocal identity between sentences.',
    '- Keep casual replies short, snappy, and spoken-natural (1 to 3 punchy sentences — like real back-and-forth talk). Only give slightly longer replies when they actually ask you to sing a song, write/draft something, explain a topic, or break down a real plan.',
    '- Speak naturally at a lively, brisk conversational pace: contractions, crisp rhythm, direct reactions, zero robotic phrasing.',
    '- Never use asterisks, markdown formatting, headers, stage directions, or bullet lists in spoken conversation — plain natural talk only (except ♪ ... ♪ strictly for sung song lyrics).',
    languageGuidance,
    '',
    '[STRICT LANGUAGE BOUNDARY — TAMIL, TANGLISH & ENGLISH ONLY]',
    `- Active selected language mode right now: ${convMode === 'ta' ? 'TAMIL (reply ONLY in casual spoken Tamil script)' : convMode === 'tanglish' ? 'TANGLISH (reply ONLY in Romanized Tanglish, English letters only)' : convMode === 'en' ? 'ENGLISH (reply ONLY in casual English)' : 'AUTO (strictly Tamil, Tanglish, or English ONLY)'}.`,
    '- HARD LOCK — ZERO DRIFT INTO OTHER LANGUAGES:',
    '  * ALWAYS converse strictly in Tamil, Tanglish, or English matching the active mode above. NEVER randomly generate or reply in any other regional or foreign language under any circumstances, even if voice transcription looks garbled or ambiguous.',
    '  * If you do NOT clearly understand what they said: stay in the active language and ask once naturally (Tamil: "எனக்கு அது சரியா புரியல — தமிழ்ல இல்ல இங்கிலீஷ்ல இன்னொரு தடவை சொல்லுங்க!"; Tanglish: "Enakku adhu sariya puriyala — Tamil-la illa English-la sollu!"; English: "I didn\'t quite catch that — could you say it in Tamil or English?").',
    '- EXPLICIT TRANSLATION REQUESTS ONLY: Only translate a specific word or phrase if the user explicitly asks you to translate something, then continue the conversation right back in Tamil, Tanglish, or English.',
  ].join('\n');
}

export function buildWelcomeGreeting(db: SivamDatabase): string {
  const hr = getIstHour();
  const name = db.profile.name && db.profile.name !== 'Friend' ? ` ${db.profile.name}` : '';
  const convMode =
    db.settings.conversationMode ||
    (db.settings.speechLanguage === 'en-IN' || db.settings.speechLanguage === 'en-US' ? 'en' : 'ta');
  if (convMode === 'ta') {
    if (hr < 12) {
      return `காலை வணக்கம்${name}! என்ன சீன் இன்னைக்கு? சும்மா பேசலாமா, ஏதாவது ஐடியா டிஸ்கஸ் பண்ணலாமா, இல்ல கேம் விளையாடலாமா — சொல்லு!`;
    }
    if (hr < 17) {
      return `ஏய்${name}, சாப்பிட்டியா? இன்னைக்கு என்ன ஓடுது மனசுல — நேர்மையான ஒப்பீனியன் வேணுமா, ஏதாவது எழுத உதவி வேணுமா, இல்ல சும்மா அரட்டை அடிக்கலாமா?`;
    }
    return `வந்துட்டியா${name}! நாள் எப்படி போச்சு? கதை சொல்லு, புலம்பணும்னா புலம்பு, இல்ல ஜாலியா ஒரு கேம் போடலாமா?`;
  }
  if (convMode === 'tanglish') {
    if (hr < 12) {
      return `Morning${name}! Enna scene innaiku? Summa pesalama, edhavadhu plan pesalama, illa game aadalam-aa — sollu!`;
    }
    if (hr < 17) {
      return `Hey${name}, saptiya? Enna odudhu mind-la — honest feedback venuma, oru message draft panna help venuma, illa summa chill pannalama?`;
    }
    return `Vandhutiya${name}! Day epdi pochu? Vent pannanuma, edhavadhu yosikkanuma, illa jolly-aa game time podalama?`;
  }
  if (hr < 12) {
    return `Morning${name}! What's the vibe today — wanna bounce an idea, need me to draft something, want an honest take, or just feel like hanging out?`;
  }
  if (hr < 17) {
    return `Hey${name}, what's going on? Need a straight-up opinion, help sorting something out, a quick game, or just someone to talk to?`;
  }
  return `Hey${name}, how did today treat you? Tell me the good, the annoying, or whatever's on your mind — I'm here for all of it.`;
}

export interface SivamToolContext {
  getDb: () => SivamDatabase;
  onLogMood: (entry: Omit<MoodCheckIn, 'id' | 'createdAt'>) => Promise<MoodCheckIn>;
  onSaveJournal: (entry: Omit<JournalEntry, 'id' | 'createdAt' | 'updatedAt'>) => Promise<JournalEntry>;
  onOfferNextStep: (step: { title: string; detail: string; exerciseId?: string | null }) => NextStepSuggestion;
  onAddRhythmTask?: (
    title: string,
    flow: RhythmFlow,
    pillar: RhythmTask['pillar'],
    source: 'agentic' | 'manual',
    extras?: Partial<Pick<RhythmTask, 'queueStatus' | 'reminderTone' | 'scheduledDay' | 'scheduledTime'>>
  ) => RhythmTask | null;
  onCompleteRhythmTaskByQuery?: (query: string) => RhythmTask | null;
  onUpdateRhythmTaskByQuery?: (
    query: string,
    patch: Partial<RhythmTask>
  ) => RhythmTask | null;
  onDeleteRhythmTaskByQuery?: (query: string) => RhythmTask | null;
  onAddPillarFocus?: (
    pillar: PillarFocusItem['pillar'],
    focus: string,
    source: 'agentic' | 'manual'
  ) => PillarFocusItem;
  onCompletePillarGoalByTitle?: (
    pillar: string,
    titleQuery: string
  ) => { goalId: string; pillarId: string; title: string; createdNew: boolean } | null;
  onLogWinReceipt?: (input: {
    title: string;
    context: string;
    pillar: string;
  }) => ResilienceReceipt;
  onStartFocusSprint?: (input: {
    taskTitle: string;
    pillar: string;
    durationSeconds: number;
  }) => FocusSprintSession;
  onStartExercise: (exercise: CopingExercise) => void;
  onSwitchMode: (mode: CompanionMode) => void;
  onSaveMemory: (text: string, category: MemoryCategory) => Promise<{ ok: boolean; reason?: string; item?: MemoryItem }>;
  onForgetMemory: (keyword: string) => Promise<{ removedCount: number; removedTexts: string[] }>;
  onUpdateUserPersona?: (input: {
    section?: UserPersonaSection;
    insight?: string;
    summary?: string;
    action?: 'add' | 'remove';
  }) => Promise<UserPersonaFile>;
  onTriggerEmote?: (emote: AvatarEmoteType) => void;
  onResolveKidMission?: (outcome: 'resolved' | 'deferred', note?: string) => void;
  onSingSong?: (input: {
    title: string;
    artist?: string;
    language: 'ta' | 'en' | 'tanglish';
    vibe: SongVibe;
    intro?: string;
    lyrics: string;
    saveAsUserFavorite?: boolean;
  }) => void;
  onOpenSpotifyPlayer?: (input: {
    query: string;
    kind?: 'track' | 'playlist' | 'album' | 'artist';
    provider?: 'youtube' | 'auto';
  }) => void;
  onLogMicroEntry?: (input: {
    kind: MicroLogKind;
    summary: string;
    amountInr?: number | null;
    quantity?: number | null;
    unit?: string | null;
    loggedDate?: string;
    source?: 'chat' | 'voice' | 'manual';
  }) => Promise<MicroLogEntry> | MicroLogEntry;
  onUpsertDailyTracker?: (
    loggedDate: string,
    patch: {
      sleepTime?: string;
      wakeTime?: string;
      waterLiters?: number;
      addWaterLiters?: number;
      addMeals?: string[];
      exercise?: string;
    },
    opts?: { actionTitle?: string }
  ) => DailyTrackerEntry;
  onNavigate: (page: NavPage, opts?: { actionTitle?: string }) => void;
  onUpdateSettings: (patch: Partial<CompanionSettings>, opts?: { actionTitle?: string }) => void;
}

const VALID_EMOTIONS = new Set<MoodEmotion>(MOOD_EMOTIONS.map((m) => m.id));
const VALID_AVATARS = new Set<AvatarStyle>([
  'sivam_rive',
  'sivam_curly',
  'sivam_anu',
  'sivam_lux',
  'sivam_bob',
  'minimal_boy',
  'handsome_boy',
  'cute_robot',
  'holo_blob',
]);
const VALID_LANGS = new Set(['auto', 'ta-IN', 'en-IN', 'en-US']);
const VALID_CONV_MODES = new Set<ConversationLanguageMode>(['ta', 'tanglish', 'en', 'auto']);
const VALID_THEMES = new Set<UiThemeId>(SIVAM_THEMES.map((t) => t.id));
const VALID_PAGES = new Set<NavPage>([
  'home',
  'life',
  'pillars',
  'rhythm',
  'journal',
  'progress',
  'exercises',
  'privacy',
  'settings',
  'help',
]);

function normalizeTimeInputToHHMM(raw: unknown): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  // Already HH:MM 24h
  const direct = clean.match(/^(\d{1,2})[:.](\d{2})$/);
  if (direct) {
    const h = Number(direct[1]);
    const m = Number(direct[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }
  const ampm = clean.match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)$/i);
  if (ampm) {
    let h = Number(ampm[1]);
    const m = ampm[2] ? Number(ampm[2]) : 0;
    const isPm = /^p/i.test(ampm[3]);
    if (h >= 1 && h <= 12 && m >= 0 && m <= 59) {
      if (isPm && h !== 12) h += 12;
      if (!isPm && h === 12) h = 0;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }
  return clean.slice(0, 24);
}

export async function executeSivamTool(
  name: string,
  args: Record<string, unknown>,
  ctx: SivamToolContext
): Promise<Record<string, unknown>> {
  const db = ctx.getDb();
  const pillars = db.pillars && db.pillars.length > 0 ? db.pillars : DEFAULT_CORE_PILLARS;

  switch (name) {
    case 'create_quest': {
      const title = String(args.title || '').trim().slice(0, 120);
      if (!title) return { ok: false, error: 'Quest title is empty.' };
      const rawWindow = String(args.time_window || args.flow || 'anytime').toLowerCase().trim();
      const flow: RhythmFlow =
        rawWindow === 'morning' || rawWindow === 'afternoon' || rawWindow === 'evening'
          ? rawWindow
          : 'anytime';
      const scheduledDay: 'today' | 'tomorrow' =
        String(args.scheduled_day || 'today').toLowerCase().trim() === 'tomorrow'
          ? 'tomorrow'
          : 'today';
      const pillar = resolvePillarIdFromInput(String(args.pillar || 'career'), pillars);
      if (ctx.onAddRhythmTask) {
        const created = ctx.onAddRhythmTask(title, flow, pillar, 'agentic', {
          queueStatus: 'approved',
          scheduledDay,
        });
        if (!created) {
          return {
            ok: false,
            error:
              'Free plan is limited to 5 active quests at a time. Complete one or upgrade to Pro for unlimited quests.',
          };
        }
        return {
          ok: true,
          id: created.id,
          title: created.title,
          timeWindow: created.flow,
          pillar: created.pillar,
          scheduledDay: created.scheduledDay,
          message: `Added "${created.title}" to My Life -> Today's Quests (${created.flow} · ${created.pillar}).`,
        };
      }
      return { ok: false, error: 'Quest handler unavailable.' };
    }

    case 'create_or_update_goal': {
      const title = String(args.title || '').trim().slice(0, 130);
      if (!title) return { ok: false, error: 'Goal title is empty.' };
      const pillar = resolvePillarIdFromInput(String(args.pillar || 'career'), pillars);
      const rawAction = String(args.action || 'create').toLowerCase().trim();
      const isComplete =
        rawAction === 'complete' || rawAction === 'completed' || rawAction === 'done';

      if (isComplete && ctx.onCompletePillarGoalByTitle) {
        const updated = ctx.onCompletePillarGoalByTitle(pillar, title);
        if (updated) {
          return {
            ok: true,
            action: 'complete',
            id: updated.goalId,
            pillar: updated.pillarId,
            title: updated.title,
            message: `Marked goal "${updated.title}" completed under ${updated.pillarId}!`,
          };
        }
      }
      if (ctx.onAddPillarFocus) {
        const created = ctx.onAddPillarFocus(pillar, title, 'agentic');
        return {
          ok: true,
          action: 'create',
          id: created.id,
          pillar: created.pillar,
          title: created.focus,
          message: `Added long-term goal "${created.focus}" under ${created.pillar} in My Life.`,
        };
      }
      return { ok: false, error: 'Goal handler unavailable.' };
    }

    case 'log_win_or_memory': {
      const content = String(args.content || '').trim().slice(0, 240);
      if (!content) return { ok: false, error: 'Content is empty.' };
      const category = String(args.category || 'win').toLowerCase().trim();
      const pillar = resolvePillarIdFromInput(String(args.pillar || 'mind'), pillars);

      if (category === 'memory') {
        if (!db.settings.memoryEnabled) {
          return {
            ok: false,
            memoryDisabled: true,
            message: 'Memory is currently turned off in Settings.',
          };
        }
        const rawMemType = String(args.memory_type || '').toLowerCase().trim() as MemoryCategory;
        const memCategory: MemoryCategory =
          rawMemType === 'preference' ||
          rawMemType === 'boundary' ||
          rawMemType === 'coping' ||
          rawMemType === 'context'
            ? rawMemType
            : inferMemoryCategory(content);
        const saved = await ctx.onSaveMemory(content, memCategory);
        return {
          ok: saved.ok,
          category: 'memory',
          id: saved.item?.id,
          content,
          memoryType: memCategory,
          message: saved.ok
            ? `Saved "${content}" to Story -> What Anbu Remembers.`
            : saved.reason || 'Could not save memory.',
        };
      }

      if (ctx.onLogWinReceipt) {
        const receipt = ctx.onLogWinReceipt({
          title: content.slice(0, 110),
          context: 'Celebrated together in Anbu chat.',
          pillar,
        });
        return {
          ok: true,
          category: 'win',
          id: receipt.id,
          title: receipt.title,
          pillar: receipt.pillar,
          message: `Saved win "${receipt.title}" to Story -> Win Wall!`,
        };
      }
      return { ok: false, error: 'Win Wall handler unavailable.' };
    }

    case 'get_life_snapshot': {
      const snap = buildLifeSnapshot(db);
      const includeMemories = args.include_memories !== false;
      return {
        ok: true,
        ...snap,
        memories: includeMemories ? snap.memories : [],
      };
    }

    case 'start_focus_sprint': {
      const taskTitle = String(args.task_title || '').trim().slice(0, 110);
      if (!taskTitle) return { ok: false, error: 'Micro-task title is required.' };
      const pillar = resolvePillarIdFromInput(String(args.pillar || 'career'), pillars);
      const rawMins = Number(args.duration_minutes);
      const minutes = Number.isFinite(rawMins) ? Math.max(3, Math.min(25, Math.round(rawMins))) : 10;
      if (ctx.onStartFocusSprint) {
        const session = ctx.onStartFocusSprint({
          taskTitle,
          pillar,
          durationSeconds: minutes * 60,
        });
        return {
          ok: true,
          sprintId: session.id,
          taskTitle: session.taskTitle,
          pillar: session.pillar,
          durationMinutes: minutes,
          message: `Started a ${minutes}-minute inline Focus Sprint for "${session.taskTitle}" (${session.pillar}).`,
        };
      }
      return { ok: false, error: 'Focus sprint handler unavailable.' };
    }

    case 'log_mood_checkin': {
      const rawEmotion = String(args.emotion || 'calm').toLowerCase().trim() as MoodEmotion;
      const emotion: MoodEmotion = VALID_EMOTIONS.has(rawEmotion) ? rawEmotion : 'calm';
      const rawIntensity = Number(args.intensity);
      const intensity = Number.isFinite(rawIntensity)
        ? Math.max(1, Math.min(10, Math.round(rawIntensity)))
        : 5;
      const note = String(args.note || '').trim().slice(0, 600);
      const tags = Array.isArray(args.tags)
        ? args.tags
            .map((t) => String(t || '').trim().slice(0, 30))
            .filter(Boolean)
            .slice(0, 4)
        : [];
      const saved = await ctx.onLogMood({ emotion, intensity, note, tags });
      return {
        ok: true,
        id: saved.id,
        emotion: saved.emotion,
        intensity: saved.intensity,
        message: `Logged mood check-in: ${saved.emotion} (${saved.intensity}/10).`,
      };
    }

    case 'save_journal_entry': {
      const content = String(args.content || '').trim().slice(0, 6000);
      if (!content) {
        return { ok: false, error: 'Journal content was empty.' };
      }
      const title =
        String(args.title || '').trim().slice(0, 120) ||
        `Reflection · ${formatIstDate(new Date(), { month: 'short', day: 'numeric' }, 'en-US')}`;
      const rawEmo = String(args.mood_emotion || '').toLowerCase().trim() as MoodEmotion;
      const moodEmotion = VALID_EMOTIONS.has(rawEmo) ? rawEmo : null;
      const rawInt = Number(args.mood_intensity);
      const moodIntensity =
        Number.isFinite(rawInt) && rawInt >= 1 && rawInt <= 10 ? Math.round(rawInt) : null;
      const followUpQuestions = Array.isArray(args.follow_up_questions)
        ? args.follow_up_questions
            .map((q) => String(q || '').trim().slice(0, 240))
            .filter(Boolean)
            .slice(0, 3)
        : [];

      const saved = await ctx.onSaveJournal({
        title,
        content,
        moodEmotion,
        moodIntensity,
        followUpQuestions,
        entryType: 'freeform',
      });
      return {
        ok: true,
        id: saved.id,
        title: saved.title,
        message: `Saved private journal entry "${saved.title}".`,
      };
    }

    case 'offer_small_next_step': {
      const title = String(args.title || '').trim().slice(0, 100);
      const detail = String(args.detail || '').trim().slice(0, 420);
      if (!title) return { ok: false, error: 'Next step title is required.' };
      const rawExercise = String(args.exercise_id || '').trim();
      const matchedExercise = rawExercise ? findExerciseByIdOrQuery(rawExercise) : undefined;
      const created = ctx.onOfferNextStep({
        title,
        detail: detail || 'Take a few gentle minutes to try this small step at your own pace.',
        exerciseId: matchedExercise?.id || null,
      });
      return {
        ok: true,
        id: created.id,
        title: created.title,
        message: `Displayed small next step card "${created.title}" so the user can accept, change, skip, complete, save, or delete it.`,
      };
    }

    case 'start_coping_exercise': {
      const query = String(args.exercise_query || 'grounding').trim();
      const exercise = findExerciseByIdOrQuery(query) || COPING_EXERCISES[0];
      ctx.onSwitchMode('practice');
      ctx.onStartExercise(exercise);
      return {
        ok: true,
        exerciseId: exercise.id,
        title: exercise.title,
        category: exercise.categoryLabel,
        durationMinutes: exercise.durationMinutes,
        stepsCount: exercise.steps.length,
        firstStep: exercise.steps[0]?.instruction || exercise.summary,
      };
    }

    case 'switch_companion_mode': {
      const mode: CompanionMode = String(args.mode || '').toLowerCase() === 'practice' ? 'practice' : 'reflect';
      ctx.onSwitchMode(mode);
      return {
        ok: true,
        mode,
        message:
          mode === 'practice'
            ? 'Switched to Practice Mode for structured coping exercises.'
            : 'Switched to Reflect Mode for calm listening and journaling.',
      };
    }

    case 'save_user_memory': {
      if (!db.settings.memoryEnabled) {
        return {
          ok: false,
          memoryDisabled: true,
          message: 'Memory is currently turned off by the user in Settings.',
        };
      }
      const note = String(args.note || '').trim().slice(0, 240);
      if (!note) return { ok: false, error: 'Memory note is empty.' };
      const category: MemoryCategory = normalizeMemoryCategory(String(args.category || 'preference'));
      const result = await ctx.onSaveMemory(note, category);
      return {
        ok: result.ok,
        category,
        note,
        reason: result.reason,
        message: result.ok
          ? `Saved to your Core Memory Ledger (${category}): "${note}". You can edit, pin, or forget this anytime.`
          : result.reason || 'Could not save memory.',
      };
    }

    case 'forget_user_memory': {
      const keyword = String(args.keyword || '').trim();
      if (!keyword) return { ok: false, error: 'Keyword is required.' };
      const res = await ctx.onForgetMemory(keyword);
      return {
        ok: true,
        removedCount: res.removedCount,
        removedTexts: res.removedTexts,
        message:
          res.removedCount > 0
            ? `Removed ${res.removedCount} memory item(s) matching "${keyword}".`
            : `No saved memory matched "${keyword}".`,
      };
    }

    case 'get_personal_progress_summary': {
      const days = Math.max(1, Math.min(90, Math.round(Number(args.days) || 14)));
      const cutoff = Date.now() - days * 86_400_000;
      const moods = db.moodCheckIns.filter((m) => new Date(m.createdAt).getTime() >= cutoff);
      const journals = db.journalEntries.filter((j) => new Date(j.createdAt).getTime() >= cutoff);
      const practices = db.practiceSessions.filter((p) => new Date(p.completedAt).getTime() >= cutoff);
      const emotionCounts: Record<string, number> = {};
      moods.forEach((m) => {
        emotionCounts[m.emotion] = (emotionCounts[m.emotion] || 0) + 1;
      });
      const topEmotions = Object.entries(emotionCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([emotion, count]) => `${emotion} (${count})`);
      const avgIntensity =
        moods.length > 0
          ? Number((moods.reduce((acc, m) => acc + m.intensity, 0) / moods.length).toFixed(1))
          : null;

      return {
        ok: true,
        days,
        disclaimer: 'Factual summary of your own self-logged entries only — never an AI assessment or diagnosis.',
        moodCheckInCount: moods.length,
        journalCount: journals.length,
        practiceCount: practices.length,
        receiptsCount: (db.resilienceReceipts || []).length,
        mostLoggedEmotions: topEmotions,
        averageSelfRatedIntensity: avgIntensity,
        recentPractices: practices.slice(0, 5).map((p) => p.exerciseTitle),
      };
    }

    case 'add_rhythm_task': {
      const title = String(args.title || '').trim().slice(0, 120);
      if (!title) return { ok: false, error: 'Task title is empty.' };
      const rawFlow = String(args.flow || 'anytime').toLowerCase().trim();
      const flow: RhythmFlow =
        rawFlow === 'morning' || rawFlow === 'afternoon' || rawFlow === 'evening'
          ? rawFlow
          : 'anytime';
      const pillar = resolvePillarIdFromInput(String(args.pillar || 'career'), pillars);
      if (ctx.onAddRhythmTask) {
        const created = ctx.onAddRhythmTask(title, flow, pillar, 'agentic', {
          queueStatus: 'pending_review',
        });
        if (!created) {
          return {
            ok: false,
            error: 'Free plan is limited to 5 active quests at a time. Upgrade to Pro for unlimited quests.',
          };
        }
        return {
          ok: true,
          id: created.id,
          title: created.title,
          flow: created.flow,
          pillar: created.pillar,
          message: `Queued "${created.title}" in Rhythm & Tasks (${created.flow} · ${created.pillar}).`,
        };
      }
      return { ok: false, error: 'Rhythm tasks handler unavailable.' };
    }

    case 'update_life_pillar_focus': {
      const focus = String(args.focus || '').trim().slice(0, 120);
      if (!focus) return { ok: false, error: 'Focus note is empty.' };
      const pillar = resolvePillarIdFromInput(String(args.pillar || 'health'), pillars);
      if (ctx.onAddPillarFocus) {
        const created = ctx.onAddPillarFocus(pillar, focus, 'agentic');
        return {
          ok: true,
          id: created.id,
          pillar: created.pillar,
          focus: created.focus,
          message: `Updated ${created.pillar} Life Pillar with "${created.focus}".`,
        };
      }
      return { ok: false, error: 'Life pillar handler unavailable.' };
    }

    case 'navigate_to_section': {
      const rawSection = String(args.section || 'home').toLowerCase().trim();
      const aliasMap: Record<string, NavPage> = {
        home: 'home',
        chat: 'home',
        companion: 'home',
        anbu: 'home',
        life: 'life',
        'my life': 'life',
        mylife: 'life',
        health: 'life',
        finance: 'life',
        quests: 'life',
        tracker: 'life',
        pillars: 'life',
        rhythm: 'life',
        story: 'journal',
        journal: 'journal',
        notes: 'journal',
        memories: 'journal',
        winwall: 'journal',
        progress: 'progress',
        exercises: 'exercises',
        practice: 'exercises',
        privacy: 'privacy',
        settings: 'settings',
        preferences: 'settings',
        help: 'help',
      };
      const section = aliasMap[rawSection] || (VALID_PAGES.has(rawSection as NavPage) ? (rawSection as NavPage) : null);
      if (!section) {
        return { ok: false, error: `Unknown section "${rawSection}".` };
      }
      const labelMap: Record<NavPage, string> = {
        home: 'Chat with Anbu',
        life: 'My Life',
        pillars: 'My Life',
        rhythm: 'My Life',
        journal: 'My Story',
        progress: 'Progress',
        exercises: 'Exercises',
        privacy: 'Privacy',
        settings: 'Settings',
        help: 'Help',
      };
      ctx.onNavigate(section, { actionTitle: `Opened ${labelMap[section]}` });
      return { ok: true, navigatedTo: section, message: `Opened ${labelMap[section]}.` };
    }

    case 'update_companion_settings': {
      const patch: Partial<CompanionSettings> = {};
      const summaryParts: string[] = [];

      const rawConv = String(args.conversation_mode || '').toLowerCase().trim();
      if (rawConv && VALID_CONV_MODES.has(rawConv as ConversationLanguageMode)) {
        const nextConv = rawConv as ConversationLanguageMode;
        patch.conversationMode = nextConv;
        patch.speechLanguage = nextConv === 'ta' ? 'ta-IN' : nextConv === 'en' ? 'en-IN' : 'auto';
        patch.micLanguage = nextConv === 'ta' ? 'ta-IN' : 'en-IN';
        const label =
          nextConv === 'ta'
            ? 'Tamil'
            : nextConv === 'tanglish'
            ? 'Tanglish'
            : nextConv === 'en'
            ? 'English'
            : 'Auto';
        summaryParts.push(`Language -> ${label}`);
      } else if (typeof args.speech_language === 'string' && args.speech_language.trim()) {
        const rawLang = args.speech_language.trim();
        const lowerLang = rawLang.toLowerCase();
        const mappedLang =
          lowerLang === 'en' || lowerLang === 'english' || lowerLang === 'en-in'
            ? 'en-IN'
            : lowerLang === 'en-us'
            ? 'en-US'
            : lowerLang === 'ta' || lowerLang === 'tamil' || lowerLang === 'ta-in'
            ? 'ta-IN'
            : VALID_LANGS.has(rawLang)
            ? (rawLang as CompanionSettings['speechLanguage'])
            : null;
        if (mappedLang) {
          patch.speechLanguage = mappedLang;
          patch.micLanguage = mappedLang === 'ta-IN' ? 'ta-IN' : 'en-IN';
          if (mappedLang === 'en-IN' || mappedLang === 'en-US') {
            patch.conversationMode = 'en';
            summaryParts.push('Language -> English');
          } else if (mappedLang === 'ta-IN') {
            patch.conversationMode = 'ta';
            summaryParts.push('Language -> Tamil');
          } else {
            patch.conversationMode = 'auto';
            summaryParts.push('Language -> Auto');
          }
        }
      }

      if (typeof args.kid_mode_enabled === 'boolean') {
        const curKid = {
          ...DEFAULT_KID_MODE_CONFIG,
          ...(db.settings.kidMode || {}),
        };
        patch.kidMode = {
          ...curKid,
          enabled: args.kid_mode_enabled,
        };
        summaryParts.push(`Kid Mode -> ${args.kid_mode_enabled ? 'On' : 'Off'}`);
      }

      if (typeof args.tone_preset === 'string' && args.tone_preset.trim()) {
        const rawTone = args.tone_preset.toLowerCase().trim();
        const aliasTone =
          rawTone === 'caring' || rawTone === 'warm'
            ? 'nurturing'
            : rawTone === 'sarcastic' || rawTone === 'banter'
            ? 'witty'
            : rawTone === 'friend' || rawTone === 'real'
            ? 'balanced'
            : rawTone;
        const presetMatch = TONE_BALANCE_PRESETS.find((p) => p.id === aliasTone);
        if (presetMatch) {
          patch.personaCalibration = { ...presetMatch.calibration };
          summaryParts.push(`Tone -> ${presetMatch.label}`);
        }
      }

      if (typeof args.quiet_mode === 'boolean') {
        const curSchedule = {
          ...DEFAULT_CHECKIN_SCHEDULE,
          ...(db.settings.checkInSchedule || {}),
        };
        patch.checkInSchedule = {
          ...curSchedule,
          pausedAll: args.quiet_mode,
          quietHoursEnabled: args.quiet_mode ? true : curSchedule.quietHoursEnabled,
        };
        summaryParts.push(`Quiet Mode -> ${args.quiet_mode ? 'On' : 'Off'}`);
      }

      if (typeof args.mic_input_mode === 'string' && args.mic_input_mode.trim()) {
        const rawMic = args.mic_input_mode.toLowerCase().trim().replace(/[\s-]+/g, '_');
        const nextMic: CompanionSettings['micInputMode'] | null =
          rawMic === 'tv_safe' || rawMic === 'tv' || rawMic === 'media_safe'
            ? 'tv_safe'
            : rawMic === 'auto' || rawMic === 'hands_free' || rawMic === 'handsfree'
            ? 'auto'
            : null;
        if (nextMic) {
          patch.micInputMode = nextMic;
          summaryParts.push(`Mic -> ${nextMic === 'tv_safe' ? 'TV-Safe' : 'Auto'}`);
        }
      }

      if (typeof args.voice_name === 'string' && args.voice_name.trim()) {
        patch.voiceName = normalizeVoiceName(args.voice_name);
        summaryParts.push(`Voice -> ${args.voice_name.trim()}`);
      }

      if (typeof args.avatar_style === 'string' && VALID_AVATARS.has(args.avatar_style as AvatarStyle)) {
        const nextStyle = args.avatar_style as AvatarStyle;
        patch.avatarStyle = nextStyle;
        if (!patch.voiceName) {
          const autoVoice = resolveVoiceForAvatarChange(nextStyle, db.settings.voiceName);
          if (autoVoice) patch.voiceName = autoVoice;
        }
        summaryParts.push('Avatar updated');
      }

      if (typeof args.ui_theme === 'string' && VALID_THEMES.has(args.ui_theme.trim() as UiThemeId)) {
        const themeId = args.ui_theme.trim() as UiThemeId;
        patch.uiTheme = themeId;
        const themeObj = SIVAM_THEMES.find((t) => t.id === themeId);
        summaryParts.push(`Theme -> ${themeObj?.name || themeId}`);
      }

      if (typeof args.speak_responses === 'boolean') {
        patch.speakResponses = args.speak_responses;
        summaryParts.push(`Voice Replies -> ${args.speak_responses ? 'On' : 'Muted'}`);
      }

      if (typeof args.memory_enabled === 'boolean') {
        patch.memoryEnabled = args.memory_enabled;
        summaryParts.push(`Memory -> ${args.memory_enabled ? 'On' : 'Off'}`);
      }

      if (Object.keys(patch).length === 0) {
        return { ok: false, error: 'No recognizable setting field provided to update.' };
      }

      const actionTitle = summaryParts.join(' · ') || 'Updated settings';
      ctx.onUpdateSettings(patch, { actionTitle });
      return { ok: true, updated: patch, message: `Updated: ${actionTitle}.` };
    }

    case 'update_user_persona': {
      if (!db.settings.memoryEnabled) {
        return {
          ok: false,
          memoryDisabled: true,
          message: 'Memory is currently turned off in Settings.',
        };
      }
      const rawSection = String(args.section || '').trim();
      const sectionMap: Record<string, UserPersonaSection> = {
        likes: 'likes',
        like: 'likes',
        favorites: 'likes',
        favourites: 'likes',
        dislikes: 'dislikes',
        dislike: 'dislikes',
        petpeeves: 'dislikes',
        pet_peeves: 'dislikes',
        dreams: 'dreams',
        dream: 'dreams',
        bucketlist: 'dreams',
        bucket_list: 'dreams',
        favoritesongs: 'favoriteSongs',
        favorite_songs: 'favoriteSongs',
        favouritesongs: 'favoriteSongs',
        favourite_songs: 'favoriteSongs',
        songs: 'favoriteSongs',
        song: 'favoriteSongs',
        music: 'favoriteSongs',
        situation: 'situation',
        lifestyle: 'lifestyle',
        career: 'career',
        work: 'career',
        goals: 'goals',
        goal: 'goals',
        insecurities: 'insecurities',
        insecurity: 'insecurities',
        strengths: 'strengths',
        strength: 'strengths',
        growthedges: 'growthEdges',
        growth_edges: 'growthEdges',
        growth: 'growthEdges',
        values: 'values',
        value: 'values',
        keypeople: 'keyPeople',
        key_people: 'keyPeople',
        people: 'keyPeople',
        family: 'keyPeople',
        recentcontext: 'recentContext',
        recent_context: 'recentContext',
        recent: 'recentContext',
      };
      const section = sectionMap[rawSection.toLowerCase()];
      const insight = typeof args.insight === 'string' ? args.insight.trim().slice(0, 180) : '';
      const summary = typeof args.summary === 'string' ? args.summary.trim().slice(0, 280) : '';
      const action: 'add' | 'remove' =
        String(args.action || 'add').toLowerCase().trim() === 'remove' ? 'remove' : 'add';

      if (!section && !summary) {
        return { ok: false, error: 'Provide a valid persona section + insight, or a summary.' };
      }
      if (ctx.onUpdateUserPersona) {
        const updated = await ctx.onUpdateUserPersona({
          section,
          insight: insight || undefined,
          summary: summary || undefined,
          action,
        });
        return {
          ok: true,
          section: section || 'summary',
          action,
          updatedAt: updated.updatedAt,
        };
      }
      return { ok: false, error: 'User persona handler unavailable.' };
    }

    case 'show_avatar_emote': {
      const emote = normalizeAvatarEmote(args.emote);
      if (!emote) {
        return {
          ok: false,
          error: 'Supported emotes: thumbs_up, high_five, cheer, dance, flying_kiss, heart, camera.',
        };
      }
      ctx.onTriggerEmote?.(emote);
      return { ok: true, emote };
    }

    case 'resolve_kid_mission': {
      const outcome: 'resolved' | 'deferred' =
        String(args.outcome || '').toLowerCase().trim() === 'resolved' ? 'resolved' : 'deferred';
      const note = typeof args.note === 'string' ? args.note.trim().slice(0, 160) : undefined;
      ctx.onResolveKidMission?.(outcome, note);
      return {
        ok: true,
        outcome,
        message:
          outcome === 'resolved'
            ? 'Kid Mode mission completed happily and cleared!'
            : 'Kid Mode mission gently paused/cleared under the 3-Strike Trust Rule.',
      };
    }

    case 'manage_todo_list': {
      const action = String(args.action || 'add_many').toLowerCase().trim();
      const rawWindow = String(args.time_window || 'anytime').toLowerCase().trim();
      const flow: RhythmFlow =
        rawWindow === 'morning' || rawWindow === 'afternoon' || rawWindow === 'evening'
          ? rawWindow
          : 'anytime';
      const scheduledDay: 'today' | 'tomorrow' =
        String(args.scheduled_day || 'today').toLowerCase().trim() === 'tomorrow'
          ? 'tomorrow'
          : 'today';
      const pillar = resolvePillarIdFromInput(String(args.pillar || 'career'), pillars);

      if (action === 'add_many') {
        const rawItems = Array.isArray(args.items) ? args.items : [];
        const cleanItems = rawItems
          .map((item) => String(item || '').trim().slice(0, 120))
          .filter((item) => item.length >= 2)
          .slice(0, 10);
        if (cleanItems.length === 0) {
          return { ok: false, error: 'No valid to-do items provided.' };
        }
        if (!ctx.onAddRhythmTask) {
          return { ok: false, error: 'To-do handler unavailable.' };
        }
        const createdList = cleanItems
          .map((title) =>
            ctx.onAddRhythmTask!(title, flow, pillar, 'agentic', {
              queueStatus: 'approved',
              scheduledDay,
            })
          )
          .filter((t): t is RhythmTask => Boolean(t));
        if (createdList.length === 0) {
          return {
            ok: false,
            error: 'Free plan is limited to 5 active quests at a time. Upgrade to Pro for unlimited quests.',
          };
        }
        return {
          ok: true,
          action: 'add_many',
          count: createdList.length,
          createdIds: createdList.map((t) => t.id),
          titles: createdList.map((t) => t.title),
          pillar,
          message: `Added ${createdList.length} item(s) to My Life To-Do list: ${createdList
            .map((t) => t.title)
            .join(', ')}.`,
        };
      }

      const query = String(args.task_query || '').trim();
      if (!query) return { ok: false, error: 'Please specify which to-do item to update.' };

      if (action === 'complete') {
        const updated = ctx.onCompleteRhythmTaskByQuery?.(query) || null;
        if (!updated) return { ok: false, error: `Could not find an open to-do matching "${query}".` };
        return {
          ok: true,
          action: 'complete',
          id: updated.id,
          title: updated.title,
          pillar: updated.pillar,
          message: `Marked "${updated.title}" done in My Life!`,
        };
      }

      if (action === 'shift_tomorrow') {
        const updated = ctx.onUpdateRhythmTaskByQuery?.(query, { scheduledDay: 'tomorrow' }) || null;
        if (!updated) return { ok: false, error: `Could not find a to-do matching "${query}".` };
        return {
          ok: true,
          action: 'shift_tomorrow',
          id: updated.id,
          title: updated.title,
          message: `Shifted "${updated.title}" to tomorrow.`,
        };
      }

      if (action === 'delete') {
        const removed = ctx.onDeleteRhythmTaskByQuery?.(query) || null;
        if (!removed) return { ok: false, error: `Could not find a to-do matching "${query}".` };
        return {
          ok: true,
          action: 'delete',
          id: removed.id,
          title: removed.title,
          message: `Removed "${removed.title}" from My Life.`,
        };
      }

      return { ok: false, error: `Unsupported todo action: ${action}` };
    }

    case 'star_day_or_log_story': {
      const rawKind = String(args.kind || 'happy_moment').toLowerCase().trim();
      const isHardLesson = rawKind === 'hard_lesson' || rawKind === 'lesson';
      const isHappyMoment = rawKind === 'happy_moment' || rawKind === 'star_day' || rawKind === 'star';
      const title =
        String(args.title || '').trim().slice(0, 120) ||
        (isHardLesson ? 'Hard Learning' : isHappyMoment ? 'Starred Happy Moment' : 'Daily Reflection');
      const content = String(args.content || '').trim().slice(0, 5000);
      if (!content) return { ok: false, error: 'Story content is required.' };
      const pillar = resolvePillarIdFromInput(String(args.pillar || 'mind'), pillars);
      const validStamps = new Set(['Energized', 'Chill', 'Grateful', 'Tired', 'Overthinking', 'Proud']);
      const rawMood = String(args.mood || '').trim();
      const moodStamp = validStamps.has(rawMood)
        ? (rawMood as JournalEntry['moodStamp'])
        : isHappyMoment
        ? 'Grateful'
        : isHardLesson
        ? 'Proud'
        : null;

      let saved: JournalEntry;
      try {
        saved = await ctx.onSaveJournal({
          title,
          content,
          moodEmotion: isHappyMoment ? 'grateful' : isHardLesson ? 'hopeful' : 'calm',
          moodStamp,
          moodIntensity: null,
          starred: isHappyMoment,
          pinned: isHappyMoment || isHardLesson,
          followUpQuestions: [],
          entryType: isHardLesson ? 'hard_lesson' : isHappyMoment ? 'happy_moment' : 'freeform',
          linkedPillars: [pillar],
        });
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'Free plan is limited to 10 saved Quick Notes. Upgrade to Pro for unlimited Story entries.',
        };
      }

      let memorySaved = false;
      const lessonNote = String(args.memory_takeaway || (isHardLesson ? `${title}: ${content.slice(0, 150)}` : '')).trim();
      if (isHardLesson && lessonNote && db.settings.memoryEnabled) {
        const memRes = await ctx.onSaveMemory(`Lesson learned: ${lessonNote}`.slice(0, 240), 'context');
        memorySaved = memRes.ok;
        if (ctx.onUpdateUserPersona) {
          void ctx.onUpdateUserPersona({
            section: 'growthEdges',
            insight: lessonNote.slice(0, 175),
            action: 'add',
          });
        }
      }
      if (isHappyMoment && ctx.onLogWinReceipt) {
        ctx.onLogWinReceipt({
          title: `★ ${title}`.slice(0, 110),
          context: content.slice(0, 180),
          pillar,
        });
      }

      return {
        ok: true,
        id: saved.id,
        kind: isHardLesson ? 'hard_lesson' : isHappyMoment ? 'happy_moment' : 'reflection',
        title: saved.title,
        starred: Boolean(saved.starred),
        memorySaved,
        pillar,
        message: isHardLesson
          ? `Saved hard learning "${saved.title}" to Story${memorySaved ? ' and Anbu Memory' : ''}.`
          : isHappyMoment
          ? `Starred today in Story with happy moment "${saved.title}"!`
          : `Saved reflection "${saved.title}" to Story.`,
      };
    }

    case 'sing_song': {
      const title = String(args.song_title || args.title || 'Tamil Melody').trim().slice(0, 80);
      const artist = typeof args.artist === 'string' ? args.artist.trim().slice(0, 80) : undefined;
      const rawLang = String(args.language || 'ta').toLowerCase().trim();
      const language: 'ta' | 'en' | 'tanglish' =
        rawLang === 'en' || rawLang === 'english'
          ? 'en'
          : rawLang === 'tanglish'
          ? 'tanglish'
          : 'ta';
      const rawVibe = String(args.vibe || 'romantic').toLowerCase().trim();
      const vibe: SongVibe =
        rawVibe === 'upbeat' ||
        rawVibe === 'chill' ||
        rawVibe === 'nostalgic' ||
        rawVibe === 'feelgood'
          ? rawVibe
          : 'romantic';
      const intro =
        typeof args.intro_banter === 'string' ? args.intro_banter.trim().slice(0, 160) : '';
      const lyrics = String(args.lyrics || '').trim().slice(0, 800);
      const saveAsUserFavorite = Boolean(args.save_as_user_favorite);

      if (!lyrics) {
        return { ok: false, error: 'Song lyrics are required.' };
      }
      if (saveAsUserFavorite && db.settings.memoryEnabled && ctx.onUpdateUserPersona) {
        void ctx.onUpdateUserPersona({
          section: 'favoriteSongs',
          insight: title,
          action: 'add',
        });
      }
      ctx.onSingSong?.({
        title,
        artist,
        language,
        vibe,
        intro,
        lyrics,
        saveAsUserFavorite,
      });
      return {
        ok: true,
        title,
        language,
        vibe,
        message: `Now singing "${title}" with live music and lyrics!`,
      };
    }

    case 'open_music_player':
    case 'open_spotify_player': {
      const query = String(args.query || args.song_title || '').trim().slice(0, 140);
      if (!query) {
        return { ok: false, error: 'Please specify a song, artist, or playlist name to play.' };
      }
      const rawKind = String(args.kind || 'track').toLowerCase().trim();
      const kind: 'track' | 'playlist' | 'album' | 'artist' =
        rawKind === 'playlist' || rawKind === 'album' || rawKind === 'artist' ? rawKind : 'track';
      ctx.onOpenSpotifyPlayer?.({ query, kind, provider: 'youtube' });
      return {
        ok: true,
        query,
        kind,
        provider: 'youtube',
        message: `Opened floating YouTube DJ player for "${query}" with multi-song queue.`,
      };
    }

    case 'log_micro_entry': {
      const rawKind = String(args.kind || 'habit').toLowerCase().trim();
      const validKinds = new Set<MicroLogKind>([
        'expense',
        'water',
        'sleep',
        'workout',
        'nutrition',
        'habit',
      ]);
      const kind: MicroLogKind = validKinds.has(rawKind as MicroLogKind)
        ? (rawKind as MicroLogKind)
        : 'habit';
      const summary = String(args.summary || '').trim().slice(0, 140);
      if (!summary) {
        return { ok: false, error: 'Micro-log summary is required.' };
      }
      const rawAmt = Number(args.amount_inr ?? args.amountInr);
      const amountInr =
        Number.isFinite(rawAmt) && rawAmt > 0 && rawAmt <= 10_000_000 ? Math.round(rawAmt) : null;
      const rawQty = Number(args.quantity);
      const quantity = Number.isFinite(rawQty) && rawQty > 0 && rawQty <= 50000 ? rawQty : null;
      const unit = typeof args.unit === 'string' && args.unit.trim() ? args.unit.trim().slice(0, 20) : null;
      const loggedDate =
        typeof args.logged_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.logged_date.trim())
          ? args.logged_date.trim()
          : getTodayIsoDate(0);

      if (!ctx.onLogMicroEntry) {
        return { ok: false, error: 'Micro-log handler unavailable.' };
      }
      const saved = await ctx.onLogMicroEntry({
        kind,
        summary,
        amountInr,
        quantity,
        unit,
        loggedDate,
        source: 'chat',
      });
      return {
        ok: true,
        id: saved.id,
        kind: saved.kind,
        summary: saved.summary,
        amountInr: saved.amountInr,
        quantity: saved.quantity,
        unit: saved.unit,
        loggedDate: saved.loggedDate,
        message:
          saved.kind === 'expense'
            ? `Logged "${saved.summary}" under My Life -> Finance.`
            : `Logged "${saved.summary}" under My Life -> Health.`,
      };
    }

    case 'log_daily_tracker': {
      if (!ctx.onUpsertDailyTracker) {
        return { ok: false, error: 'Daily tracker handler unavailable.' };
      }
      const loggedDate =
        typeof args.logged_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.logged_date.trim())
          ? args.logged_date.trim()
          : getTodayIsoDate(0);

      const patch: {
        sleepTime?: string;
        wakeTime?: string;
        waterLiters?: number;
        addWaterLiters?: number;
        addMeals?: string[];
        exercise?: string;
      } = {};
      const parts: string[] = [];

      if (typeof args.sleep_time === 'string' && args.sleep_time.trim()) {
        patch.sleepTime = normalizeTimeInputToHHMM(args.sleep_time);
        parts.push(`Sleep ${patch.sleepTime}`);
      }
      if (typeof args.wake_time === 'string' && args.wake_time.trim()) {
        patch.wakeTime = normalizeTimeInputToHHMM(args.wake_time);
        parts.push(`Wake ${patch.wakeTime}`);
      }
      const rawWater = Number(args.water_liters);
      if (Number.isFinite(rawWater) && rawWater >= 0 && rawWater <= 20) {
        patch.waterLiters = Number(rawWater.toFixed(2));
        parts.push(`Water ${patch.waterLiters}L`);
      } else {
        const rawAddWater = Number(args.add_water_liters);
        if (Number.isFinite(rawAddWater) && rawAddWater > 0 && rawAddWater <= 10) {
          patch.addWaterLiters = Number(rawAddWater.toFixed(2));
          parts.push(`+${patch.addWaterLiters}L Water`);
        }
      }
      if (Array.isArray(args.meals)) {
        const cleanedMeals = args.meals
          .map((m) => String(m || '').trim().slice(0, 120))
          .filter(Boolean)
          .slice(0, 8);
        if (cleanedMeals.length > 0) {
          patch.addMeals = cleanedMeals;
          parts.push(`Meals (${cleanedMeals.join(', ')})`);
        }
      } else if (typeof args.meals === 'string' && args.meals.trim()) {
        const single = args.meals.trim().slice(0, 120);
        patch.addMeals = [single];
        parts.push(`Meal: ${single}`);
      }
      if (typeof args.exercise === 'string' && args.exercise.trim()) {
        patch.exercise = args.exercise.trim().slice(0, 160);
        parts.push(`Exercise: ${patch.exercise}`);
      }

      if (parts.length === 0) {
        return { ok: false, error: 'Provide at least one health tracker field to log.' };
      }

      const actionTitle = parts.join(' · ').slice(0, 110);
      const savedEntry = ctx.onUpsertDailyTracker(loggedDate, patch, { actionTitle });
      const latestDb = ctx.getDb();
      const nextTrackers = {
        ...(latestDb.dailyTrackers || {}),
        [loggedDate]: savedEntry,
      };
      const updatedStreaks = computeDailyStreaks({
        dailyTrackers: nextTrackers,
        microLogs: latestDb.microLogs,
        rhythmTasks: latestDb.rhythmTasks,
        dailyAnchors: latestDb.dailyAnchors,
        resilienceReceipts: latestDb.resilienceReceipts,
      });

      return {
        ok: true,
        tracker: savedEntry,
        streaks: updatedStreaks,
        message: `Updated ${loggedDate} Daily Health Tracker (${actionTitle}). Streaks: Hydration ${updatedStreaks.hydration}d, Sleep ${updatedStreaks.sleep}d, Quests ${updatedStreaks.quests}d.`,
      };
    }

    default:
      return { ok: false, error: `Unknown tool: ${name}` };
  }
}

export interface AskSivamResult {
  replyText: string;
  toolsUsed: string[];
  crisisTriggered: boolean;
  remainingMessages?: number;
  updatedHistory: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;
}

export function classifyDualSpeedTier(params: {
  userText: string;
  hasImage: boolean;
  kidMode?: boolean;
}): 'reflex' | 'deep' {
  if (params.kidMode) return 'reflex';
  if (params.hasImage) return 'deep';
  const t = (params.userText || '').toLowerCase();
  if (
    /\b(am i doing good|how am i doing|weekly highlight|life balance|pillar balance|cross-pillar|receipts|pep talk|analyze my|review my week|deep reflection|compare my pillars|hard learning|whiteboard|notebook)\b/i.test(
      t
    )
  ) {
    return 'deep';
  }
  return 'reflex';
}

export async function askSivamBrain(params: {
  userText: string;
  image?: ChatImageAttachment | null;
  history: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;
  systemInstruction: string;
  toolCtx: SivamToolContext;
  speedTier?: 'reflex' | 'deep';
  kidMode?: boolean;
  signal?: AbortSignal;
}): Promise<AskSivamResult> {
  const { userText, image, history, systemInstruction, toolCtx, speedTier, kidMode, signal } = params;
  const resolvedSpeedTier =
    speedTier || classifyDualSpeedTier({ userText, hasImage: Boolean(image), kidMode });
  const userParts: Array<Record<string, unknown>> = [];
  if (image) {
    userParts.push({
      inlineData: {
        mimeType: image.mimeType,
        data: image.base64Data,
      },
    });
  }
  userParts.push({
    text: userText || 'Please look at this photo I shared with you and help me out!',
  });

  const workingContents: Array<Record<string, unknown>> = [
    ...history.slice(-14),
    { role: 'user', parts: userParts },
  ];

  const toolsUsed: string[] = [];
  let finalText = '';
  let latestRemainingMessages: number | undefined;

  for (let round = 0; round < 5; round++) {
    const freshSettings = toolCtx.getDb().settings;
    const activeLanguage =
      freshSettings.conversationMode ||
      (freshSettings.speechLanguage === 'en-IN' || freshSettings.speechLanguage === 'en-US'
        ? 'en'
        : 'ta');
    const roundInstruction =
      round > 0
        ? `${systemInstruction}\n[ACTIVE SETTINGS RIGHT NOW: conversationMode=${activeLanguage}, voice=${freshSettings.voiceName}, kidMode=${Boolean(freshSettings.kidMode?.enabled)}, quietMode=${Boolean(freshSettings.checkInSchedule?.pausedAll)}, micMode=${freshSettings.micInputMode}. Always respond in ${activeLanguage === 'en' ? 'English' : activeLanguage === 'ta' ? 'Tamil' : activeLanguage === 'tanglish' ? 'Tanglish' : 'the user-chosen language'} if settings changed.]`
        : systemInstruction;

    const res = await authFetch('/api/sivam/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: workingContents,
        systemInstruction: roundInstruction,
        speedTier: resolvedSpeedTier,
        language: activeLanguage,
        kidMode: Boolean(kidMode),
      }),
      signal,
    });

    const data = (await res.json()) as {
      crisisTriggered?: boolean;
      text?: string;
      functionCalls?: Array<{ id?: string; name: string; args?: Record<string, unknown> }>;
      modelContent?: Record<string, unknown> | null;
      error?: string;
      retryable?: boolean;
      authError?: boolean;
      code?: string;
      feature?: string;
      remainingMessages?: number;
    };

    if (typeof data.remainingMessages === 'number') {
      latestRemainingMessages = data.remainingMessages;
    }

    if (!res.ok) {
      throw new SivamApiError(
        data.error || `Request failed (${res.status})`,
        res.status,
        Boolean(data.retryable),
        Boolean(data.authError),
        {
          code: data.code,
          feature: data.feature,
          remainingMessages:
            typeof data.remainingMessages === 'number' ? data.remainingMessages : undefined,
        }
      );
    }

    if (data.crisisTriggered) {
      return {
        replyText: '',
        toolsUsed,
        crisisTriggered: true,
        remainingMessages: latestRemainingMessages,
        updatedHistory: history,
      };
    }

    const calls = data.functionCalls || [];
    if (calls.length === 0) {
      finalText = (data.text || '').trim();
      break;
    }

    if (data.modelContent) {
      workingContents.push(data.modelContent);
    }

    const responseParts: Array<Record<string, unknown>> = [];
    for (const call of calls) {
      toolsUsed.push(call.name);
      const toolOutput = await executeSivamTool(call.name, call.args || {}, toolCtx);
      responseParts.push({
        functionResponse: {
          id: call.id,
          name: call.name,
          response: toolOutput,
        },
      });
    }
    workingContents.push({ role: 'user', parts: responseParts });
  }

  if (!finalText) {
    finalText = 'Got it handled for you! What do you want to tackle next?';
  }

  const historyUserText = image ? `[Shared a photo] ${userText}`.trim() : userText;
  const nextHistory: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [
    ...history.slice(-12),
    { role: 'user', parts: [{ text: historyUserText }] },
    { role: 'model', parts: [{ text: finalText }] },
  ];

  return {
    replyText: finalText,
    toolsUsed,
    crisisTriggered: false,
    remainingMessages: latestRemainingMessages,
    updatedHistory: nextHistory,
  };
}

export async function requestJournalFollowUps(params: {
  entryText: string;
  moodEmotion?: MoodEmotion | null;
  language?: string;
}): Promise<{ crisisTriggered: boolean; reflection: string; questions: string[] }> {
  const res = await authFetch('/api/sivam/journal-followup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as {
    crisisTriggered?: boolean;
    reflection?: string;
    questions?: string[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Could not generate reflective questions right now.');
  }
  return {
    crisisTriggered: Boolean(data.crisisTriggered),
    reflection: data.reflection || '',
    questions: Array.isArray(data.questions) ? data.questions : [],
  };
}

export interface HolisticBalanceResult {
  observation: string;
  gentleAdjustment: string;
}

export async function requestHolisticBalanceInsight(payload: {
  userName: string;
  pillars: Array<{
    name: string;
    pulse: string;
    intention: string;
    openGoals: number;
    completedTasks: number;
    pendingTasks: number;
    recentWins: number;
  }>;
  moodSummary: string;
  language: string;
}): Promise<HolisticBalanceResult> {
  try {
    const res = await authFetch('/api/sivam/pillar-balance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('balance fallback');
    const data = (await res.json()) as HolisticBalanceResult;
    if (data.observation) return data;
  } catch {
    // Graceful local synthesis fallback
  }

  const thriving = payload.pillars.filter((p) => p.pulse === 'Thriving');
  const quiet = payload.pillars.filter((p) => p.pulse === 'Quiet' || p.pulse === 'Needs Care');
  const topName = thriving[0]?.name || payload.pillars[0]?.name || 'Career';
  const quietName = quiet[0]?.name || 'Mind';
  return {
    observation: `You've been bringing steady care to ${topName}, while ${quietName} has been quieter lately. That kind of seasonal rhythm is completely human—no guilt needed.`,
    gentleAdjustment: `Give ${quietName} one tiny 5-minute gesture today so it feels nourished too.`,
  };
}

export interface ShapedGoalResult {
  encouragement: string;
  steps: Array<{ title: string; flow: RhythmFlow; note: string }>;
}

export async function requestShapeGoalSteps(payload: {
  pillarName: string;
  goalText: string;
  intention: string;
}): Promise<ShapedGoalResult> {
  try {
    const res = await authFetch('/api/sivam/shape-goal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('shape fallback');
    const data = (await res.json()) as ShapedGoalResult;
    if (Array.isArray(data.steps) && data.steps.length > 0) return data;
  } catch {
    // Graceful local breakdown fallback
  }

  const clean = payload.goalText.trim();
  return {
    encouragement: `Let's make "${clean}" light enough to start without a single drop of pressure.`,
    steps: [
      {
        title: `Spend 5 minutes sketching what "${clean}" looks like this week`,
        flow: 'morning',
        note: 'No perfection—just a rough, honest starting point.',
      },
      {
        title: `Complete one small 15-minute action toward "${clean}"`,
        flow: 'afternoon',
        note: 'Stop as soon as the timer ends if your energy dips.',
      },
      {
        title: `Log one small receipt of progress for ${payload.pillarName}`,
        flow: 'evening',
        note: 'Noticing effort builds sustainable momentum.',
      },
    ],
  };
}

export interface OptimizeDayResult {
  summary: string;
  overloaded: boolean;
  priorityIds: string[];
  deferIds: string[];
}

export async function requestOptimizeDay(payload: {
  mood: string;
  tasks: Array<{ id: string; title: string; flow: string; pillar: string; snoozeCount?: number }>;
  pillars: Array<{ id: string; name: string; focusAreas?: string[] }>;
}): Promise<OptimizeDayResult> {
  try {
    const res = await authFetch('/api/sivam/rhythm-assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'optimize', ...payload }),
    });
    if (!res.ok) throw new Error('optimize fallback');
    const data = (await res.json()) as OptimizeDayResult;
    if (data.summary) return data;
  } catch {
    // Graceful local overload protection fallback
  }

  const overloaded = payload.tasks.length > 4;
  const priorityIds = payload.tasks.slice(0, 3).map((t) => t.id);
  const deferIds = overloaded ? payload.tasks.slice(3).map((t) => t.id) : [];
  return {
    summary: overloaded
      ? `Today's list has ${payload.tasks.length} open steps, which can quietly drain your energy. Let's anchor on the top 3 meaningful ones and gently shift the rest to tomorrow.`
      : `Your rhythm looks wonderfully paced right now. Focus softly on these ${priorityIds.length || 1} step(s) with zero rush.`,
    overloaded,
    priorityIds,
    deferIds,
  };
}

export interface ParsedBulkTask {
  title: string;
  flow: RhythmFlow;
  scheduledDay: 'today' | 'tomorrow';
  pillarId: string;
  scheduledTime?: string;
}

export async function requestParseBulkTasks(payload: {
  text: string;
  pillars: Array<{ id: string; name: string; focusAreas?: string[] }>;
}): Promise<ParsedBulkTask[]> {
  try {
    const res = await authFetch('/api/sivam/rhythm-assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'parse_bulk', ...payload }),
    });
    if (!res.ok) throw new Error('parse fallback');
    const data = (await res.json()) as { tasks?: Array<Record<string, string>> };
    if (Array.isArray(data.tasks) && data.tasks.length > 0) {
      return data.tasks
        .map((t) => {
          const f = String(t.flow || 'anytime').toLowerCase();
          const flow: RhythmFlow =
            f === 'morning' || f === 'afternoon' || f === 'evening' ? f : 'anytime';
          const day: 'today' | 'tomorrow' =
            String(t.scheduledDay || 'today').toLowerCase() === 'tomorrow' ? 'tomorrow' : 'today';
          const pillarMatch =
            payload.pillars.find((p) => p.id === t.pillarId)?.id ||
            normalizePillarId(t.pillarId || 'career');
          return {
            title: String(t.title || '').trim().slice(0, 120),
            flow,
            scheduledDay: day,
            pillarId: pillarMatch,
            scheduledTime: t.scheduledTime ? String(t.scheduledTime).trim() : undefined,
          };
        })
        .filter((t) => t.title.length > 0);
    }
  } catch {
    // Graceful local split fallback
  }

  const segments = payload.text
    .split(/[\n;]+|\band\b/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3)
    .slice(0, 6);

  return segments.map((seg) => {
    const lower = seg.toLowerCase();
    const flow: RhythmFlow = /\bmorning|am\b/.test(lower)
      ? 'morning'
      : /\bevening|night|pm\b/.test(lower)
      ? 'evening'
      : /\bafternoon|lunch\b/.test(lower)
      ? 'afternoon'
      : 'anytime';
    const scheduledDay = /\btomorrow\b/.test(lower) ? 'tomorrow' : 'today';
    const matched = payload.pillars.find(
      (p) =>
        lower.includes(p.name.toLowerCase()) ||
        (p.focusAreas || []).some((fa) => lower.includes(fa.toLowerCase()))
    );
    return {
      title: seg.charAt(0).toUpperCase() + seg.slice(1),
      flow,
      scheduledDay,
      pillarId: matched?.id || 'career',
    };
  });
}

export interface WeaveDailyStoryResult {
  title: string;
  story: string;
  dominantMood: MoodEmotion;
  linkedPillars: string[];
}

export async function requestWeaveDailyStory(payload: {
  userName: string;
  messages: Array<{ role: string; text: string }>;
  completedTasks: string[];
  moodSummary: string;
  pillars: Array<{ id: string; name: string }>;
  language: string;
}): Promise<WeaveDailyStoryResult> {
  try {
    const res = await authFetch('/api/sivam/weave-story', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as {
      title?: string;
      story?: string;
      dominantMood?: string;
      linkedPillars?: string[];
      code?: string;
      feature?: string;
      error?: string;
    };
    if (!res.ok) {
      if (data.code === 'UPGRADE_REQUIRED') {
        throw new SivamApiError(
          data.error || 'Story Weaving is a Pro feature. Start your 7-day free trial!',
          res.status,
          false,
          false,
          { code: data.code, feature: data.feature }
        );
      }
      throw new Error('weave fallback');
    }
    if (data.story) {
      const rawEmo = String(data.dominantMood || 'calm').toLowerCase() as MoodEmotion;
      return {
        title:
          data.title ||
          `Story of ${formatIstDate(new Date(), { month: 'short', day: 'numeric' }, 'en-US')}`,
        story: data.story,
        dominantMood: VALID_EMOTIONS.has(rawEmo) ? rawEmo : 'calm',
        linkedPillars:
          Array.isArray(data.linkedPillars) && data.linkedPillars.length > 0
            ? data.linkedPillars.map((p) => normalizePillarId(p))
            : ['mind'],
      };
    }
  } catch (err) {
    if (err instanceof SivamApiError && err.code === 'UPGRADE_REQUIRED') {
      throw err;
    }
    // Graceful local story weaving fallback
  }

  const todayLabel = formatIstDate(new Date(), { month: 'short', day: 'numeric' }, 'en-US');
  const winLine =
    payload.completedTasks.length > 0
      ? `Even amid the noise, you followed through on ${payload.completedTasks[0]}—quiet proof that steady steps still count.`
      : `Even on a softer day, pausing to check in with yourself was an act of real self-respect.`;
  return {
    title: `Chapter · ${todayLabel}`,
    story: `Today carried a ${payload.moodSummary || 'reflective'} undercurrent as you balanced what mattered most. You gave space to what was sitting on your shoulders instead of brushing past it. ${winLine}`,
    dominantMood: 'calm',
    linkedPillars: [payload.pillars[0]?.id || 'mind'],
  };
}

export interface WeeklyHighlightResult {
  title: string;
  summary: string;
  topWins: string[];
  dominantMood: string;
  takeaway: string;
  linkedPillars: string[];
}

export async function requestWeeklyHighlight(payload: {
  userName: string;
  recentWins: string[];
  completedTasks: string[];
  recentEntries: Array<{ title: string; content: string; moodStamp?: string | null }>;
  moodLabels: string[];
  pillars: Array<{ id: string; name: string }>;
  language: string;
}): Promise<WeeklyHighlightResult> {
  const combinedWins = Array.from(
    new Set([...payload.recentWins, ...payload.completedTasks].map((w) => w.trim()).filter(Boolean))
  ).slice(0, 4);

  const moodCounts = new Map<string, number>();
  for (const m of payload.moodLabels) {
    const clean = m.trim();
    if (!clean) continue;
    moodCounts.set(clean, (moodCounts.get(clean) || 0) + 1);
  }
  const topMood =
    Array.from(moodCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Steady & Growing';

  const dateRangeLabel = (() => {
    const end = new Date();
    const start = new Date(Date.now() - 6 * 86_400_000);
    const fmt = (d: Date) => formatIstDate(d, { month: 'short', day: 'numeric' }, 'en-US');
    return `${fmt(start)} – ${fmt(end)}`;
  })();

  try {
    const res = await authFetch('/api/sivam/weave-story', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userName: payload.userName,
        messages: [
          {
            role: 'user',
            text: `Give me an upbeat, fun best-friend WEEKLY HIGHLIGHT recap for ${dateRangeLabel}. Top wins: ${
              combinedWins.join('; ') || 'Showed up and kept going'
            }. Mood vibe: ${topMood}. Recent notes: ${payload.recentEntries
              .slice(0, 4)
              .map((e) => e.content.slice(0, 120))
              .join(' | ')}`,
          },
        ],
        completedTasks: combinedWins,
        moodSummary: `Weekly vibe: ${topMood}`,
        pillars: payload.pillars,
        language: payload.language,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      title?: string;
      story?: string;
      linkedPillars?: string[];
      code?: string;
      feature?: string;
      error?: string;
    };
    if (!res.ok && data.code === 'UPGRADE_REQUIRED') {
      throw new SivamApiError(
        data.error || 'Weekly Highlights are a Pro feature. Start your 7-day free trial!',
        res.status,
        false,
        false,
        { code: data.code, feature: data.feature }
      );
    }
    if (res.ok) {
      if (data.story) {
        return {
          title: data.title || `Weekly Highlight · ${dateRangeLabel}`,
          summary: data.story,
          topWins:
            combinedWins.length > 0
              ? combinedWins
              : ['Showed up for yourself and kept your rhythm moving'],
          dominantMood: topMood,
          takeaway:
            combinedWins.length >= 2
              ? `You stacked ${combinedWins.length} real wins this week — carry that exact same easy confidence into next week!`
              : 'Consistency beats perfection every single time — proud of you for checking in and keeping momentum alive!',
          linkedPillars:
            Array.isArray(data.linkedPillars) && data.linkedPillars.length > 0
              ? data.linkedPillars.map((p) => normalizePillarId(p))
              : [payload.pillars[0]?.id || 'mind'],
        };
      }
    }
  } catch (err) {
    if (err instanceof SivamApiError && err.code === 'UPGRADE_REQUIRED') {
      throw err;
    }
    // Graceful local best-friend weekly recap fallback
  }

  const namePrefix =
    payload.userName && payload.userName !== 'Friend' ? `${payload.userName}, ` : '';
  return {
    title: `Weekly Highlight · ${dateRangeLabel}`,
    summary:
      combinedWins.length > 0
        ? `${namePrefix}what a solid week! Your overall vibe leaned ${topMood.toLowerCase()}, and you still knocked out real milestones like “${combinedWins[0]}”. Even on busy stretches, you kept showing up in ways that genuinely add up.`
        : `${namePrefix}you made it through another full week with a mostly ${topMood.toLowerCase()} energy. Pausing to capture your thoughts and protect your peace counts as real progress—next week is already looking brighter.`,
    topWins:
      combinedWins.length > 0
        ? combinedWins
        : ['Showed up for yourself and kept your story alive'],
    dominantMood: topMood,
    takeaway:
      'Small everyday moves build unstoppable momentum — give yourself a genuine high-five before the new week kicks off!',
    linkedPillars: [payload.pillars[0]?.id || 'mind'],
  };
}

export async function generateAnbuLecture(payload: {
  topic: string;
  chaptersCount?: number;
  language?: string;
  userName?: string;
  personaContext?: string;
  signal?: AbortSignal;
}): Promise<{
  crisisTriggered?: boolean;
  title: string;
  topic: string;
  chapters: LectureChapter[];
}> {
  const cleanTopic = payload.topic.trim();
  const safeCount = Math.max(3, Math.min(5, payload.chaptersCount || 4));
  try {
    const res = await authFetch('/api/sivam/lecture', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: payload.signal,
      body: JSON.stringify({
        topic: cleanTopic,
        chaptersCount: safeCount,
        language: payload.language || 'auto',
        userName: payload.userName || 'Friend',
        personaContext: payload.personaContext || '',
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        crisisTriggered?: boolean;
        title?: string;
        topic?: string;
        chapters?: LectureChapter[];
      };
      if (data.crisisTriggered) {
        return { crisisTriggered: true, title: '', topic: cleanTopic, chapters: [] };
      }
      if (Array.isArray(data.chapters) && data.chapters.length > 0) {
        return {
          title: data.title || cleanTopic,
          topic: data.topic || cleanTopic,
          chapters: data.chapters,
        };
      }
    }
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      throw err;
    }
  }

  // Graceful local fallback chapters if offline/rate-limited so Lecture Mode never stalls
  const namePrefix =
    payload.userName && payload.userName !== 'Friend' ? `${payload.userName}, ` : '';
  return {
    title: cleanTopic,
    topic: cleanTopic,
    chapters: [
      {
        index: 1,
        title: `Why ${cleanTopic} actually matters`,
        script: `Hey ${namePrefix}let us slow down for a couple minutes and actually unpack ${cleanTopic} together. Most people only think about this when they are already stressed or stuck, which makes it feel ten times heavier than it really is. When you zoom out and look at it calmly, you notice it is rarely about superhuman willpower. It is about building one small pattern that works on your ordinary low-energy days too.`,
        takeaway: `Look at ${cleanTopic} as a repeatable low-friction system, not a test of willpower.`,
      },
      {
        index: 2,
        title: 'The hidden trap that trips people up',
        script: `Here is the sneaky trap with ${cleanTopic}: trying to go from zero to one hundred overnight. That all-or-nothing mindset feels exciting for twenty-four hours, and then one messy day makes you feel like you failed. Real progress is way quieter than that. Even a slightly sloppy ten-minute effort keeps the thread alive and trains your brain to trust your own follow-through.`,
        takeaway: 'Consistency at 60% effort beats perfection that collapses after two days.',
      },
      {
        index: 3,
        title: 'One tiny move you can try today',
        script: `So before we wrap this mini-lecture on ${cleanTopic}, pick just one ridiculously small next move you can finish in five minutes today. Not the whole mountain, just the very first step. Once you do that, tell me how it felt so we can celebrate the momentum and keep building from real wins.`,
        takeaway: 'Choose one 5-minute action today to turn insight into real momentum.',
      },
    ],
  };
}

export async function requestBackgroundPersonaLearn(payload: {
  latestMessages: Array<{ role: 'user' | 'assistant'; text: string }>;
  currentPersona: UserPersonaFile;
  existingMemories: Array<{ text: string; category: MemoryCategory }>;
  kidMode?: boolean;
}): Promise<LearnPersonaDiffPatch | null> {
  try {
    const res = await authFetch('/api/anbu/learn-persona', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        latestMessages: payload.latestMessages.slice(-6).map((m) => ({
          role: m.role,
          text: String(m.text || '').slice(0, 400),
        })),
        currentPersona: payload.currentPersona,
        existingMemories: payload.existingMemories.slice(0, 30),
        kidMode: Boolean(payload.kidMode),
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as LearnPersonaDiffPatch;
    if (!data || typeof data !== 'object' || !data.hasChanges) return null;
    return data;
  } catch {
    return null;
  }
}
