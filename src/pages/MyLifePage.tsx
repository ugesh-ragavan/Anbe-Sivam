import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Edit3,
  Feather,
  Inbox,
  ListChecks,
  Loader2,
  Mic,
  Plus,
  Repeat,
  Sparkles,
  Target,
  Trash2,
  X,
  Crown,
  Lock,
} from 'lucide-react';
import {
  FREE_TIER_LIMITS,
  type DailyAnchor,
  type JournalEntry,
  type LifePillar,
  type MoodCheckIn,
  type PillarPulse,
  type ResilienceReceipt,
  type RhythmFlow,
  type RhythmTask,
} from '../types';
import {
  computePillarPulse,
  getTodayIsoDate,
  inferCurrentFlowFallback,
  inferFlowFromText,
  inferPillarFromText,
  inferScheduledDay,
  normalizePillarId,
  pickQuestCelebration,
} from '../services/anbuAgent';
import {
  requestOptimizeDay,
  requestParseBulkTasks,
  requestShapeGoalSteps,
} from '../services/sivamBrain';

export interface MyLifePageProps {
  language: string;
  pillars: LifePillar[];
  tasks: RhythmTask[];
  anchors: DailyAnchor[];
  receipts: ResilienceReceipt[];
  journals: JournalEntry[];
  moodCheckIns: MoodCheckIn[];
  onAddPillar: (input: { name: string; intention: string; focusAreas: string[] }) => void;
  onToggleArchivePillar: (pillarId: string) => void;
  onAddPillarGoal: (
    pillarId: string,
    title: string,
    steps?: Array<{ text: string }>
  ) => void;
  onTogglePillarGoal: (pillarId: string, goalId: string) => void;
  onDeletePillarGoal: (pillarId: string, goalId: string) => void;
  onAddTask: (
    title: string,
    flow: RhythmFlow,
    pillar: string,
    source?: 'manual' | 'agentic',
    extras?: Partial<Pick<RhythmTask, 'queueStatus' | 'scheduledDay'>>
  ) => void;
  onToggleTask: (id: string) => void;
  onUpdateTask: (id: string, patch: Partial<RhythmTask>) => void;
  onDeleteTask: (id: string) => void;
  onApproveQueuedTask: (id: string) => void;
  onAddAnchor: (input: { title: string; pillar: string; frequency: 'daily' | 'weekly' }) => void;
  onToggleAnchorDate: (anchorId: string, isoDate: string) => void;
  onDeleteAnchor: (anchorId: string) => void;
  isPro?: boolean;
  onRequireUpgrade?: (reason?: string) => void;
}

const CUSTOM_PILLAR_IDEAS = ['Finance', 'Hobbies', 'Relationships', 'Creativity'];

const FLOW_ORDER: Record<RhythmFlow, number> = {
  morning: 0,
  afternoon: 1,
  anytime: 2,
  evening: 3,
};

const FLOW_CYCLE: Array<'morning' | 'afternoon' | 'evening'> = [
  'morning',
  'afternoon',
  'evening',
];

function flowLabel(flow: RhythmFlow): string {
  if (flow === 'morning') return 'Morning';
  if (flow === 'evening') return 'Evening';
  return 'Afternoon';
}

function getNextFlow(current: RhythmFlow): 'morning' | 'afternoon' | 'evening' {
  const normalized: 'morning' | 'afternoon' | 'evening' =
    current === 'morning' ? 'morning' : current === 'evening' ? 'evening' : 'afternoon';
  const idx = FLOW_CYCLE.indexOf(normalized);
  return FLOW_CYCLE[(idx + 1) % FLOW_CYCLE.length];
}

function pulseDotClass(pulse: PillarPulse): string {
  if (pulse === 'Thriving') return 'bg-[#2D6A4F]';
  if (pulse === 'Needs Care') return 'bg-sanctuary-amber';
  return 'bg-sanctuary-pine';
}

function pulseTextClass(pulse: PillarPulse): string {
  if (pulse === 'Thriving') return 'text-[#2D6A4F]';
  if (pulse === 'Needs Care') return 'text-[#B5654B]';
  return 'text-sanctuary-pine';
}

export const MyLifePage: React.FC<MyLifePageProps> = ({
  pillars,
  tasks,
  anchors,
  receipts,
  journals,
  moodCheckIns,
  onAddPillar,
  onToggleArchivePillar,
  onAddPillarGoal,
  onTogglePillarGoal,
  onDeletePillarGoal,
  onAddTask,
  onToggleTask,
  onUpdateTask,
  onDeleteTask,
  onApproveQueuedTask,
  onToggleAnchorDate,
  onDeleteAnchor,
  isPro = false,
  onRequireUpgrade,
}) => {
  const todayIso = getTodayIsoDate(0);

  const activePillars = useMemo(() => pillars.filter((p) => !p.archived), [pillars]);
  const archivedPillars = useMemo(() => pillars.filter((p) => p.archived), [pillars]);

  // Selected Pillar Pill ('all' or a specific pillar id)
  const [selectedPillarId, setSelectedPillarId] = useState<string>('all');

  const effectiveSelectedId = useMemo(() => {
    if (selectedPillarId === 'all') return 'all';
    return activePillars.some((p) => p.id === selectedPillarId) ? selectedPillarId : 'all';
  }, [selectedPillarId, activePillars]);

  const selectedPillar = useMemo(
    () => activePillars.find((p) => p.id === effectiveSelectedId) || null,
    [activePillars, effectiveSelectedId]
  );

  const pillarNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of pillars) map[p.id] = p.name;
    return map;
  }, [pillars]);

  const pulseByPillarId = useMemo(() => {
    const map: Record<string, PillarPulse> = {};
    for (const p of pillars) {
      map[p.id] = computePillarPulse(p, tasks, anchors, receipts, journals);
    }
    return map;
  }, [pillars, tasks, anchors, receipts, journals]);

  // SIVAM Inbox (auto-captured from Anbu chat)
  const inboxTasks = useMemo(
    () => tasks.filter((t) => t.queueStatus === 'pending_review'),
    [tasks]
  );

  const activeQuestCount = useMemo(
    () => tasks.filter((t) => !t.completed && t.queueStatus !== 'pending_review').length,
    [tasks]
  );

  const canAddActiveQuests = (countToAdd = 1): boolean => {
    if (isPro) return true;
    if (activeQuestCount + countToAdd <= FREE_TIER_LIMITS.maxActiveQuests) {
      return true;
    }
    onRequireUpgrade?.(
      `Free plan is limited to ${FREE_TIER_LIMITS.maxActiveQuests} active quests at a time. Complete a quest or start your 7-day Pro trial for unlimited quests!`
    );
    return false;
  };

  // All today's tasks (filtered by selected pillar if not 'all')
  const todayTasks = useMemo(
    () =>
      tasks
        .filter((t) => {
          if (t.queueStatus === 'pending_review') return false;
          if ((t.scheduledDay || 'today') !== 'today') return false;
          if (effectiveSelectedId !== 'all') {
            return normalizePillarId(t.pillar) === effectiveSelectedId;
          }
          return true;
        })
        .sort((a, b) => (FLOW_ORDER[a.flow] ?? 2) - (FLOW_ORDER[b.flow] ?? 2)),
    [tasks, effectiveSelectedId]
  );

  const filteredAnchors = useMemo(
    () =>
      anchors.filter((a) =>
        effectiveSelectedId === 'all'
          ? true
          : normalizePillarId(a.pillar) === effectiveSelectedId
      ),
    [anchors, effectiveSelectedId]
  );

  const activeTodayTasks = useMemo(() => todayTasks.filter((t) => !t.completed), [todayTasks]);
  const completedTodayTasks = useMemo(() => todayTasks.filter((t) => t.completed), [todayTasks]);

  const activeTodayAnchors = useMemo(
    () => filteredAnchors.filter((a) => !a.completedDates.includes(todayIso)),
    [filteredAnchors, todayIso]
  );
  const completedTodayAnchors = useMemo(
    () => filteredAnchors.filter((a) => a.completedDates.includes(todayIso)),
    [filteredAnchors, todayIso]
  );

  const completedTodayCount = completedTodayTasks.length + completedTodayAnchors.length;
  const openTodayCount = activeTodayTasks.length + activeTodayAnchors.length;

  const tomorrowTasks = useMemo(
    () =>
      tasks.filter(
        (t) => t.queueStatus !== 'pending_review' && t.scheduledDay === 'tomorrow'
      ),
    [tasks]
  );

  // Active goals for the currently selected pillar (or all pillars when 'All' is chosen)
  const visibleGoals = useMemo(() => {
    const sourcePillars = selectedPillar ? [selectedPillar] : activePillars;
    return sourcePillars.flatMap((p) =>
      p.goals.map((g) => ({
        pillarId: p.id,
        pillarName: p.name,
        goal: g,
      }))
    );
  }, [selectedPillar, activePillars]);

  // --- 1. Unified Top Input Bar (To-Do | Bulk List | Long-Term Goal) ---
  const [quickText, setQuickText] = useState('');
  const [entryMode, setEntryMode] = useState<'quest' | 'bulk' | 'goal'>('quest');
  const [bulkText, setBulkText] = useState('');
  const [parsingBulk, setParsingBulk] = useState(false);
  const [bulkNotice, setBulkNotice] = useState<string | null>(null);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTaskTitle, setEditTaskTitle] = useState('');

  const canSubmitQuick = quickText.trim().length >= 2;
  const bulkLineCount = useMemo(
    () =>
      bulkText
        .split(/\r?\n/)
        .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
        .filter((line) => line.length >= 2).length,
    [bulkText]
  );

  const totalTodayCount = openTodayCount + completedTodayCount;
  const todayCompletionPct =
    totalTodayCount > 0 ? Math.round((completedTodayCount / totalTodayCount) * 100) : 0;

  const detectedPreview = useMemo(() => {
    const trimmed = quickText.trim();
    if (trimmed.length < 2) return null;
    const pillarId =
      effectiveSelectedId !== 'all'
        ? effectiveSelectedId
        : inferPillarFromText(trimmed, activePillars);
    const pillarName = pillarNameById[pillarId] || 'Career';
    if (entryMode === 'goal') {
      return `${pillarName} · Long-Term Goal`;
    }
    const inferredFlow = inferFlowFromText(trimmed);
    const resolvedFlow = inferredFlow === 'anytime' ? inferCurrentFlowFallback() : inferredFlow;
    const day = inferScheduledDay(trimmed);
    return `${pillarName} · ${flowLabel(resolvedFlow)}${day === 'tomorrow' ? ' · Tomorrow' : ''}`;
  }, [quickText, entryMode, effectiveSelectedId, activePillars, pillarNameById]);

  // Collapsible Completed Today & Tomorrow drawers
  const [completedExpanded, setCompletedExpanded] = useState(false);
  const [showTomorrow, setShowTomorrow] = useState(false);

  // --- Best-Friend Micro-Celebration ---
  const [celebrationMsg, setCelebrationMsg] = useState<string | null>(null);
  const celebrationTimerRef = useRef<number | null>(null);

  const showMicroCelebration = (itemTitle: string, pillarId: string) => {
    const pName = pillarNameById[normalizePillarId(pillarId)] || 'Life';
    if (celebrationTimerRef.current) {
      window.clearTimeout(celebrationTimerRef.current);
    }
    setCelebrationMsg(pickQuestCelebration(itemTitle, pName));
    celebrationTimerRef.current = window.setTimeout(() => {
      setCelebrationMsg(null);
      celebrationTimerRef.current = null;
    }, 4200);
  };

  // --- Add Custom Pillar ---
  const [showAddPillar, setShowAddPillar] = useState(false);
  const [newPillarName, setNewPillarName] = useState('');

  // --- AI Helper 1: Break down a goal with Anbu ---
  const [showBreakDown, setShowBreakDown] = useState(false);
  const [broadGoal, setBroadGoal] = useState('');
  const [shapingGoal, setShapingGoal] = useState(false);
  const [shapedResult, setShapedResult] = useState<{
    goalTitle: string;
    pillarId: string;
    encouragement: string;
    steps: Array<{ text: string; flow: RhythmFlow }>;
  } | null>(null);

  // --- AI Helper 2: Lighten my day ---
  const [lighteningDay, setLighteningDay] = useState(false);
  const [lightenedPlan, setLightenedPlan] = useState<{
    reassurance: string;
    topThreeIds: string[];
    shiftIds: string[];
  } | null>(null);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickText.trim();
    if (cleaned.length < 2) return;
    if (entryMode === 'goal') {
      const pillarId =
        effectiveSelectedId !== 'all'
          ? effectiveSelectedId
          : inferPillarFromText(cleaned, activePillars);
      onAddPillarGoal(pillarId, cleaned);
    } else {
      // Allow quick semicolon-separated multi-item entry too!
      const items = cleaned
        .split(/;\s*/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2);
      if (items.length === 0) return;
      if (!canAddActiveQuests(items.length)) return;
      for (const item of items) {
        const pillarId =
          effectiveSelectedId !== 'all'
            ? effectiveSelectedId
            : inferPillarFromText(item, activePillars);
        const inferredFlow = inferFlowFromText(item);
        const flow: RhythmFlow =
          inferredFlow === 'anytime' ? inferCurrentFlowFallback() : inferredFlow;
        const scheduledDay = inferScheduledDay(item);
        onAddTask(item, flow, pillarId, 'manual', {
          queueStatus: 'approved',
          scheduledDay,
        });
      }
    }
    setQuickText('');
  };

  const handleBulkAddLines = () => {
    const lines = bulkText
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter((line) => line.length >= 2)
      .slice(0, 15);
    if (lines.length === 0) return;
    if (!canAddActiveQuests(lines.length)) return;
    for (const line of lines) {
      const pillarId =
        effectiveSelectedId !== 'all'
          ? effectiveSelectedId
          : inferPillarFromText(line, activePillars);
      const inferredFlow = inferFlowFromText(line);
      const flow: RhythmFlow =
        inferredFlow === 'anytime' ? inferCurrentFlowFallback() : inferredFlow;
      const scheduledDay = inferScheduledDay(line);
      onAddTask(line, flow, pillarId, 'manual', {
        queueStatus: 'approved',
        scheduledDay,
      });
    }
    setBulkText('');
    setBulkNotice(`Added ${lines.length} ${lines.length === 1 ? 'to-do' : 'to-dos'} to your list.`);
    window.setTimeout(() => setBulkNotice(null), 3200);
  };

  const handleSmartParseBulk = async () => {
    const raw = bulkText.trim();
    if (raw.length < 3 || parsingBulk) return;
    setParsingBulk(true);
    setBulkNotice(null);
    try {
      const parsed = await requestParseBulkTasks({
        text: raw,
        pillars: activePillars.map((p) => ({
          id: p.id,
          name: p.name,
          focusAreas: p.focusAreas,
        })),
      });
      if (parsed.length === 0) {
        handleBulkAddLines();
        return;
      }
      const itemsToAdd = parsed.slice(0, 15);
      if (!canAddActiveQuests(itemsToAdd.length)) return;
      for (const item of itemsToAdd) {
        const pillarId =
          effectiveSelectedId !== 'all' ? effectiveSelectedId : normalizePillarId(item.pillarId);
        const flow: RhythmFlow =
          item.flow === 'anytime' ? inferCurrentFlowFallback() : item.flow;
        onAddTask(item.title, flow, pillarId, 'manual', {
          queueStatus: 'approved',
          scheduledDay: inferScheduledDay(item.title),
        });
      }
      setBulkText('');
      setBulkNotice(`Anbu smart-sorted ${parsed.length} to-dos into your day!`);
      window.setTimeout(() => setBulkNotice(null), 3500);
    } catch {
      handleBulkAddLines();
    } finally {
      setParsingBulk(false);
    }
  };

  const handleSaveTaskTitleEdit = (taskId: string) => {
    const cleaned = editTaskTitle.trim();
    if (cleaned.length >= 2) {
      onUpdateTask(taskId, { title: cleaned.slice(0, 120) });
    }
    setEditingTaskId(null);
    setEditTaskTitle('');
  };

  const handleCreatePillar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPro && activePillars.length >= FREE_TIER_LIMITS.maxCorePillars) {
      onRequireUpgrade?.(
        'Custom Life Pillars are a Pro feature. Start your 7-day free trial to add unlimited pillars!'
      );
      return;
    }
    const cleaned = newPillarName.trim();
    if (cleaned.length < 2) return;
    onAddPillar({
      name: cleaned,
      intention: cleaned,
      focusAreas: [],
    });
    setNewPillarName('');
    setShowAddPillar(false);
  };

  const handleCycleTaskFlow = (task: RhythmTask) => {
    onUpdateTask(task.id, { flow: getNextFlow(task.flow) });
  };

  const handleCycleTaskPillar = (task: RhythmTask) => {
    if (activePillars.length === 0) return;
    const currentId = normalizePillarId(task.pillar);
    const idx = activePillars.findIndex((p) => p.id === currentId);
    const nextPillar = activePillars[(idx + 1) % activePillars.length];
    if (nextPillar) {
      onUpdateTask(task.id, { pillar: nextPillar.id });
    }
  };

  const handleCheckQuest = (task: RhythmTask) => {
    const becomingComplete = !task.completed;
    onToggleTask(task.id);
    if (becomingComplete) {
      showMicroCelebration(task.title, task.pillar);
    }
  };

  const handleCheckAnchor = (anchor: DailyAnchor) => {
    const becomingComplete = !anchor.completedDates.includes(todayIso);
    onToggleAnchorDate(anchor.id, todayIso);
    if (becomingComplete) {
      showMicroCelebration(anchor.title, anchor.pillar);
    }
  };

  const handleCheckGoal = (
    pillarId: string,
    goalId: string,
    goalTitle: string,
    wasCompleted: boolean
  ) => {
    onTogglePillarGoal(pillarId, goalId);
    if (!wasCompleted) {
      showMicroCelebration(goalTitle, pillarId);
    }
  };

  const handleBreakDownGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = broadGoal.trim();
    if (trimmed.length < 2) return;
    const detectedPillarId =
      effectiveSelectedId !== 'all'
        ? effectiveSelectedId
        : inferPillarFromText(trimmed, activePillars);
    const pillar = activePillars.find((p) => p.id === detectedPillarId) || activePillars[0];
    setShapingGoal(true);
    try {
      const res = await requestShapeGoalSteps({
        pillarName: pillar?.name || 'Life',
        goalText: trimmed,
        intention: pillar?.intention || `Momentum in ${pillar?.name || 'life'}`,
      });
      setShapedResult({
        goalTitle: trimmed,
        pillarId: pillar?.id || 'career',
        encouragement: res.encouragement,
        steps: res.steps.slice(0, 3).map((s) => ({
          text: s.title,
          flow: s.flow === 'anytime' ? inferCurrentFlowFallback() : s.flow,
        })),
      });
    } finally {
      setShapingGoal(false);
    }
  };

  const handleAddShapedQuests = () => {
    if (!shapedResult) return;
    if (!canAddActiveQuests(shapedResult.steps.length)) return;
    onAddPillarGoal(
      shapedResult.pillarId,
      shapedResult.goalTitle,
      shapedResult.steps.map((s) => ({ text: s.text }))
    );
    shapedResult.steps.forEach((s) => {
      onAddTask(s.text, s.flow, shapedResult.pillarId, 'manual', {
        queueStatus: 'approved',
        scheduledDay: 'today',
      });
    });
    setBroadGoal('');
    setShapedResult(null);
    setShowBreakDown(false);
  };

  const handleLightenMyDay = async () => {
    const allOpenToday = tasks.filter(
      (t) =>
        t.queueStatus !== 'pending_review' &&
        (t.scheduledDay || 'today') === 'today' &&
        !t.completed
    );
    if (allOpenToday.length === 0) {
      setLightenedPlan({
        reassurance: 'Your quest list is already super light — enjoy the breathing room!',
        topThreeIds: [],
        shiftIds: [],
      });
      return;
    }
    setLighteningDay(true);
    try {
      const latestMood = moodCheckIns[0]
        ? `${moodCheckIns[0].emotion} (${moodCheckIns[0].intensity}/10)`
        : 'steady';
      const res = await requestOptimizeDay({
        mood: latestMood,
        tasks: allOpenToday.map((t) => ({
          id: t.id,
          title: t.title,
          flow: t.flow,
          pillar: t.pillar,
          snoozeCount: t.snoozeCount,
        })),
        pillars: activePillars.map((p) => ({
          id: p.id,
          name: p.name,
          focusAreas: p.focusAreas,
        })),
      });
      setLightenedPlan({
        reassurance: res.summary,
        topThreeIds: res.priorityIds,
        shiftIds: res.deferIds,
      });
    } finally {
      setLighteningDay(false);
    }
  };

  const handleApplyLightenShift = () => {
    if (!lightenedPlan) return;
    const keepSet = new Set(lightenedPlan.topThreeIds);
    const toShift =
      lightenedPlan.shiftIds.length > 0
        ? lightenedPlan.shiftIds
        : tasks
            .filter(
              (t) =>
                t.queueStatus !== 'pending_review' &&
                (t.scheduledDay || 'today') === 'today' &&
                !t.completed &&
                !keepSet.has(t.id)
            )
            .map((t) => t.id);
    toShift.forEach((id) => onUpdateTask(id, { scheduledDay: 'tomorrow' }));
    setLightenedPlan(null);
    setShowTomorrow(true);
  };

  const highlightIds = new Set(lightenedPlan?.topThreeIds || []);

  return (
    <div className="space-y-6 pb-12 max-w-4xl mx-auto">
      {/* ── HEADER & TWO CLEAN AI HELPERS ── */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-sanctuary-deep tracking-tight">
          My Life
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowBreakDown((prev) => !prev)}
            className="inline-flex items-center gap-1.5 min-h-[40px] rounded-2xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-4 py-2 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-sanctuary-mist" />
            <span>Break down a goal with Anbu</span>
          </button>

          <button
            type="button"
            onClick={handleLightenMyDay}
            disabled={lighteningDay}
            className="inline-flex items-center gap-1.5 min-h-[40px] rounded-2xl bg-white hover:bg-sanctuary-paper border border-sanctuary-border text-sanctuary-deep px-4 py-2 text-xs font-semibold transition cursor-pointer disabled:opacity-55 whitespace-nowrap"
          >
            {lighteningDay ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-sanctuary-pine" />
            ) : (
              <Feather className="w-3.5 h-3.5 text-sanctuary-pine" />
            )}
            <span>{lighteningDay ? 'Picking top 3...' : 'Lighten my day'}</span>
          </button>
        </div>
      </header>

      {/* ── BEST-FRIEND MICRO-CELEBRATION BANNER ── */}
      {celebrationMsg && (
        <div
          role="status"
          className="rounded-2xl bg-sanctuary-deep text-sanctuary-light px-4 py-3 flex items-center justify-between gap-3"
        >
          <p className="text-xs sm:text-sm font-medium flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-sanctuary-dew shrink-0" />
            <span>{celebrationMsg}</span>
          </p>
          <button
            type="button"
            onClick={() => setCelebrationMsg(null)}
            aria-label="Dismiss celebration"
            className="p-1 text-sanctuary-mist hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ── 1. UNIFIED TO-DO LIST CREATOR (TO-DO | BULK LIST | LONG-TERM GOAL) ── */}
      <div className="rounded-3xl bg-white border border-sanctuary-border p-3 sm:p-4 space-y-2.5 transition focus-within:border-sanctuary-pine">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="radiogroup"
            aria-label="Creator mode"
            className="inline-flex items-center rounded-2xl bg-[#F4F2EC] p-1 border border-[#E2DDD2]"
          >
            <button
              type="button"
              role="radio"
              aria-checked={entryMode === 'quest'}
              onClick={() => setEntryMode('quest')}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                entryMode === 'quest'
                  ? 'bg-sanctuary-deep text-sanctuary-light'
                  : 'text-sanctuary-muted hover:text-sanctuary-deep'
              }`}
            >
              Quick To-Do
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={entryMode === 'bulk'}
              onClick={() => setEntryMode('bulk')}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                entryMode === 'bulk'
                  ? 'bg-sanctuary-deep text-sanctuary-light'
                  : 'text-sanctuary-muted hover:text-sanctuary-deep'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>Multi-Line List</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={entryMode === 'goal'}
              onClick={() => setEntryMode('goal')}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                entryMode === 'goal'
                  ? 'bg-sanctuary-deep text-sanctuary-light'
                  : 'text-sanctuary-muted hover:text-sanctuary-deep'
              }`}
            >
              Long-Term Goal
            </button>
          </div>

          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-sanctuary-subtle">
            <Mic className="w-3 h-3 text-sanctuary-pine shrink-0" />
            <span>Voice tip: Tell Anbu “Add X, Y, Z to my to-do list” or “Mark X done”</span>
          </span>
        </div>

        {entryMode === 'bulk' ? (
          <div className="space-y-2.5">
            <textarea
              rows={3}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={'Paste or type your to-do list (one per line, or brain-dump freely):\n- Reply to client email\n- 20 min evening walk\n- Pay electricity bill tomorrow'}
              aria-label="Multi-line to-do list input"
              className="w-full rounded-2xl border border-sanctuary-border bg-sanctuary-paper/65 px-3.5 py-2.5 text-sm text-sanctuary-deep placeholder:text-[#7D979E] focus:outline-none focus:border-sanctuary-pine focus:bg-white transition resize-y"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-sanctuary-subtle">
                {bulkLineCount > 0
                  ? `${bulkLineCount} ${bulkLineCount === 1 ? 'item' : 'items'} detected · auto-tagged by time & pillar`
                  : 'Paste notes, checklists, or messy brain-dumps — Anbu can auto-sort them.'}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSmartParseBulk}
                  disabled={parsingBulk || bulkText.trim().length < 3}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-2xl bg-sanctuary-paper hover:bg-sanctuary-tint border border-sanctuary-border text-sanctuary-deep px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-45 whitespace-nowrap"
                >
                  {parsingBulk ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-sanctuary-pine" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-sanctuary-pine" />
                  )}
                  <span>{parsingBulk ? 'Sorting...' : 'Smart Parse with Anbu'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleBulkAddLines}
                  disabled={bulkLineCount === 0 || parsingBulk}
                  className="min-h-[38px] inline-flex items-center gap-1 rounded-2xl bg-sanctuary-pine hover:bg-sanctuary-accent-hover text-white px-4 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add All{bulkLineCount > 0 ? ` (${bulkLineCount})` : ''}</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleQuickSubmit} className="space-y-1.5">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                placeholder={
                  entryMode === 'goal'
                    ? 'What long-term goal are you building toward?'
                    : 'Add a to-do for today (separate multiple with “;”)...'
                }
                aria-label={entryMode === 'goal' ? 'Add a long-term goal' : 'Add a to-do for today'}
                className="flex-1 min-w-0 rounded-2xl bg-sanctuary-paper/55 border border-sanctuary-border/75 px-3.5 py-2.5 text-sm sm:text-[15px] text-sanctuary-deep placeholder:text-[#7D979E] focus:outline-none focus:border-sanctuary-pine focus:bg-white transition"
              />

              <button
                type="submit"
                disabled={!canSubmitQuick}
                aria-label={entryMode === 'goal' ? 'Add goal' : 'Add to-do'}
                className="min-h-[42px] inline-flex items-center gap-1 rounded-2xl bg-sanctuary-pine hover:bg-sanctuary-accent-hover text-white px-4 py-2 text-xs font-semibold transition cursor-pointer disabled:opacity-40 shrink-0 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            {detectedPreview && (
              <p className="text-[11px] font-medium text-sanctuary-pine px-1">
                Auto-tagged: {detectedPreview}
              </p>
            )}
          </form>
        )}

        {bulkNotice && (
          <p className="text-xs font-semibold text-sanctuary-pine px-1">{bulkNotice}</p>
        )}
      </div>

      {/* ── AI HELPER 1: BREAK DOWN A GOAL ── */}
      {showBreakDown && (
        <section className="rounded-3xl bg-sanctuary-paper border border-sanctuary-border p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-sanctuary-deep">
              Break down a goal into 3 easy side quests
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowBreakDown(false);
                setShapedResult(null);
              }}
              aria-label="Close goal breakdown"
              className="p-1.5 text-sanctuary-muted hover:text-sanctuary-deep cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleBreakDownGoal} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={broadGoal}
              onChange={(e) => setBroadGoal(e.target.value)}
              placeholder="e.g., Ship my portfolio redesign or build a morning stretch habit"
              className="flex-1 min-w-0 rounded-2xl border border-sanctuary-mist bg-white px-4 py-2.5 text-sm text-sanctuary-deep focus:outline-none focus:border-sanctuary-pine"
            />
            <button
              type="submit"
              disabled={shapingGoal || broadGoal.trim().length < 2}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-2xl bg-sanctuary-pine hover:bg-sanctuary-accent-hover text-white px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
            >
              {shapingGoal ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Split into 3 Quests'}
            </button>
          </form>

          {shapedResult && (
            <div className="pt-3 border-t border-sanctuary-border space-y-3">
              <p className="text-sm text-sanctuary-deep">{shapedResult.encouragement}</p>
              <ul className="divide-y divide-[#E5ECEB]">
                {shapedResult.steps.map((step, idx) => (
                  <li key={idx} className="py-2 flex items-center justify-between gap-2 text-sm">
                    <span className="text-sanctuary-deep">
                      <strong className="text-sanctuary-pine mr-2 tabular-nums">{idx + 1}.</strong>
                      {step.text}
                    </span>
                    <span className="text-xs text-sanctuary-subtle shrink-0">{flowLabel(step.flow)}</span>
                  </li>
                ))}
              </ul>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShapedResult(null)}
                  className="text-xs font-semibold text-sanctuary-muted hover:text-sanctuary-deep cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={handleAddShapedQuests}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Add 3 Side Quests to Today</span>
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ── AI HELPER 2 RESULT: LIGHTEN MY DAY ── */}
      {lightenedPlan && (
        <section className="rounded-3xl bg-sanctuary-tint border border-sanctuary-mist p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm text-sanctuary-deep leading-relaxed">{lightenedPlan.reassurance}</p>
          <div className="flex items-center gap-2 shrink-0">
            {lightenedPlan.topThreeIds.length > 0 && activeTodayTasks.length > 3 && (
              <button
                type="button"
                onClick={handleApplyLightenShift}
                className="rounded-xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Keep top 3 &amp; shift rest
              </button>
            )}
            <button
              type="button"
              onClick={() => setLightenedPlan(null)}
              aria-label="Dismiss lighter plan"
              className="p-1.5 text-sanctuary-muted hover:text-sanctuary-deep cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* ── SIVAM INBOX (AUTO-CAPTURED FROM ANBU CHAT) ── */}
      {inboxTasks.length > 0 && (
        <section className="rounded-3xl bg-[#FBF7F0] border border-[#DFCEB5] p-5 space-y-2.5">
          <div className="flex items-center gap-2">
            <Inbox className="w-4 h-4 text-sanctuary-amber" />
            <h2 className="text-sm font-bold text-sanctuary-deep">
              Anbu Inbox · <span className="tabular-nums">{inboxTasks.length}</span> from chat
            </h2>
          </div>

          <ul className="divide-y divide-[#ECE1D1]">
            {inboxTasks.map((task) => (
              <li
                key={task.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-sanctuary-deep">{task.title}</p>
                  <p className="text-xs text-sanctuary-subtle">
                    {flowLabel(task.flow)} ·{' '}
                    {pillarNameById[normalizePillarId(task.pillar)] || task.pillar}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (!canAddActiveQuests(1)) return;
                      onApproveQueuedTask(task.id);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#DFCEB5] bg-white hover:bg-[#FAF0EC] text-[#7E4332] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Dismiss</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ── 2. INTERACTIVE PILLAR PILL BAR + ACTIVE GOALS (NO REDUNDANT ADD BUTTON) ── */}
      <section className="space-y-3.5">
        <div
          role="tablist"
          aria-label="Life Pillars"
          className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
        >
          <button
            type="button"
            role="tab"
            aria-selected={effectiveSelectedId === 'all'}
            onClick={() => setSelectedPillarId('all')}
            className={`min-h-[38px] inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer whitespace-nowrap shrink-0 border ${
              effectiveSelectedId === 'all'
                ? 'bg-sanctuary-deep text-sanctuary-light border-sanctuary-deep'
                : 'bg-white text-sanctuary-deep border-sanctuary-border hover:bg-sanctuary-paper'
            }`}
          >
            <span>All</span>
          </button>

          {activePillars.map((pillar) => {
            const pulse = pulseByPillarId[pillar.id] || 'Steady';
            const isSelected = effectiveSelectedId === pillar.id;
            return (
              <button
                key={pillar.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                title={`${pillar.name} — ${pulse}`}
                onClick={() => setSelectedPillarId(pillar.id)}
                className={`min-h-[38px] inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer whitespace-nowrap shrink-0 border ${
                  isSelected
                    ? 'bg-sanctuary-deep text-sanctuary-light border-sanctuary-deep'
                    : 'bg-white text-sanctuary-deep border-sanctuary-border hover:bg-sanctuary-paper'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isSelected
                      ? pulse === 'Needs Care'
                        ? 'bg-[#E9B09A]'
                        : pulse === 'Thriving'
                        ? 'bg-[#8FD4B1]'
                        : 'bg-[#A8D5D8]'
                      : pulseDotClass(pulse)
                  }`}
                />
                <span>{pillar.name}</span>
                <span
                  className={`text-[11px] font-medium ${
                    isSelected ? 'text-[#C5DCDE]' : pulseTextClass(pulse)
                  }`}
                >
                  {pulse}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              if (!isPro && activePillars.length >= FREE_TIER_LIMITS.maxCorePillars) {
                onRequireUpgrade?.(
                  'Custom Life Pillars are a Pro feature. Start your 7-day free trial to add unlimited pillars!'
                );
                return;
              }
              setShowAddPillar((prev) => !prev);
            }}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-sanctuary-pine hover:text-sanctuary-deep bg-sanctuary-paper hover:bg-sanctuary-tint border border-dashed border-sanctuary-mist transition cursor-pointer whitespace-nowrap shrink-0"
          >
            {!isPro && activePillars.length >= FREE_TIER_LIMITS.maxCorePillars ? (
              <Lock className="w-3.5 h-3.5 text-amber-600" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            <span>Add Pillar</span>
            {!isPro && activePillars.length >= FREE_TIER_LIMITS.maxCorePillars && (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-100 border border-amber-300 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                <Crown className="w-2.5 h-2.5 text-amber-600" />
                Pro
              </span>
            )}
          </button>
        </div>

        {/* Inline Add Custom Pillar Drawer */}
        {showAddPillar && (
          <form
            onSubmit={handleCreatePillar}
            className="rounded-2xl bg-sanctuary-paper border border-sanctuary-border p-4 space-y-2.5"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {CUSTOM_PILLAR_IDEAS.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => setNewPillarName(idea)}
                  className="rounded-xl border border-sanctuary-mist bg-white hover:bg-sanctuary-tint px-2.5 py-1 text-xs font-medium text-sanctuary-deep cursor-pointer"
                >
                  + {idea}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                required
                value={newPillarName}
                onChange={(e) => setNewPillarName(e.target.value)}
                placeholder="Pillar name (e.g., Hobbies, Finance)"
                className="flex-1 min-w-0 rounded-xl border border-sanctuary-mist bg-white px-3.5 py-2 text-sm text-sanctuary-deep focus:outline-none focus:border-sanctuary-pine"
              />
              <button
                type="submit"
                disabled={newPillarName.trim().length < 2}
                className="rounded-xl bg-sanctuary-deep text-sanctuary-light px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => setShowAddPillar(false)}
                aria-label="Cancel add pillar"
                className="p-2 text-sanctuary-subtle hover:text-sanctuary-deep cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* Active Goals Strip for the Currently Selected Pillar */}
        <div className="rounded-3xl bg-sanctuary-paper/85 border border-sanctuary-border px-5 py-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Target className="w-4 h-4 text-sanctuary-pine shrink-0" />
              <h2 className="text-sm font-bold text-sanctuary-deep truncate">
                {selectedPillar ? `${selectedPillar.name} Goals` : 'Active Goals'}
              </h2>
              {selectedPillar && (
                <span
                  className={`text-xs font-semibold ${pulseTextClass(
                    pulseByPillarId[selectedPillar.id] || 'Steady'
                  )}`}
                >
                  · {pulseByPillarId[selectedPillar.id] || 'Steady'}
                </span>
              )}
            </div>

            {selectedPillar && !selectedPillar.isCore && (
              <button
                type="button"
                onClick={() => {
                  onToggleArchivePillar(selectedPillar.id);
                  setSelectedPillarId('all');
                }}
                title="Archive custom pillar"
                className="inline-flex items-center gap-1 text-xs text-sanctuary-subtle hover:text-sanctuary-amber-dark cursor-pointer shrink-0"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>Archive</span>
              </button>
            )}
          </div>

          {visibleGoals.length === 0 ? (
            <p className="text-xs text-sanctuary-subtle">
              No active goals here yet — switch the top bar to “Long-Term Goal” to add one.
            </p>
          ) : (
            <ul className="divide-y divide-[#E7E3D9]">
              {visibleGoals.map(({ pillarId, pillarName, goal }) => (
                <li
                  key={goal.id}
                  className="py-2.5 first:pt-0.5 last:pb-0.5 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() =>
                      handleCheckGoal(pillarId, goal.id, goal.title, goal.completed)
                    }
                    className="flex items-start gap-2.5 text-left flex-1 min-w-0 cursor-pointer"
                  >
                    {goal.completed ? (
                      <CheckCircle2 className="w-4 h-4 text-sanctuary-pine shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-4 h-4 text-sanctuary-mist shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p
                        className={`text-sm leading-snug ${
                          goal.completed
                            ? 'line-through text-sanctuary-subtle'
                            : 'font-medium text-sanctuary-deep'
                        }`}
                      >
                        {goal.title}
                      </p>
                      {!selectedPillar && (
                        <p className="text-[11px] text-sanctuary-subtle mt-0.5">{pillarName}</p>
                      )}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePillarGoal(pillarId, goal.id)}
                    aria-label="Delete goal"
                    className="p-1 text-[#A4B7BC] hover:text-sanctuary-amber-dark shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {archivedPillars.length > 0 && (
            <div className="pt-2 border-t border-[#E7E3D9] flex flex-wrap items-center gap-2 text-xs text-sanctuary-subtle">
              <span>Archived:</span>
              {archivedPillars.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onToggleArchivePillar(p.id)}
                  className="underline hover:text-sanctuary-deep cursor-pointer"
                >
                  Restore {p.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── 3. TODAY'S TO-DO LIST WITH PROGRESS BAR & 1-TAP INLINE EDITING ── */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="font-serif text-2xl font-semibold text-sanctuary-deep">
            {selectedPillar ? `${selectedPillar.name} To-Dos` : 'Today’s To-Do List'}
          </h2>
          <span className="text-xs font-semibold text-sanctuary-subtle tabular-nums">
            {totalTodayCount === 0
              ? 'All clear'
              : `${completedTodayCount} of ${totalTodayCount} done (${todayCompletionPct}%)`}
            {!isPro && (
              <span className="ml-2 text-sanctuary-pine">
                · {activeQuestCount}/{FREE_TIER_LIMITS.maxActiveQuests} active
              </span>
            )}
          </span>
        </div>

        {totalTodayCount > 0 && (
          <div className="w-full h-2 rounded-full bg-[#E5ECEB] overflow-hidden" aria-label={`Today progress ${todayCompletionPct}%`}>
            <div
              className="h-full rounded-full bg-sanctuary-pine transition-all duration-300"
              style={{ width: `${todayCompletionPct}%` }}
            />
          </div>
        )}

        <div className="rounded-3xl bg-white border border-sanctuary-border px-5 py-1.5">
          {openTodayCount === 0 ? (
            <div className="py-7 text-center space-y-1.5">
              <p className="text-sm font-medium text-sanctuary-deep">
                {completedTodayCount > 0
                  ? 'You knocked out every to-do here today!'
                  : selectedPillar
                  ? `No open to-dos under ${selectedPillar.name} yet.`
                  : 'All clear for today — add one quick to-do above or tell Anbu by voice.'}
              </p>
              {selectedPillar && (
                <button
                  type="button"
                  onClick={() => setSelectedPillarId('all')}
                  className="text-xs font-semibold text-sanctuary-pine hover:underline cursor-pointer"
                >
                  View all pillars
                </button>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-[#EEF3F2]">
              {activeTodayTasks.map((task) => {
                const isTopPick = highlightIds.has(task.id);
                const isEditingTask = editingTaskId === task.id;
                const pillarLabel =
                  pillarNameById[normalizePillarId(task.pillar)] || task.pillar;
                return (
                  <li
                    key={task.id}
                    className={`py-4 flex items-center justify-between gap-3 ${
                      isTopPick ? 'bg-sanctuary-tint -mx-3 px-3 rounded-2xl' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3.5 flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => handleCheckQuest(task)}
                        aria-label={`Complete to-do: ${task.title}`}
                        className="mt-0.5 text-sanctuary-mist hover:text-sanctuary-pine transition cursor-pointer shrink-0"
                      >
                        <Circle className="w-5 h-5" />
                      </button>

                      <div className="min-w-0 flex-1">
                        {isEditingTask ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              autoFocus
                              value={editTaskTitle}
                              onChange={(e) => setEditTaskTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSaveTaskTitleEdit(task.id);
                                } else if (e.key === 'Escape') {
                                  setEditingTaskId(null);
                                }
                              }}
                              className="flex-1 min-w-0 rounded-xl border border-sanctuary-pine bg-sanctuary-paper px-2.5 py-1 text-sm text-sanctuary-deep focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveTaskTitleEdit(task.id)}
                              aria-label="Save to-do title"
                              className="p-1 text-sanctuary-pine hover:text-sanctuary-deep cursor-pointer"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingTaskId(null)}
                              aria-label="Cancel edit"
                              className="p-1 text-sanctuary-subtle hover:text-sanctuary-deep cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleCheckQuest(task)}
                            className="text-left text-sm sm:text-[15px] font-medium text-sanctuary-deep hover:text-sanctuary-pine transition leading-snug cursor-pointer"
                          >
                            {task.title}
                          </button>
                        )}

                        {/* 1-Tap Clickable Time · Pillar Subtitle */}
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-sanctuary-subtle">
                          <button
                            type="button"
                            onClick={() => handleCycleTaskFlow(task)}
                            title="Tap to switch Morning / Afternoon / Evening"
                            className="rounded-md px-1.5 py-0.5 -ml-1.5 hover:bg-sanctuary-tint hover:text-sanctuary-deep font-medium transition cursor-pointer"
                          >
                            {flowLabel(task.flow)}
                          </button>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => handleCycleTaskPillar(task)}
                            title="Tap to switch Life Pillar"
                            className="rounded-md px-1.5 py-0.5 hover:bg-sanctuary-tint hover:text-sanctuary-deep font-medium transition cursor-pointer"
                          >
                            {pillarLabel}
                          </button>
                          {isTopPick && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-sanctuary-pine">Top 3</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTaskId(task.id);
                          setEditTaskTitle(task.title);
                        }}
                        aria-label="Edit to-do title"
                        title="Edit title"
                        className="p-1.5 text-[#8BA1A7] hover:text-sanctuary-deep cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateTask(task.id, { scheduledDay: 'tomorrow' })}
                        className="inline-flex items-center gap-1 rounded-xl border border-sanctuary-border hover:bg-sanctuary-paper px-2.5 py-1.5 text-xs font-medium text-sanctuary-muted hover:text-sanctuary-deep transition cursor-pointer whitespace-nowrap"
                      >
                        <span>Tomorrow</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        aria-label="Delete to-do"
                        className="p-1.5 text-[#B0C2C6] hover:text-sanctuary-amber-dark cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                );
              })}

              {/* Active Daily Anchors */}
              {activeTodayAnchors.map((anchor) => (
                <li key={anchor.id} className="py-4 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => handleCheckAnchor(anchor)}
                    className="flex items-start gap-3.5 text-left flex-1 min-w-0 cursor-pointer group"
                  >
                    <Circle className="w-5 h-5 text-[#DFCEB5] group-hover:text-sanctuary-amber transition shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-sm sm:text-[15px] font-medium text-sanctuary-deep leading-snug">
                        {anchor.title}
                      </p>
                      <p className="text-xs text-sanctuary-subtle mt-1 inline-flex items-center gap-1">
                        <Repeat className="w-3 h-3 text-sanctuary-amber" />
                        <span>
                          Daily ·{' '}
                          {pillarNameById[normalizePillarId(anchor.pillar)] || anchor.pillar}
                        </span>
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteAnchor(anchor.id)}
                    aria-label="Delete daily anchor"
                    className="p-1.5 text-[#B0C2C6] hover:text-sanctuary-amber-dark cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* ── COLLAPSIBLE "COMPLETED TODAY" DRAWER ── */}
        {completedTodayCount > 0 && (
          <div className="rounded-2xl bg-sanctuary-paper border border-sanctuary-border px-5 py-3.5 space-y-2.5">
            <button
              type="button"
              onClick={() => setCompletedExpanded((prev) => !prev)}
              aria-expanded={completedExpanded}
              className="w-full flex items-center justify-between text-left cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 text-xs font-bold text-sanctuary-deep">
                {completedExpanded ? (
                  <ChevronDown className="w-4 h-4 text-sanctuary-pine" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-sanctuary-pine" />
                )}
                <span>Completed Today</span>
                <span className="font-medium text-sanctuary-pine tabular-nums">
                  · {completedTodayCount}
                </span>
              </span>
              <span className="text-xs font-semibold text-sanctuary-muted">
                {completedExpanded ? 'Hide' : 'Show'}
              </span>
            </button>

            {completedExpanded && (
              <ul className="divide-y divide-[#E7E3D9] pt-1">
                {completedTodayTasks.map((task) => (
                  <li key={task.id} className="py-2.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => handleCheckQuest(task)}
                      className="flex items-start gap-3 text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4 text-sanctuary-pine shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-sm line-through text-[#7B9299] leading-snug">
                          {task.title}
                        </p>
                        <p className="text-[11px] text-sanctuary-subtle">
                          {flowLabel(task.flow)} ·{' '}
                          {pillarNameById[normalizePillarId(task.pillar)] || task.pillar}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
                      aria-label="Delete completed quest"
                      className="p-1 text-[#A4B7BC] hover:text-sanctuary-amber-dark cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}

                {completedTodayAnchors.map((anchor) => (
                  <li key={anchor.id} className="py-2.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => handleCheckAnchor(anchor)}
                      className="flex items-start gap-3 text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4 text-sanctuary-pine shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-sm line-through text-[#7B9299] leading-snug">
                          {anchor.title}
                        </p>
                        <p className="text-[11px] text-sanctuary-subtle">
                          Daily ·{' '}
                          {pillarNameById[normalizePillarId(anchor.pillar)] || anchor.pillar}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAnchor(anchor.id)}
                      aria-label="Delete completed anchor"
                      className="p-1 text-[#A4B7BC] hover:text-sanctuary-amber-dark cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Quiet Tomorrow Strip */}
        {tomorrowTasks.length > 0 && (
          <div className="rounded-2xl bg-white border border-sanctuary-border px-5 py-3.5 space-y-2.5">
            <button
              type="button"
              onClick={() => setShowTomorrow((prev) => !prev)}
              aria-expanded={showTomorrow}
              className="w-full flex items-center justify-between text-left cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 text-xs font-bold text-sanctuary-deep">
                {showTomorrow ? (
                  <ChevronDown className="w-4 h-4 text-sanctuary-subtle" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-sanctuary-subtle" />
                )}
                <span>Shifted to Tomorrow</span>
                <span className="font-medium text-sanctuary-subtle tabular-nums">
                  · {tomorrowTasks.length}
                </span>
              </span>
              <span className="text-xs font-semibold text-sanctuary-pine">
                {showTomorrow ? 'Hide' : 'View'}
              </span>
            </button>

            {showTomorrow && (
              <ul className="divide-y divide-[#EEF3F2]">
                {tomorrowTasks.map((task) => (
                  <li
                    key={task.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-sm text-sanctuary-deep"
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate">{task.title}</p>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-sanctuary-subtle">
                        <button
                          type="button"
                          onClick={() => handleCycleTaskFlow(task)}
                          title="Tap to switch time of day"
                          className="hover:text-sanctuary-deep hover:underline cursor-pointer"
                        >
                          {flowLabel(task.flow)}
                        </button>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => handleCycleTaskPillar(task)}
                          title="Tap to switch pillar"
                          className="hover:text-sanctuary-deep hover:underline cursor-pointer"
                        >
                          {pillarNameById[normalizePillarId(task.pillar)] || task.pillar}
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => onUpdateTask(task.id, { scheduledDay: 'today' })}
                        className="text-xs font-semibold text-sanctuary-pine hover:text-sanctuary-deep cursor-pointer whitespace-nowrap"
                      >
                        Move to Today
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        aria-label="Delete tomorrow quest"
                        className="p-1 text-[#A4B7BC] hover:text-sanctuary-amber-dark cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
