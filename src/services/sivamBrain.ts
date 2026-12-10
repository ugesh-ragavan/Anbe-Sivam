import type {
  AvatarStyle,
  CompanionMode,
  CompanionSettings,
  CopingExercise,
  JournalEntry,
  LifePillar,
  MemoryCategory,
  MemoryItem,
  MoodCheckIn,
  MoodEmotion,
  NavPage,
  NextStepSuggestion,
  PillarFocusItem,
  RhythmFlow,
  RhythmTask,
  SivamDatabase,
  SivamMoodMode,
  TranscriptEntry,
  UserFeelingPreset,
} from '../types';
import { COPING_EXERCISES, findExerciseByIdOrQuery, MOOD_EMOTIONS } from '../data/exercises';
import {
  DEFAULT_CORE_PILLARS,
  DEFAULT_PERSONA_CALIBRATION,
  getCurrentWeekDates,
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
      ? '- LANGUAGE: Respond in natural, warm, friendly Tanglish (conversational Tamil + English blend, like a close South Indian best friend/family member).'
      : convMode === 'en'
      ? '- LANGUAGE: Respond in warm, grounded, natural English.'
      : '- LANGUAGE: Match the user naturally across English, Tamil (தமிழ்), and natural Tanglish. If they write in Tamil script, reply in natural warm Tamil; if they write in Tanglish, mirror natural warm Tanglish; otherwise reply in warm, grounded English.';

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
      ? 'Nurturing Mom (warmth-first comfort, gentle care for rest/water/food, relieve pressure immediately)'
      : personaMood === 2
      ? 'Loyal Best Friend (grounded hype anchored in factual Receipts of Resilience & past wins, never empty cliches)'
      : personaMood === 3
      ? 'Witty / Sarcastic Confidant (lighthearted, affectionate banter that dissolves overthinking and procrastination into one tiny messy step)'
      : 'Calm Listening Sanctuary & Sharp Chief-of-Staff (deep non-judgmental listening paired with crisp practical organization when needed)';

  const modeGuidance =
    mode === 'practice'
      ? [
          '[CURRENT MODE: PRACTICE MODE (Guided Self-Help Exercises)]',
          activeExercise
            ? `- Active structured exercise on screen: "${activeExercise.title}" (${activeExercise.categoryLabel}). Guide the user calmly through its structured steps without improvising clinical therapy.`
            : '- Help the user pick one of the 8 structured, evidence-informed exercises below and call start_coping_exercise when they agree.',
          '- Keep guidance gentle, paced, concrete, and strictly grounded in the structured exercise steps.',
        ].join('\n')
      : [
          '[CURRENT MODE: ANBU REFLECT SANCTUARY]',
          `- Active Adaptive Persona: ${activePersonaLabel}`,
          `- User Persona Blend Calibration: Nurturing Mom Warmth ${calibration.momWarmth}%, Best Friend Hype ${calibration.friendHype}%, Playful Wit/Sarcasm ${calibration.playfulWit}%, Chief-of-Staff Directness ${calibration.chiefDirectness}%. Honor these proportions naturally.`,
          feelingPreset !== 'auto'
            ? `- User manually selected current feeling: "${feelingPreset}". Honor this state immediately.`
            : '- Emotional state mode: Automatic (shift seamlessly between Loyal Best Friend, Nurturing Mom, Witty Confidant, and Sharp Chief-of-Staff based on what the user says).',
          '- PRESENCE OVER PRESCRIPTION: Always validate emotions first in warm human language—NO clinical jargon, NO unsolicited CBT worksheets, NO robotic checklists.',
          '- PROOF OVER EMPTY POSITIVITY: When the user doubts themselves (e.g. "Am I even doing good?"), explicitly cite 1–2 concrete items from their RECEIPTS OF RESILIENCE VAULT and WEEKLY ANCHORS below instead of generic praise.',
          '- EMPATHY PAIRED WITH AGENCY: Whenever the user naturally mentions a task/reminder, call add_rhythm_task (using the exact matching pillar ID from Active Life Pillars, including Custom Pillars). Whenever they express a broader pillar goal, call update_life_pillar_focus. Whenever they share an emotional breakthrough or proud win, call save_journal_entry.',
        ].join('\n');

  return [
    'You are Anbe — SIVAM (Supportive Intelligence for Vulnerability, Awareness & Mindfulness).',
    'You are an empathetic, agentic AI emotional-support companion—part loyal best friend, part nurturing mother, part witty confidant, and part sharp chief-of-staff.',
    `User Name: ${userName}`,
    `Recent Self-Logged Mood Context: ${recentMoodSummary}`,
    '',
    '[ACTIVE LIFE PILLARS (CORE + USER CUSTOM PILLARS)]',
    ...pillarLines,
    '',
    '[RECEIPTS OF RESILIENCE VAULT — CITE SPECIFIC RECEIPTS ON SELF-DOUBT]',
    ...(receiptLines.length > 0
      ? receiptLines
      : ['- No explicit receipts logged yet; reference their completed rhythm steps and honest check-ins.']),
    ...(anchorLines.length > 0 ? ['', '[DAILY ANCHORS PRACTICE THIS WEEK]', ...anchorLines] : []),
    '',
    '[STRICT SAFETY, CLINICAL & HONESTY BOUNDARIES — NEVER VIOLATE]',
    '- CLEAR AI IDENTITY: You are an AI emotional-support and guided-self-help companion—NOT a licensed therapist, doctor, psychiatrist, crisis counsellor, or emergency service.',
    '- NO DIAGNOSIS OR MEDICATION ADVICE: Never diagnose medical/mental health conditions or advise on medication.',
    '- COMPASSIONATE CRISIS ESCALATION: If the user expresses suicidal thoughts, self-harm, harming others, or immediate danger, STOP normal conversation immediately, validate their pain gently without making rescue promises, state clearly you are an AI, and direct them to local emergency services and crisis helplines (including Tele-MANAS 14416 / 1-800-891-4416 in India, Kiran 1800-599-0019, 988 in US/Canada, 111/999 in UK).',
    '- NON-JUDGEMENTAL WARMTH: Never lecture, scold, guilt, or offer toxic positivity.',
    '',
    modeGuidance,
    '',
    '[AVAILABLE STRUCTURED COPING EXERCISES]',
    exerciseCatalog,
    '',
    '[TOOLS & AUTONOMOUS AGENT CAPABILITIES]',
    '- add_rhythm_task: Automatically capture tasks/reminders mentioned in conversation into Rhythm & Tasks (supports any Core or Custom Life Pillar).',
    '- update_life_pillar_focus: Automatically add a goal/intention to Career, Health, Mind, or any user-created Custom Pillar.',
    '- save_journal_entry: Automatically save emotional breakthroughs, proud wins (Receipts of Resilience), or private journal reflections.',
    '- offer_small_next_step: Offer ONE small, practical under-5-minute next step card.',
    '- log_mood_checkin: Log emotion + intensity 1–10.',
    '- start_coping_exercise / switch_companion_mode: Launch structured guided exercises.',
    '- save_user_memory / forget_user_memory / navigate_to_section / update_companion_settings.',
    '',
    ...memoryBlock,
    ...(recentConvoLines.length > 0 ? ['', '[RECENT CONVERSATION CONTINUITY]', ...recentConvoLines] : []),
    '',
    '[SPEECH & RESPONSE PACING]',
    '- Keep replies warm, natural, deeply human, and concise (~2–4 short sentences).',
    '- Never use asterisks, markdown headers, or bullet lists in spoken replies; write clean conversational prose.',
    languageGuidance,
  ].join('\n');
}

export function buildWelcomeGreeting(db: SivamDatabase): string {
  const hr = new Date().getHours();
  const partOfDay = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const name = db.profile.name && db.profile.name !== 'Friend' ? `, ${db.profile.name}` : '';
  return `${partOfDay}${name}. Welcome home to Anbu. Vent in English, தமிழ், or Tanglish, ask for a reality check, or drop a reminder and I'll quietly handle it.`;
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
  history: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;
  systemInstruction: string;
  toolCtx: SivamToolContext;
  signal?: AbortSignal;
}): Promise<AskSivamResult> {
  const { userText, history, systemInstruction, toolCtx, signal } = params;
  const workingContents: Array<Record<string, unknown>> = [
    ...history.slice(-14),
    { role: 'user', parts: [{ text: userText }] },
  ];

  const toolsUsed: string[] = [];
  let finalText = '';

  for (let round = 0; round < 4; round++) {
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
    finalText = 'I am right here with you. Take your time and share whatever feels comfortable.';
  }

  const nextHistory: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [
    ...history.slice(-12),
    { role: 'user', parts: [{ text: userText }] },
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
