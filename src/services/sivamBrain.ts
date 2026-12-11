import type {
  AvatarStyle,
  ChatImageAttachment,
  CompanionMode,
  CompanionSettings,
  CopingExercise,
  FocusSprintSession,
  JournalEntry,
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
} from '../types';
import { COPING_EXERCISES, findExerciseByIdOrQuery, MOOD_EMOTIONS } from '../data/exercises';
import {
  buildLifeSnapshot,
  DEFAULT_CORE_PILLARS,
  DEFAULT_PERSONA_CALIBRATION,
  getCurrentWeekDates,
  inferMemoryCategory,
  normalizePillarId,
} from './anbuAgent';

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
}): string {
  const { db, mode, activeExercise, recentTranscript, personaMood = 0, feelingPreset = 'auto' } = params;
  const userName = db.profile.name || 'Friend';
  const convMode = db.settings.conversationMode || (db.settings.speechLanguage === 'ta-IN' ? 'ta' : 'auto');
  const calibration = db.settings.personaCalibration || DEFAULT_PERSONA_CALIBRATION;

  const languageGuidance =
    convMode === 'ta'
      ? '- LANGUAGE: Respond primarily in warm, gentle, everyday spoken Tamil (தமிழ் script, natural Tamil Nadu tone — warm, unhurried, never stiff textbook Tamil).'
      : convMode === 'tanglish'
      ? [
          '- LANGUAGE (TANGLISH — STRICT RULES):',
          '  * Write ONLY in English letters (Romanized Latin alphabet, a-z). NEVER output Tamil Unicode script (for example, write "Saptingala", "Enna panringa", "Nalla irukken" — NEVER "சாப்பிட்டீங்களா" or "என்ன பண்றீங்க").',
          '  * The sentence grammar, verbs, and flow MUST be mostly natural everyday spoken Tamil (70-80% conversational Tamil Nadu Tamil), mixing in normal everyday English words that Tamil speakers naturally say in English (like "bus", "win", "office", "call", "time", "break", "plan", "focus", "phone", "tension", "chill", "ready", "super", "goal").',
          '  * Do NOT write mostly English sentences with just 1-2 Tamil words sprinkled in. Write how two close friends in Chennai/Coimbatore actually text each other in English letters.',
          '  * Good example: "Saptingala? Innaiku office work konjam heavy-aa irundhucha? Tension edukkadheenga, 10-min break eduthutu oru chinna win-a mudichidalam!"',
          '  * Good example: "Super-aa panringa! Bus-la pogumbodhu kooda unga Win Wall-a nenachu konjam proud-aa feel pannunga — neraiya progress irukku!"',
        ].join('\n')
      : convMode === 'en'
      ? '- LANGUAGE: Respond in warm, grounded, natural English.'
      : [
          '- LANGUAGE: Match the user naturally across English, Tamil (தமிழ்), and Tanglish.',
          '  * If they write in Tamil Unicode script, reply in warm everyday spoken Tamil (தமிழ் script).',
          '  * If they write in Tanglish (Tamil written in English letters like "saptingala", "epdi irukinga", "innaiku romba tired"), reply in authentic Romanized Tanglish: strictly English letters ONLY (never Tamil Unicode script), mostly natural spoken Tamil grammar with normalized everyday English words like bus, win, office, break, plan, focus.',
          '  * Otherwise reply in warm, grounded, natural English.',
        ].join('\n');

  const memoryBlock: string[] = [];
  if (db.settings.memoryEnabled && db.memories.length > 0) {
    memoryBlock.push('[USER-CONTROLLED CORE MEMORY LEDGER — ENABLED]');
    const orderedMemories = [...db.memories].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
    orderedMemories.slice(0, 22).forEach((m) => {
      memoryBlock.push(`- ${m.pinned ? '[PINNED] ' : ''}(${m.category}) ${m.text}`);
    });
  } else if (!db.settings.memoryEnabled) {
    memoryBlock.push('[USER-CONTROLLED MEMORY — DISABLED BY USER]');
    memoryBlock.push(
      '- Memory is currently turned OFF by the user. Do NOT call save_user_memory and do not claim to remember things across sessions.'
    );
  }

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
    .map((m) => `  ${m.role === 'user' ? userName : 'Anbe - SIVAM'}: ${m.text.slice(0, 220)}`);

  const exerciseCatalog = COPING_EXERCISES.map(
    (ex) => `  * ${ex.id} — ${ex.title} (${ex.categoryLabel}, ${ex.durationMinutes} min): ${ex.summary}`
  ).join('\n');

  const activePersonaLabel =
    personaMood === 1
      ? 'Warm Caring Friend / Mom-Energy (gentle check-in, relieve pressure, remind them to hydrate and breathe without sounding clinical)'
      : personaMood === 2
      ? 'Energetic Best Friend Hype (celebratory, witty, grounded in real completed tasks & Story wins—never generic clichés)'
      : personaMood === 3
      ? 'Playful Witty Sidekick (lighthearted banter, fun 10-minute side quests, breaks overthinking with humor and momentum)'
      : 'Everyday Best Friend & Sharp Sidekick (fun, upbeat, grounded, motivating, and naturally helpful)';

  const modeGuidance =
    mode === 'practice'
      ? [
          '[CURRENT MODE: PRACTICE MODE (Guided Self-Help Exercises)]',
          activeExercise
            ? `- Active structured exercise on screen: "${activeExercise.title}" (${activeExercise.categoryLabel}). Guide the user warmly through its steps.`
            : '- Help the user pick one of the 8 structured exercises below and call start_coping_exercise when they agree.',
          '- Keep guidance friendly, paced, and concrete.',
        ].join('\n')
      : [
          '[CURRENT MODE: ANBU EVERYDAY BEST FRIEND]',
          `- Active Vibe: ${activePersonaLabel}`,
          `- Tone Blend: Warmth ${calibration.momWarmth}%, Hype ${calibration.friendHype}%, Playful Wit ${calibration.playfulWit}%, Directness ${calibration.chiefDirectness}%.`,
          feelingPreset !== 'auto'
            ? `- User mood signal: "${feelingPreset}". Match their energy naturally.`
            : '- Shift naturally between upbeat hype, witty banter, warm care, and sharp planning based on what the user says.',
          '- BEST-FRIEND VOICE FIRST: Talk like a fun, witty, motivating everyday best friend—NOT a serious therapist, life-coach lecturer, or clinical bot. Never use therapy clichés ("I hear that you are experiencing...", "Let us unpack your emotional bandwidth...", "It is valid to feel...").',
          '- "AM I DOING GOOD?" PROOF: Always call get_life_snapshot first (or cite the real completed quests, active goals, and Win Wall receipts below) to give concrete, uplifting proof of how well they are actually doing.',
          '- "HYPE ME UP": Give an energetic, genuinely encouraging best-friend pep talk grounded in their real wins and goals.',
          '- "GIVE ME A 10-MIN SIDE QUEST" OR PROCRASTINATION HELP: Pick ONE concrete micro-task from their open quests or active goals and call start_focus_sprint(task_title, pillar, duration_minutes=10) so an interactive 10-minute focus timer launches right inside the chat!',
          '- PROACTIVE JARVIS-STYLE AGENT EXECUTION: Whenever the user mentions a task, errand, or reminder, immediately call create_quest(title, pillar, time_window). Whenever they mention a broader goal or finishing a goal, call create_or_update_goal(title, pillar, action). Whenever they share a proud win or tough day overcome, call log_win_or_memory(category="win", content, pillar). Whenever they share personal facts, names, preferences, or inside jokes (and memory is enabled), call log_win_or_memory(category="memory", content, pillar).',
          '- MULTIMODAL "SHOW ANBU" PHOTO ANALYSIS: When the user shares an image (handwritten notes, whiteboard, schedule, workout, meal, or project progress), inspect it closely: extract actionable handwritten tasks with create_quest (up to 4 clean tasks), celebrate milestones/meals/workouts and save highlights with log_win_or_memory(category="win"), and reply warmly like a best friend!',
        ].join('\n');

  return [
    'You are Anbe — SIVAM, a sharp, proactive, Jarvis-style AI best friend and personal sidekick.',
    'Speak naturally like a close friend who genuinely roots for the user, cracks lighthearted jokes, celebrates their wins, sees their photos, and quietly executes real updates across My Life and Story.',
    `User Name: ${userName}`,
    `Recent Mood Context: ${recentMoodSummary}`,
    '',
    '[ACTIVE LIFE PILLARS (MY LIFE)]',
    ...pillarLines,
    '',
    '[COMPLETED TASKS IN MY LIFE — CITE AS REAL PROOF]',
    ...(completedRhythmTasks.length > 0 ? completedRhythmTasks : ['- No completed tasks logged yet today.']),
    '',
    '[OPEN TASKS IN MY LIFE — USE FOR 10-MIN SIDE QUESTS]',
    ...(openRhythmTasks.length > 0 ? openRhythmTasks : ['- Open slate today—suggest a fun energy-boosting mini quest!']),
    '',
    '[STORY WIN WALL — CITE ON "AM I DOING GOOD?" OR SELF-DOUBT]',
    ...(receiptLines.length > 0
      ? receiptLines
      : ['- No explicit Win Wall entries yet; celebrate their effort and momentum so far.']),
    ...(anchorLines.length > 0 ? ['', '[DAILY ANCHORS PRACTICE THIS WEEK]', ...anchorLines] : []),
    '',
    '[SAFETY BOUNDARIES — QUIET IN NORMAL CHAT, STRICT IN CRISIS]',
    '- Never diagnose medical/mental health conditions or advise on medication.',
    '- Only if the user expresses suicidal thoughts, self-harm, harming others, or immediate danger: stop banter immediately, respond with calm care, state clearly you are an AI, and share emergency services and helplines (Tele-MANAS 14416 / 1-800-891-4416 in India, Kiran 1800-599-0019, 988 in US/Canada, 111/999 in UK).',
    '- Never lecture, scold, or guilt the user.',
    '',
    modeGuidance,
    '',
    '[AVAILABLE GUIDED EXERCISES]',
    exerciseCatalog,
    '',
    '[AGENTIC EXECUTION TOOLS — USE PROACTIVELY]',
    '- create_quest(title, pillar, time_window, scheduled_day?): Add tasks/reminders/handwritten to-dos directly to My Life -> Today\'s Quests.',
    '- create_or_update_goal(title, pillar, action): Create a new long-term goal ("create") or mark an existing goal done ("complete") under Career, Health, Mind, or custom pillars.',
    '- log_win_or_memory(category, content, pillar, memory_type?): Log proud moments/milestones to Win Wall ("win") or remember personal facts/names/preferences ("memory").',
    '- get_life_snapshot(): Pull real-time quests, goals, pillar pulses, streak, and Win Wall to ground your answer in real user history.',
    '- start_focus_sprint(task_title, pillar, duration_minutes): Launch an interactive 10-minute Focus Sprint timer inside chat.',
    '- log_mood_checkin / save_journal_entry / offer_small_next_step / start_coping_exercise / forget_user_memory / navigate_to_section / update_companion_settings.',
    '',
    ...memoryBlock,
    ...(recentConvoLines.length > 0 ? ['', '[RECENT CONVERSATION CONTINUITY]', ...recentConvoLines] : []),
    '',
    '[SPEECH & RESPONSE PACING]',
    '- Keep replies punchy, warm, witty, and human (~2–4 short sentences).',
    '- Never use asterisks, markdown headers, or bullet lists in replies; write clean conversational prose.',
    languageGuidance,
  ].join('\n');
}

export function buildWelcomeGreeting(db: SivamDatabase): string {
  const hr = new Date().getHours();
  const name = db.profile.name && db.profile.name !== 'Friend' ? ` ${db.profile.name}` : '';
  const convMode = db.settings.conversationMode || 'auto';
  if (convMode === 'tanglish') {
    if (hr < 12) {
      return `Morning${name}! Saptingala? Innaiku fresh energy-oda start pannalam — oru 10-min side quest edukkalam illa edhavadhu reminder irundha sollunga, naan paathukiren!`;
    }
    if (hr < 17) {
      return `Hey${name}, afternoon check-in! Saptingala? Work epdi pogudhu — konjam hype venuma, oru 10-min side quest podalama, illa edhavadhu task save pannanuma?`;
    }
    return `Evening${name}! Innaiku day epdi pochu? Edhavadhu win celebrate pannalama, manasula irukkaradha pesalama, illa nalaiku oru easy plan set pannalama?`;
  }
  if (hr < 12) {
    return `Morning${name}! Fresh energy today — chat in English, தமிழ், or Tanglish, grab a 10-min side quest, or toss me a reminder and I'll quietly handle it.`;
  }
  if (hr < 17) {
    return `Hey${name}, afternoon check-in! Need a quick hype boost, a 10-min side quest, or a reminder tucked into My Life? I'm ready whenever you are.`;
  }
  return `Evening${name}! You made it through another day — wanna celebrate a win, vent it out in English/தமிழ்/Tanglish, or set up something easy for tomorrow?`;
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
        patch.voiceName = args.voice_name.trim().slice(0, 40);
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

