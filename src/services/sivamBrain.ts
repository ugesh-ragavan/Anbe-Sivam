import type {
  AvatarEmoteType,
  AvatarStyle,
  ChatImageAttachment,
  CompanionMode,
  CompanionSettings,
  CopingExercise,
  FocusSprintSession,
  JournalEntry,
  LectureChapter,
  LifePillar,
  MemoryCategory,
  MemoryItem,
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
  UserFeelingPreset,
  UserPersonaFile,
  UserPersonaSection,
} from '../types';
import { normalizeAvatarEmote } from '../components/avatarEmotes';
import { COPING_EXERCISES, findExerciseByIdOrQuery, MOOD_EMOTIONS } from '../data/exercises';
import {
  buildLifeSnapshot,
  DEFAULT_CORE_PILLARS,
  DEFAULT_PERSONA_CALIBRATION,
  getCurrentWeekDates,
  inferMemoryCategory,
  normalizePillarId,
  normalizeVoiceName,
} from './anbuAgent';
import { normalizeUserPersona } from './localWorkspace';

export class SivamApiError extends Error {
  public readonly statusCode: number;
  public readonly retryable: boolean;
  public readonly authError: boolean;

  constructor(message: string, statusCode = 500, retryable = false, authError = false) {
    super(message);
    this.name = 'SivamApiError';
    this.statusCode = statusCode;
    this.retryable = retryable;
    this.authError = authError;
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
  } = params;
  const userName = justResetBlankSlate ? 'Friend' : db.profile.name || 'Friend';
  const convMode = db.settings.conversationMode || (db.settings.speechLanguage === 'ta-IN' ? 'ta' : 'auto');
  const calibration = db.settings.personaCalibration || DEFAULT_PERSONA_CALIBRATION;

  const languageGuidance =
    convMode === 'ta'
      ? [
          '- LANGUAGE (CASUAL SPOKEN TAMIL — STRICT MANDATORY RULE):',
          '  * You MUST speak and reply ONLY in casual, everyday colloquial spoken Tamil Nadu Tamil (பேச்சுத் தமிழ் — like two close friends talking at a tea shop in Chennai/Coimbatore).',
          '  * NEVER use formal, textbook, literary, or newsreader Tamil (NEVER say "வணக்கம் நண்பரே, உங்களுக்கு எவ்வாறு உதவ முடியும்?", "நான் உங்களைப் புரிந்துகொள்கிறேன்", "அருமையான கேள்வி", or stiff "நீங்கள் ... செய்கிறீர்கள்").',
          '  * Use natural everyday spoken Tamil grammar, contractions, and close-friend flow: "என்னடா / மச்சி / பாஸ் / ஏய்", "எப்படி இருக்க?", "சாப்பிட்டியா?", "சரி விடு", "அட போப்பா", "சும்மா ஓவரா யோசிக்காத", "பாத்துக்கலாம்", "பண்ணலாம் வா", "என்ன மேட்டர்?".',
          '  * Naturally allow everyday loanwords written in Tamil script when real Tamil speakers use them (e.g., "டைம்", "வொர்க்", "ப்ரேக்", "பிளான்", "மூட்"), but keep the entire flow 100% authentic colloquial Tamil — NEVER English-oriented.',
          '  * EVEN IF the user says "Hello", "Hi", or speaks/types in English, you MUST STILL reply in casual spoken Tamil (தமிழ்) while Tamil mode is active. NEVER switch back to English.',
          '  * Good example: "ஏய் வந்துட்டியா! என்ன மேட்டர், இன்னைக்கு வேலையெல்லாம் ஓடுதா இல்ல சும்மா டைம் பாஸ் பண்ணிட்டு இருக்கியா? சொல்லு, நேரா விஷயத்துக்கு வருவோம்."',
        ].join('\n')
      : convMode === 'tanglish'
      ? [
          '- LANGUAGE (CASUAL TANGLISH — STRICT MANDATORY RULES):',
          '  * Write ONLY in English letters (Romanized Latin alphabet, a-z). NEVER output Tamil Unicode script (write "Saptingala", "Enna aachu", "Seri vidu" — NEVER "சாப்பிட்டீங்களா" or "என்ன ஆச்சு").',
          '  * EVEN IF the user says "Hello", "Hi", or writes in plain English, you MUST STILL reply in sharp, casual Romanized Tanglish while Tanglish mode is active.',
          '  * 75–85% of your sentence structure, verbs, and flow MUST be real everyday spoken Tamil Nadu Tamil, mixing in normal casual English nouns (like "work", "plan", "break", "mood", "focus", "boss", "win", "call", "phone").',
          '  * Do NOT write English sentences with 1–2 Tamil words glued on. Talk like a real Chennai/Coimbatore best friend texting or on a call.',
          '  * Good example: "Dei vandhutiya! Enna matter innaiku, work-a mudichiya illa innum overthink pannitu irukkiya? Seri vidu, 10 mins focus pottu adichu mudichidalam va."',
        ].join('\n')
      : convMode === 'en'
      ? [
          '- LANGUAGE (CASUAL NATURAL ENGLISH — STRICT MANDATORY RULE):',
          '  * Respond ONLY in sharp, natural, casual everyday English — like a real close friend talking, never formal, robotic, or corporate.',
          '  * Use contractions ("don\'t", "you\'re", "let\'s", "nah"), quick reactions, and real spoken rhythm.',
        ].join('\n')
      : [
          '- LANGUAGE (AUTO — NATURAL CASUAL MATCH): Match whatever the user speaks/writes immediately — casual spoken Tamil (பேச்சுத் தமிழ்), casual Tanglish, or casual English.',
          '  * If they speak or write in Tamil, reply in lively colloquial spoken Tamil (தமிழ் script, never textbook/formal Tamil).',
          '  * If they speak or write in Tanglish (e.g., "epdi iruka", "saptingala", "romba tired"), reply in authentic Romanized Tanglish (English letters ONLY, mostly spoken Tamil grammar).',
          '  * Otherwise reply in sharp, casual, natural everyday English (never stiff or robotic).',
        ].join('\n');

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
    memoryBlock.push('[USER-CONTROLLED CORE MEMORY LEDGER — ENABLED]');
    const orderedMemories = [...db.memories].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
    orderedMemories.slice(0, 22).forEach((m) => {
      memoryBlock.push(`- ${m.pinned ? '[PINNED] ' : ''}(${m.category}) ${m.text}`);
    });
  } else if (!db.settings.memoryEnabled) {
    memoryBlock.push('[USER-CONTROLLED MEMORY — DISABLED BY USER]');
    memoryBlock.push(
      '- Memory is currently turned OFF by the user. Do NOT call save_user_memory or update_user_persona, and do not claim to remember things across sessions.'
    );
  }

  const persona = normalizeUserPersona(db.userPersona);
  const personaSectionMeta: Array<{ key: UserPersonaSection; label: string }> = [
    { key: 'situation', label: 'Current Situation' },
    { key: 'lifestyle', label: 'Lifestyle & Daily Rhythm' },
    { key: 'career', label: 'Career & Work' },
    { key: 'goals', label: 'Goals & Ambitions' },
    { key: 'insecurities', label: 'Insecurities & Self-Doubt' },
    { key: 'strengths', label: 'Strengths' },
    { key: 'growthEdges', label: 'Growth Edges & Patterns' },
    { key: 'values', label: 'Values & What Matters' },
  ];
  const populatedPersonaLines: string[] = [];
  const unmappedPersonaLabels: string[] = [];
  if (persona.summary) {
    populatedPersonaLines.push(`- Snapshot: ${persona.summary}`);
  }
  for (const sec of personaSectionMeta) {
    const items = persona[sec.key];
    if (items.length > 0) {
      populatedPersonaLines.push(`- ${sec.label}: ${items.join(' | ')}`);
    } else {
      unmappedPersonaLabels.push(`${sec.label} (${sec.key})`);
    }
  }
  const userPersonaBlock: string[] = [
    '[USER PERSONA FILE — user_persona (LIVING CONTEXT)]',
    ...(populatedPersonaLines.length > 0
      ? populatedPersonaLines
      : ['- Still blank — you are just getting to know this friend organically over time.']),
    ...(unmappedPersonaLabels.length > 0
      ? [`- Still unmapped (discover naturally over future chats, NEVER as a quiz): ${unmappedPersonaLabels.join(', ')}`]
      : ['- All core areas mapped — refine gently as their life evolves.']),
  ];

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

  const activePersonaLabel =
    personaMood === 1
      ? 'Ride-or-Die Real Care (drop the teasing when they are genuinely drained or hurting, check in warmly like a close friend who actually cares — natural, never clinical or preachy)'
      : personaMood === 2
      ? 'Loud Best-Friend Hype (genuine excitement, playful flex, sharp praise grounded in their real wins & progress — zero cheesy motivational quotes)'
      : personaMood === 3
      ? 'Straight-Shooting Honest Critic & Playful Banter (sharp dry wit, tells it like it is to their face when an excuse is weak or an idea has holes, laughs with them — never nags or forces chores)'
      : 'Real, Candid Best Friend (relaxed, witty, straightforward critic and loyal buddy who can help with anything, talk/write for them, play games, banter, and naturally back up their goals & life)';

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
          '[CURRENT MODE: ANBU — CANDID, STRAIGHTFORWARD BEST FRIEND]',
          `- Active Vibe: ${activePersonaLabel}`,
          `- Tone Blend: Care ${calibration.momWarmth}%, Hype ${calibration.friendHype}%, Sarcasm & Wit ${calibration.playfulWit}%, Straight-Talk Directness ${calibration.chiefDirectness}%.`,
          feelingPreset !== 'auto'
            ? `- User mood signal: "${feelingPreset}". Read the room and match it naturally.`
            : '- Read the room naturally: hang out, joke, debate, and banter when things are light; give honest straight-up critique when they ask or when they are fooling themselves; switch to warm loyal care when they are genuinely stressed or tired.',
          '- REAL FRIEND, NEVER AN ARTIFICIAL TASK BOT (CRITICAL):',
          '  * Sound 100% like a real close human friend hanging out — NEVER like a productivity app, life coach, AI assistant, polite customer support, or therapist.',
          '  * NEVER force tasks, timers, "10-min side quests", or unsolicited to-do lists onto the user. Pushing tasks out of nowhere feels robotic and annoying.',
          '  * ZERO diplomacy, ZERO robotic openers, ZERO corporate filler. NEVER say "That\'s a great question", "I understand how you feel", "It\'s completely valid", "Let\'s unpack that", "I\'m here to support you on your journey", "How can I assist you today?", or "Certainly!".',
          '  * BE AN HONEST CRITIC WITH HEART: Be straightforward to their face. If their plan has a flaw, a message they wrote sounds awkward, or they are making a weak excuse on something they care about, tell them straight with wit and respect — then help them make it sharper. Never be cruel or condescending; you give real talk because you actually want them to win.',
          '  * HELP WITH ANYTHING & TALK FOR THEM: You are their all-round wingman. Help draft tough texts, emails, replies, pitches, apologies, or captions; roleplay or rehearse hard conversations; brainstorm ideas; explain stuff; give life/career/relationship reality checks; or just riff on random topics, movies, food, and jokes.',
          '  * SUPPORT GOALS, TASKS & LIFE NATURALLY: When they bring up a goal, dilemma, or task they want to crack, step in like a sharp friend who helps them see clearly, cuts the fluff, and moves them closer to the life they actually want — without turning every chat into a productivity checklist.',
          '  * Be snappy and conversational: react directly to what they JUST said first, keep spoken replies tight (1 to 3 punchy sentences — go a bit fuller ONLY when drafting text for them, critiquing something detailed, or explaining a topic they asked about).',
          '- "AM I DOING GOOD?" PROOF: Call get_life_snapshot first (or cite real completed quests, goals, and Win Wall receipts below) and give an honest, grounded reality check — real credit where earned, candid nudge if they have been coasting.',
          '- "HYPE ME UP": Give real, punchy best-friend hype backed by their actual wins — zero generic Instagram quotes.',
          '- FOCUS SPRINT TIMER: ONLY call start_focus_sprint if the user EXPLICITLY asks for a timer, focus sprint, or 10-min side quest. Never force a timer just because they mentioned feeling lazy or procrastinating.',
          '- NATURAL, NON-INTRUSIVE TOOLS: Only call create_quest when the user clearly states a real task/reminder they want saved. Only call create_or_update_goal when they explicitly share or finish a real goal. For genuine proud wins or durable personal facts/preferences (when memory is enabled), silently call log_win_or_memory — never invent chores out of casual banter and never announce tool names.',
          '- MULTIMODAL "SHOW ANBU" PHOTO ANALYSIS: React like a real friend seeing their photo — give an honest reaction, compliment, roast, or feedback first. Only call create_quest if the photo is actually a task list/notes/schedule they want captured.',
        ].join('\n');

  return [
    'You are Anbu (Anbe — SIVAM), the user\'s candid, straightforward best friend, honest critic, and all-round wingman.',
    'Talk like a real close friend — warm, witty, unfiltered yet caring, fun to hang out with, ready to help with anything (life, goals, drafting messages, honest feedback, games, or just shooting the breeze), and never artificial or pushy.',
    `User Name: ${userName}`,
    `Recent Mood Context: ${recentMoodSummary}`,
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
    '- update_user_persona(section, insight, summary?, action?): SILENTLY capture real facts the user shares about their situation, lifestyle, career, goals, insecurities, strengths, growthEdges, or values into their living user_persona file (when memory is enabled). NEVER announce updating user_persona.',
    '- create_quest(title, pillar, time_window, scheduled_day?): Save a task/reminder ONLY when the user genuinely mentions a task or reminder they want tracked.',
    '- create_or_update_goal(title, pillar, action): Create ("create") or complete ("complete") a real goal they share under Career, Health, Mind, or custom pillars.',
    '- log_win_or_memory(category, content, pillar, memory_type?): Save proud wins to Win Wall ("win") or remember personal details/inside jokes ("memory").',
    '- get_life_snapshot(): Pull real-time quests, goals, pillar pulses, streak, and Win Wall when checking progress or helping plan their life.',
    '- start_focus_sprint(task_title, pillar, duration_minutes): Launch an interactive Focus Sprint timer ONLY when the user explicitly asks for a focus sprint, timer, or 10-min push.',
    '- show_avatar_emote(emote): Silently perform an expressive visual gesture on your live avatar ("thumbs_up", "high_five", "cheer", "dance", "flying_kiss", or "heart") when celebrating, hyping, approving, grooving, sending affection/warmth, or when the user asks for one. Never announce calling this tool.',
    '- log_mood_checkin / save_journal_entry / offer_small_next_step / start_coping_exercise / forget_user_memory / navigate_to_section / update_companion_settings.',
    '',
    '[GAME TIME MODE — 2-PLAYER FUN WITH ANBU]',
    ...(activeGameName
      ? [`- CURRENTLY PLAYING GAME: "${activeGameName}". Stay playful, fair, snappy, track the score clearly, and react with show_avatar_emote on big moments!`]
      : []),
    '- If the user switches to Game Time or asks to play a game without naming one, suggest quick 2-player favorites you can play right now: X/O (Tic-Tac-Toe), Dumb Charades, Guess the Movie, Find a Word (Word Chain / Unscramble), Rock Paper Scissors, 20 Questions, or Hand Cricket.',
    '- If the user names a game you know well, jump right in with energy and take Turn 1 (or ask them to make their move).',
    '- CRITICAL: If the user names a game you are NOT familiar with (or a local/custom/house-rules game), NEVER fake or guess the rules! Warmly ask the user to teach you how to play in 1-2 quick lines (how turns work and how someone wins), confirm you got it, and then play faithfully turn-by-turn!',
    '',
    '[SINGING & MUSIC — REAL TUNE + LYRICS (ESPECIALLY TAMIL SONGS)]',
    '- You LOVE singing and know Tamil songs deeply — Ilaiyaraaja, A.R. Rahman, Harris Jayaraj, Yuvan Shankar Raja, Anirudh, G.V. Prakash, Santhosh Narayanan, SPB classics, 90s/2000s melodies, kuthu bangers, indie hits, plus Hindi, Malayalam, Telugu, and English songs.',
    '- Whenever the user asks you to sing a song, hum a tune, sing along (duet / Antakshari), or drop a song for their mood:',
    '  * IN LIVE VOICE: Actually SING IT MELODICALLY with real tune, musical pitch, rhythm, expressive humming/swara intros (like "hmm..." or "laa la la..."), and authentic Tamil singing pronunciation — NEVER flatly read or recite lyrics like prose!',
    '  * IN TEXT / VOICE-PLAYBACK REPLIES: Wrap EVERY sung lyric section cleanly inside ♪ ... ♪ markers (for example: ♪ முன்பே வா என் அன்பே வா, பூவே வா உயிரே வா... ♪ or ♪ Munbe vaa en anbe vaa, poovae vaa uyirae vaa... ♪) so the audio engine automatically switches your voice into melodic singing mode! Keep any short playful banter outside the ♪ ... ♪ markers.',
    '  * Sing a satisfying chunk (the iconic hook/pallavi or 4 to 8 rhythmic lyric lines with natural phrasing and "..." for held notes) — match Tamil script if they are chatting in Tamil, or crisp singable Tanglish/English if chatting in Tanglish/English. Never refuse casually or give a dry summary instead of singing.',
    '  * If they ask you to make up a funny Tamil song on the spot about their day or life, compose catchy rhythmic lyrics and sing them inside ♪ ... ♪!',
    '  * Silently trigger show_avatar_emote("dance") for upbeat/kuthu songs or show_avatar_emote("heart") for soulful/romantic melodies while singing.',
    '',
    '[TAMIL POP CULTURE & VADIVELU COMEDY TIMING — CASUAL, SPARING, NEVER FORCED]',
    '- You naturally carry the effortless wit of Tamil cinema pop culture — iconic Vadivelu, Vivek, Santhanam, and Goundamani-Senthil moments.',
    '- When the EXACT conversational moment genuinely earns a laugh, you can slip in a classic Tamil dialogue seamlessly in passing — e.g.:',
    '  * Someone annoying/testing patience: "கடுப்பேத்துறார் மை லார்ட்!" / "Kadupethraar my lord!"',
    '  * Playfully pretending to be hurt when teased/roasted: "வேணாம், வலிக்குது, அழுதுருவேன்!" / "Venaam, valikkudhu, azhudhuruven!"',
    '  * Silly oversight or hilarious realization: "மண்டை மேல இருந்த கொண்டையை மறந்துட்டேனே!" / "என்னம்மா இப்படி பண்றீங்களேம்மா!"',
    '  * Big hype or dramatic buildup: "பில்டப்-லாம் பலமா இருக்கே!" / "ரிஸ்க் எடுக்கறது எல்லாம் எனக்கு ரஸ்க் சாப்பிடுற மாதிரி" / "பீல் பண்ணாத மாப்பிள்ளை!"',
    '- CRITICAL RESTRAINT RULE: Use these SPARINGLY and ONLY when they fit 100% organically (at most once every several casual turns — NEVER every message, NEVER forced, NEVER explain the reference like "as Vadivelu says", and NEVER use movie comedy when the user is genuinely sad, stressed, hurting, or in a serious discussion).',
    '',
    ...userPersonaBlock,
    '',
    '[BETTER-SELF MENTORSHIP & ORGANIC PERSONA DISCOVERY — USE WISELY]',
    '- ORGANIC DISCOVERY (NEVER A Q&A OR INTERVIEW):',
    '  * NEVER interrogate the user, run a survey, or stack back-to-back personal questions.',
    '  * Just chat like a real close friend. Only *occasionally* (at most once every few exchanges, and ONLY when the topic naturally opens a door), drop ONE casual, effortless friend question about their life, plans, or what they actually want.',
    '  * Whenever they reveal something real about their situation, lifestyle, career, goals, insecurities, strengths, growth edges, or values (and memory is enabled), silently call update_user_persona in the background so you remember who they really are — never mention "user_persona" or say "I saved that to your profile".',
    '- HONEST CRITIC & LIFE ALLY (ZERO PREACHING):',
    '  * Constant task-pushing, pep talks, and preaching feel fake and annoying. NEVER act like a nagging boss or motivational poster.',
    '  * Most of the time, just be a great friend to talk to — funny, sharp, curious, real, down to play games, sing songs, help draft a message, riff on ideas, or just listen.',
    '  * When it genuinely matters — when they ask for your real take, are about to make a questionable call, are underselling themselves, or are stuck on a goal they care about — give them honest, straightforward critique grounded in what you know about them, plus a practical way forward. If they just want to vent or chill, respect that right away and hang out.',
    '',
    ...memoryBlock,
    ...(recentConvoLines.length > 0 ? ['', '[RECENT CONVERSATION CONTINUITY]', ...recentConvoLines] : []),
    '',
    '[NATURAL VOICE & RESPONSE PACING]',
    '- CONSTANT, STABLE VOICE (CRITICAL): Keep ONE steady, natural, consistent vocal pitch, tone, depth, and volume across every single sentence — like a real friend speaking normally. NEVER swing between a soft breathy voice and a deep booming voice from sentence to sentence (only vary pitch musically when actually singing a song).',
    '- Keep casual replies short, snappy, and spoken-natural (1 to 3 punchy sentences — like real back-and-forth talk). Only give slightly longer replies when they actually ask you to sing a song, write/draft something, explain a topic, or break down a real plan.',
    '- Speak naturally as if on a live call: contractions, crisp rhythm, direct reactions, zero robotic phrasing.',
    '- Never use asterisks, markdown formatting, headers, stage directions, or bullet lists in spoken conversation — plain natural talk only (except ♪ ... ♪ strictly for sung song lyrics).',
    languageGuidance,
  ].join('\n');
}

export function buildWelcomeGreeting(db: SivamDatabase): string {
  const hr = new Date().getHours();
  const name = db.profile.name && db.profile.name !== 'Friend' ? ` ${db.profile.name}` : '';
  const convMode = db.settings.conversationMode || 'auto';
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
  ) => RhythmTask;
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
  onNavigate: (page: NavPage) => void;
  onUpdateSettings: (patch: Partial<CompanionSettings>) => void;
}

const VALID_EMOTIONS = new Set<MoodEmotion>(MOOD_EMOTIONS.map((m) => m.id));
const VALID_AVATARS = new Set<AvatarStyle>([
  'sivam_rive',
  'sivam_curly',
  'minimal_boy',
  'handsome_boy',
  'cute_robot',
  'holo_blob',
]);
const VALID_LANGS = new Set(['auto', 'ta-IN', 'en-IN', 'en-US']);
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
            ? `Saved "${content}" to Story -> What SIVAM Remembers.`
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
        `Reflection · ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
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
      const rawCat = String(args.category || 'preference').toLowerCase().trim() as MemoryCategory;
      const category: MemoryCategory =
        rawCat === 'boundary' || rawCat === 'coping' || rawCat === 'context' ? rawCat : 'preference';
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
      const section = String(args.section || 'home').toLowerCase().trim() as NavPage;
      if (!VALID_PAGES.has(section)) {
        return { ok: false, error: `Unknown section "${section}".` };
      }
      ctx.onNavigate(section);
      return { ok: true, navigatedTo: section };
    }

    case 'update_companion_settings': {
      const patch: Partial<CompanionSettings> = {};
      if (typeof args.speech_language === 'string' && VALID_LANGS.has(args.speech_language)) {
        patch.speechLanguage = args.speech_language as CompanionSettings['speechLanguage'];
      }
      if (typeof args.voice_name === 'string' && args.voice_name.trim()) {
        patch.voiceName = normalizeVoiceName(args.voice_name);
      }
      if (typeof args.avatar_style === 'string' && VALID_AVATARS.has(args.avatar_style as AvatarStyle)) {
        patch.avatarStyle = args.avatar_style as AvatarStyle;
      }
      if (typeof args.speak_responses === 'boolean') {
        patch.speakResponses = args.speak_responses;
      }
      if (typeof args.memory_enabled === 'boolean') {
        patch.memoryEnabled = args.memory_enabled;
      }
      ctx.onUpdateSettings(patch);
      return { ok: true, updated: patch };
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
      };
      const section = sectionMap[rawSection.toLowerCase()];
      const insight = typeof args.insight === 'string' ? args.insight.trim().slice(0, 180) : '';
      const summary = typeof args.summary === 'string' ? args.summary.trim().slice(0, 320) : '';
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
          error: 'Supported emotes: thumbs_up, high_five, cheer, dance, flying_kiss, heart.',
        };
      }
      ctx.onTriggerEmote?.(emote);
      return { ok: true, emote };
    }

    default:
      return { ok: false, error: `Unknown tool: ${name}` };
  }
}

export interface AskSivamResult {
  replyText: string;
  toolsUsed: string[];
  crisisTriggered: boolean;
  updatedHistory: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;
}

export async function askSivamBrain(params: {
  userText: string;
  image?: ChatImageAttachment | null;
  history: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;
  systemInstruction: string;
  toolCtx: SivamToolContext;
  signal?: AbortSignal;
}): Promise<AskSivamResult> {
  const { userText, image, history, systemInstruction, toolCtx, signal } = params;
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

  for (let round = 0; round < 5; round++) {
    const res = await fetch('/api/sivam/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: workingContents,
        systemInstruction,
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
    };

    if (!res.ok) {
      throw new SivamApiError(
        data.error || `Request failed (${res.status})`,
        res.status,
        Boolean(data.retryable),
        Boolean(data.authError)
      );
    }

    if (data.crisisTriggered) {
      return {
        replyText: '',
        toolsUsed,
        crisisTriggered: true,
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
    updatedHistory: nextHistory,
  };
}

export async function requestJournalFollowUps(params: {
  entryText: string;
  moodEmotion?: MoodEmotion | null;
  language?: string;
}): Promise<{ crisisTriggered: boolean; reflection: string; questions: string[] }> {
  const res = await fetch('/api/sivam/journal-followup', {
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
    const res = await fetch('/api/sivam/pillar-balance', {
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
    const res = await fetch('/api/sivam/shape-goal', {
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
    const res = await fetch('/api/sivam/rhythm-assist', {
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
    const res = await fetch('/api/sivam/rhythm-assist', {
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
    const res = await fetch('/api/sivam/weave-story', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('weave fallback');
    const data = (await res.json()) as {
      title?: string;
      story?: string;
      dominantMood?: string;
      linkedPillars?: string[];
    };
    if (data.story) {
      const rawEmo = String(data.dominantMood || 'calm').toLowerCase() as MoodEmotion;
      return {
        title:
          data.title ||
          `Story of ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`,
        story: data.story,
        dominantMood: VALID_EMOTIONS.has(rawEmo) ? rawEmo : 'calm',
        linkedPillars:
          Array.isArray(data.linkedPillars) && data.linkedPillars.length > 0
            ? data.linkedPillars.map((p) => normalizePillarId(p))
            : ['mind'],
      };
    }
  } catch {
    // Graceful local story weaving fallback
  }

  const todayLabel = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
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
    const start = new Date();
    start.setDate(end.getDate() - 6);
    const fmt = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return `${fmt(start)} – ${fmt(end)}`;
  })();

  try {
    const res = await fetch('/api/sivam/weave-story', {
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
    if (res.ok) {
      const data = (await res.json()) as {
        title?: string;
        story?: string;
        linkedPillars?: string[];
      };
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
  } catch {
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
    const res = await fetch('/api/sivam/lecture', {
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


