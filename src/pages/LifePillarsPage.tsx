import React, { useMemo, useState } from 'react';
import {
  Archive,
  Award,
  Briefcase,
  CheckCircle2,
  Circle,
  Compass,
  Edit3,
  HeartPulse,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  Wallet,
  Wand2,
  X,
} from 'lucide-react';
import type {
  DailyAnchor,
  JournalEntry,
  LifePillar,
  MoodCheckIn,
  NavPage,
  PillarGoal,
  PillarPulse,
  ResilienceReceipt,
  RhythmFlow,
  RhythmTask,
} from '../types';
import {
  computePillarPulse,
  getCurrentWeekDates,
  normalizePillarId,
} from '../services/anbuAgent';
import {
  requestHolisticBalanceInsight,
  requestShapeGoalSteps,
  type HolisticBalanceResult,
  type ShapedGoalResult,
} from '../services/sivamBrain';

interface LifePillarsPageProps {
  userName: string;
  language: string;
  pillars: LifePillar[];
  tasks: RhythmTask[];
  anchors: DailyAnchor[];
  receipts: ResilienceReceipt[];
  journals: JournalEntry[];
  moodCheckIns: MoodCheckIn[];
  onAddPillar: (input: { name: string; intention: string; focusAreas: string[] }) => void;
  onUpdatePillar: (
    pillarId: string,
    patch: { name?: string; intention?: string; focusAreas?: string[] }
  ) => void;
  onToggleArchivePillar: (pillarId: string) => void;
  onAddPillarGoal: (
    pillarId: string,
    title: string,
    steps?: Array<{ text: string }>
  ) => void;
  onTogglePillarGoal: (pillarId: string, goalId: string) => void;
  onTogglePillarGoalStep: (pillarId: string, goalId: string, stepId: string) => void;
  onDeletePillarGoal: (pillarId: string, goalId: string) => void;
  onSendStepToRhythm: (title: string, flow: RhythmFlow, pillarId: string) => void;
  onNavigate: (page: NavPage) => void;
}

const PULSE_STYLES: Record<PillarPulse, { bg: string; text: string; dot: string }> = {
  Thriving: {
    bg: 'bg-sanctuary-pine/14 border-sanctuary-pine/30',
    text: 'text-sanctuary-deep',
    dot: 'bg-sanctuary-pine',
  },
  Steady: {
    bg: 'bg-sanctuary-mist/35 border-[#8FB2B1]/45',
    text: 'text-[#2F535D]',
    dot: 'bg-[#5F8E93]',
  },
  'Needs Care': {
    bg: 'bg-sanctuary-amber/14 border-sanctuary-amber/30',
    text: 'text-[#8E5340]',
    dot: 'bg-sanctuary-amber',
  },
  Quiet: {
    bg: 'bg-sanctuary-dew/55 border-[#D6C5AA]',
    text: 'text-[#6A6358]',
    dot: 'bg-[#9A8F7E]',
  },
};

const CUSTOM_PILLAR_PRESETS = [
  {
    name: 'Relationships',
    intention: 'Unrushed presence with people who genuinely nourish my heart.',
    focusAreas: 'Family calls, Close friends, Healthy boundaries',
  },
  {
    name: 'Hobbies',
    intention: 'Play, curiosity, and joy with zero productivity scorecards.',
    focusAreas: 'Creative play, Reading, Music',
  },
  {
    name: 'Creativity',
    intention: 'Making things that feel honest and alive, even in small rough drafts.',
    focusAreas: 'Writing, Design, Side experiments',
  },
  {
    name: 'Learning',
    intention: 'Curiosity, steady skill building, and exploring new ideas without pressure.',
    focusAreas: 'Reading, Courses, Practice projects',
  },
  {
    name: 'Spirituality',
    intention: 'Grounding in gratitude, stillness, and deeper meaning.',
    focusAreas: 'Gratitude, Stillness, Nature walks',
  },
];

function getPillarIcon(pillarId: string) {
  if (pillarId === 'career') return <Briefcase className="w-4 h-4" />;
  if (pillarId === 'health') return <HeartPulse className="w-4 h-4" />;
  if (pillarId === 'finance') return <Wallet className="w-4 h-4" />;
  if (pillarId === 'mind') return <Sparkles className="w-4 h-4" />;
  return <Layers className="w-4 h-4" />;
}

export const LifePillarsPage: React.FC<LifePillarsPageProps> = ({
  userName,
  language,
  pillars,
  tasks,
  anchors,
  receipts,
  journals,
  moodCheckIns,
  onAddPillar,
  onUpdatePillar,
  onToggleArchivePillar,
  onAddPillarGoal,
  onTogglePillarGoal,
  onTogglePillarGoalStep,
  onDeletePillarGoal,
  onSendStepToRhythm,
  onNavigate,
}) => {
  const [showAddPillar, setShowAddPillar] = useState(false);
  const [newName, setNewName] = useState('');
  const [newIntention, setNewIntention] = useState('');
  const [newFocusText, setNewFocusText] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [editingPillarId, setEditingPillarId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editIntention, setEditIntention] = useState('');
  const [editFocusText, setEditFocusText] = useState('');

  const [goalDrafts, setGoalDrafts] = useState<Record<string, string>>({});

  // Holistic Balance Insight state
  const [balanceInsight, setBalanceInsight] = useState<HolisticBalanceResult | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(false);

  // "Shape with Anbu" modal/panel state
  const [shapingPillar, setShapingPillar] = useState<LifePillar | null>(null);
  const [shapeGoalInput, setShapeGoalInput] = useState('');
  const [shapeLoading, setShapeLoading] = useState(false);
  const [shapedResult, setShapedResult] = useState<ShapedGoalResult | null>(null);
  const [sentStepIdx, setSentStepIdx] = useState<Record<number, boolean>>({});
  const [savedAsGoal, setSavedAsGoal] = useState(false);

  const weekIsoSet = useMemo(() => new Set(getCurrentWeekDates().map((d) => d.iso)), []);

  const activePillars = useMemo(() => pillars.filter((p) => !p.archived), [pillars]);
  const archivedPillars = useMemo(() => pillars.filter((p) => p.archived), [pillars]);

  const pillarMetrics = useMemo(() => {
    const map: Record<
      string,
      {
        pulse: PillarPulse;
        completedTasks: RhythmTask[];
        openTasks: RhythmTask[];
        anchorCheckInsThisWeek: number;
        pillarReceipts: ResilienceReceipt[];
      }
    > = {};

    for (const p of pillars) {
      const pTasks = tasks.filter(
        (t) => normalizePillarId(t.pillar) === p.id && t.queueStatus !== 'pending_review'
      );
      const completedTasks = pTasks.filter((t) => t.completed);
      const openTasks = pTasks.filter((t) => !t.completed);
      const anchorCheckInsThisWeek = anchors
        .filter((a) => normalizePillarId(a.pillar) === p.id)
        .reduce((acc, a) => acc + a.completedDates.filter((d) => weekIsoSet.has(d)).length, 0);
      const pillarReceipts = receipts.filter((r) => normalizePillarId(r.pillar) === p.id);
      const pulse = computePillarPulse(p, tasks, anchors, receipts, journals);

      map[p.id] = {
        pulse,
        completedTasks,
        openTasks,
        anchorCheckInsThisWeek,
        pillarReceipts,
      };
    }
    return map;
  }, [pillars, tasks, anchors, receipts, journals, weekIsoSet]);

  const handleRefreshBalance = async () => {
    setBalanceLoading(true);
    try {
      const latestMood = moodCheckIns[0]
        ? `${moodCheckIns[0].emotion} (${moodCheckIns[0].intensity}/10)`
        : 'steady / reflective';
      const result = await requestHolisticBalanceInsight({
        userName: userName || 'Friend',
        moodSummary: latestMood,
        language,
        pillars: activePillars.map((p) => {
          const m = pillarMetrics[p.id];
          return {
            name: p.name,
            pulse: m?.pulse || 'Quiet',
            intention: p.intention,
            openGoals: p.goals.filter((g) => !g.completed).length,
            completedTasks: m?.completedTasks.length || 0,
            pendingTasks: m?.openTasks.length || 0,
            recentWins: (m?.pillarReceipts.length || 0) + (m?.anchorCheckInsThisWeek || 0),
          };
        }),
      });
      setBalanceInsight(result);
    } finally {
      setBalanceLoading(false);
    }
  };

  const handleCreateCustomPillar = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newName.trim();
    if (!title) return;
    const focusAreas = newFocusText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6);
    onAddPillar({
      name: title,
      intention:
        newIntention.trim() || `Nurture ${title.toLowerCase()} with steady care and zero guilt.`,
      focusAreas,
    });
    setNewName('');
    setNewIntention('');
    setNewFocusText('');
    setShowAddPillar(false);
  };

  const startEditPillar = (p: LifePillar) => {
    setEditingPillarId(p.id);
    setEditName(p.name);
    setEditIntention(p.intention);
    setEditFocusText(p.focusAreas.join(', '));
  };

  const handleSaveEditPillar = (pillarId: string, isCore: boolean) => {
    const focusAreas = editFocusText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6);
    onUpdatePillar(pillarId, {
      ...(isCore ? {} : { name: editName.trim() || undefined }),
      intention: editIntention.trim(),
      focusAreas,
    });
    setEditingPillarId(null);
  };

  const handleAddGoal = (pillarId: string) => {
    const title = (goalDrafts[pillarId] || '').trim();
    if (!title) return;
    onAddPillarGoal(pillarId, title);
    setGoalDrafts((prev) => ({ ...prev, [pillarId]: '' }));
  };

  const openShapeWithAnbu = (pillar: LifePillar) => {
    setShapingPillar(pillar);
    setShapeGoalInput('');
    setShapedResult(null);
    setSentStepIdx({});
    setSavedAsGoal(false);
  };

  const handleRunShapeGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shapingPillar || !shapeGoalInput.trim()) return;
    setShapeLoading(true);
    setSentStepIdx({});
    setSavedAsGoal(false);
    try {
      const res = await requestShapeGoalSteps({
        pillarName: shapingPillar.name,
        goalText: shapeGoalInput.trim(),
        intention: shapingPillar.intention,
      });
      setShapedResult(res);
    } finally {
      setShapeLoading(false);
    }
  };

  const handleSendAllShapedToRhythm = () => {
    if (!shapingPillar || !shapedResult) return;
    shapedResult.steps.forEach((step, idx) => {
      if (!sentStepIdx[idx]) {
        onSendStepToRhythm(step.title, step.flow, shapingPillar.id);
      }
    });
    const nextSent: Record<number, boolean> = {};
    shapedResult.steps.forEach((_, idx) => {
      nextSent[idx] = true;
    });
    setSentStepIdx(nextSent);
  };

  const handleSaveShapedAsGoal = () => {
    if (!shapingPillar || !shapedResult || !shapeGoalInput.trim() || savedAsGoal) return;
    onAddPillarGoal(
      shapingPillar.id,
      shapeGoalInput.trim(),
      shapedResult.steps.map((s) => ({ text: s.title }))
    );
    setSavedAsGoal(true);
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-sanctuary-pine">
            Zero-Guilt Life Architecture
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-sanctuary-deep mt-1">
            Life Pillars
          </h1>
          <p className="text-sm text-sanctuary-muted mt-1 max-w-2xl">
            Career, Health, Finance, and Mind anchor your foundation—add any personal pillar like
            Hobbies, Learning, or Relationships and Anbu will weave it into your daily rhythm automatically.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => onNavigate('rhythm')}
            className="inline-flex items-center gap-1.5 rounded-full border border-sanctuary-mist bg-sanctuary-paper hover:bg-white px-4 py-2 text-xs font-semibold text-sanctuary-deep transition"
          >
            <Compass className="w-3.5 h-3.5 text-sanctuary-pine" />
            Open Rhythm & Tasks
          </button>
          <button
            type="button"
            onClick={() => setShowAddPillar((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-full bg-sanctuary-deep hover:bg-[#1B3741] text-sanctuary-light px-4 py-2 text-xs font-semibold shadow-sm transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Pillar
          </button>
        </div>
      </div>

      {/* Holistic Balance Insight (Gemini 2.5 Flash) */}
      <div className="rounded-3xl border border-sanctuary-mist/80 bg-gradient-to-br from-sanctuary-paper via-[#F2F7F6] to-sanctuary-dew/45 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sanctuary-pine/15 border border-sanctuary-pine/25 flex items-center justify-center text-sanctuary-deep shrink-0">
              <Sparkles className="w-5 h-5 text-sanctuary-pine" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-bold text-sanctuary-deep">
                  Anbu’s Holistic Balance Insight
                </h2>
                <span className="text-[11px] font-medium text-sanctuary-muted">
                  · {activePillars.length} active pillars in sync
                </span>
              </div>
              {balanceInsight ? (
                <div className="mt-2 space-y-1.5">
                  <p className="text-sm text-sanctuary-deep leading-relaxed">
                    {balanceInsight.observation}
                  </p>
                  {balanceInsight.gentleAdjustment && (
                    <p className="text-xs font-medium text-sanctuary-pine">
                      Gentle suggestion: {balanceInsight.gentleAdjustment}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-sanctuary-muted mt-1.5 leading-relaxed">
                  Tap refresh to let Anbu read the rhythm across all your Core and Custom Pillars—spotting quiet wins or areas that deserve gentle care, without guilt.
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleRefreshBalance}
            disabled={balanceLoading}
            className="inline-flex items-center gap-1.5 self-start shrink-0 rounded-full border border-sanctuary-pine/35 bg-white/80 hover:bg-white px-3.5 py-2 text-xs font-semibold text-sanctuary-deep disabled:opacity-60 transition"
          >
            {balanceLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-sanctuary-pine" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5 text-sanctuary-pine" />
            )}
            {balanceInsight ? 'Refresh Insight' : 'Sense Balance'}
          </button>
        </div>
      </div>

      {/* Add Custom Pillar Drawer/Form */}
      {showAddPillar && (
        <form
          onSubmit={handleCreateCustomPillar}
          className="rounded-3xl border border-sanctuary-pine/35 bg-sanctuary-paper p-5 sm:p-6 shadow-md space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-serif text-xl font-semibold text-sanctuary-deep">
                Create a Custom Life Pillar
              </h3>
              <p className="text-xs text-sanctuary-muted mt-0.5">
                Immediately available in Anbu chat, Rhythm & Tasks, and Journal reflections.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddPillar(false)}
              className="p-1.5 rounded-full text-sanctuary-muted hover:bg-sanctuary-dew/60"
              aria-label="Close add pillar form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Quick starter presets */}
          <div className="flex flex-wrap gap-2">
            {CUSTOM_PILLAR_PRESETS.filter(
              (preset) =>
                !pillars.some((p) => p.name.toLowerCase() === preset.name.toLowerCase())
            ).map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => {
                  setNewName(preset.name);
                  setNewIntention(preset.intention);
                  setNewFocusText(preset.focusAreas);
                }}
                className="rounded-xl border border-sanctuary-mist bg-white/80 hover:bg-sanctuary-dew/40 px-3 py-1.5 text-xs font-medium text-sanctuary-deep transition"
              >
                + {preset.name}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-sanctuary-muted mb-1">
                Pillar Title
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g., Relationships, Hobbies, Creativity"
                className="w-full rounded-2xl border border-sanctuary-mist bg-white px-3.5 py-2.5 text-sm text-sanctuary-deep placeholder:text-[#8DA3AA] focus:outline-none focus:border-sanctuary-pine"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-sanctuary-muted mb-1">
                Focus Areas (comma separated, optional)
              </label>
              <input
                type="text"
                value={newFocusText}
                onChange={(e) => setNewFocusText(e.target.value)}
                placeholder="e.g., Savings, Monthly check-in, Debt-free calm"
                className="w-full rounded-2xl border border-sanctuary-mist bg-white px-3.5 py-2.5 text-sm text-sanctuary-deep placeholder:text-[#8DA3AA] focus:outline-none focus:border-sanctuary-pine"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-sanctuary-muted mb-1">
              Core Intention / Purpose
            </label>
            <textarea
              rows={2}
              value={newIntention}
              onChange={(e) => setNewIntention(e.target.value)}
              placeholder="What does caring for this part of your life feel like?"
              className="w-full rounded-2xl border border-sanctuary-mist bg-white px-3.5 py-2.5 text-sm text-sanctuary-deep placeholder:text-[#8DA3AA] focus:outline-none focus:border-sanctuary-pine resize-none"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddPillar(false)}
              className="rounded-full px-4 py-2 text-xs font-semibold text-sanctuary-muted hover:bg-sanctuary-dew/50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-sanctuary-pine hover:bg-sanctuary-accent-hover text-sanctuary-light px-5 py-2 text-xs font-semibold shadow-sm transition"
            >
              Save Pillar
            </button>
          </div>
        </form>
      )}

      {/* Active Pillars Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {activePillars.map((pillar) => {
          const metric = pillarMetrics[pillar.id] || {
            pulse: 'Quiet' as PillarPulse,
            completedTasks: [],
            openTasks: [],
            anchorCheckInsThisWeek: 0,
            pillarReceipts: [],
          };
          const pulseStyle = PULSE_STYLES[metric.pulse];
          const isEditing = editingPillarId === pillar.id;
          const proofCount =
            metric.completedTasks.length +
            metric.pillarReceipts.length +
            metric.anchorCheckInsThisWeek;

          return (
            <section
              key={pillar.id}
              className="rounded-3xl border border-sanctuary-mist/75 bg-sanctuary-paper/95 p-5 sm:p-6 shadow-sm flex flex-col justify-between gap-5"
            >
              <div className="space-y-4">
                {/* Card Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-sanctuary-deep text-sanctuary-light flex items-center justify-center shrink-0">
                      {getPillarIcon(pillar.id)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-serif text-2xl font-semibold text-sanctuary-deep">
                          {pillar.name}
                        </h3>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-sanctuary-muted">
                          {pillar.isCore ? 'Core Pillar' : 'Custom Pillar'}
                        </span>
                      </div>
                      <div className="mt-1 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide bg-white/70 border-sanctuary-mist">
                        <span className={`w-1.5 h-1.5 rounded-full ${pulseStyle.dot}`} />
                        <span className={pulseStyle.text}>Pulse: {metric.pulse}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openShapeWithAnbu(pillar)}
                      className="inline-flex items-center gap-1 rounded-full bg-sanctuary-pine/12 hover:bg-sanctuary-pine/20 text-sanctuary-deep px-3 py-1.5 text-xs font-semibold transition"
                      title="Break down a broad goal with Anbu"
                    >
                      <Wand2 className="w-3.5 h-3.5 text-sanctuary-pine" />
                      Shape with Anbu
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditPillar(pillar)}
                      className="p-1.5 rounded-full text-sanctuary-muted hover:bg-sanctuary-dew/60 hover:text-sanctuary-deep"
                      title="Edit pillar intention"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    {!pillar.isCore && (
                      <button
                        type="button"
                        onClick={() => onToggleArchivePillar(pillar.id)}
                        className="p-1.5 rounded-full text-sanctuary-muted hover:bg-sanctuary-dew/60 hover:text-[#8E5340]"
                        title="Archive custom pillar"
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Edit Form or Intention Display */}
                {isEditing ? (
                  <div className="rounded-2xl border border-sanctuary-pine/30 bg-white/90 p-3.5 space-y-2.5">
                    {!pillar.isCore && (
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full rounded-xl border border-sanctuary-mist px-3 py-1.5 text-sm font-medium text-sanctuary-deep"
                        placeholder="Pillar title"
                      />
                    )}
                    <textarea
                      rows={2}
                      value={editIntention}
                      onChange={(e) => setEditIntention(e.target.value)}
                      className="w-full rounded-xl border border-sanctuary-mist px-3 py-1.5 text-xs text-sanctuary-deep resize-none"
                      placeholder="Core intention"
                    />
                    <input
                      type="text"
                      value={editFocusText}
                      onChange={(e) => setEditFocusText(e.target.value)}
                      className="w-full rounded-xl border border-sanctuary-mist px-3 py-1.5 text-xs text-sanctuary-deep"
                      placeholder="Focus areas (comma separated)"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingPillarId(null)}
                        className="px-3 py-1 text-xs font-semibold text-sanctuary-muted"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEditPillar(pillar.id, pillar.isCore)}
                        className="rounded-full bg-sanctuary-deep text-sanctuary-light px-3.5 py-1 text-xs font-semibold"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-sm text-[#43616A] leading-relaxed">{pillar.intention}</p>
                    {pillar.focusAreas.length > 0 && (
                      <p className="text-[11px] font-medium text-[#6C848B]">
                        Focus areas: {pillar.focusAreas.join(' · ')}
                      </p>
                    )}
                  </div>
                )}

                {/* Active Intentions / Goals (1–5) */}
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-sanctuary-muted">
                      Active Intentions ({pillar.goals.length}/5)
                    </h4>
                    <span className="text-[11px] text-[#6C848B]">
                      {metric.openTasks.length} open rhythm step{metric.openTasks.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  {pillar.goals.length === 0 ? (
                    <p className="text-xs italic text-[#738A91] py-2">
                      No pressure—add an intention below or tap “Shape with Anbu” when ready.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {pillar.goals.slice(0, 5).map((goal: PillarGoal) => (
                        <li
                          key={goal.id}
                          className="rounded-2xl border border-sanctuary-mist/60 bg-white/80 px-3.5 py-2.5 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onTogglePillarGoal(pillar.id, goal.id)}
                              className="flex items-start gap-2.5 text-left flex-1"
                            >
                              {goal.completed ? (
                                <CheckCircle2 className="w-4 h-4 text-sanctuary-pine shrink-0 mt-0.5" />
                              ) : (
                                <Circle className="w-4 h-4 text-[#93B0B3] shrink-0 mt-0.5" />
                              )}
                              <span
                                className={`text-sm leading-snug ${
                                  goal.completed
                                    ? 'line-through text-[#7B9298]'
                                    : 'text-sanctuary-deep font-medium'
                                }`}
                              >
                                {goal.title}
                              </span>
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              {goal.source === 'agentic' && (
                                <span className="text-[10px] font-semibold text-sanctuary-pine bg-sanctuary-pine/10 rounded-md px-1.5 py-0.5">
                                  Anbu
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => onDeletePillarGoal(pillar.id, goal.id)}
                                className="p-1 text-[#8AA0A6] hover:text-sanctuary-amber-dark"
                                aria-label="Remove intention"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {goal.steps && goal.steps.length > 0 && (
                            <div className="pl-6 space-y-1.5 border-l border-sanctuary-mist/60 ml-2">
                              {goal.steps.map((st) => (
                                <button
                                  key={st.id}
                                  type="button"
                                  onClick={() =>
                                    onTogglePillarGoalStep(pillar.id, goal.id, st.id)
                                  }
                                  className="flex items-center gap-2 text-left w-full group"
                                >
                                  {st.done ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-sanctuary-pine shrink-0" />
                                  ) : (
                                    <Circle className="w-3.5 h-3.5 text-[#A4BDBE] group-hover:text-sanctuary-pine shrink-0" />
                                  )}
                                  <span
                                    className={`text-xs ${
                                      st.done ? 'line-through text-[#889EA4]' : 'text-[#44616A]'
                                    }`}
                                  >
                                    {st.text}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}

                  {pillar.goals.length < 5 && (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={goalDrafts[pillar.id] || ''}
                        onChange={(e) =>
                          setGoalDrafts((prev) => ({ ...prev, [pillar.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddGoal(pillar.id);
                          }
                        }}
                        placeholder={`Add an intention for ${pillar.name}...`}
                        className="flex-1 rounded-2xl border border-sanctuary-mist bg-white/90 px-3.5 py-2 text-xs text-sanctuary-deep placeholder:text-[#8CA2A8] focus:outline-none focus:border-sanctuary-pine"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddGoal(pillar.id)}
                        className="rounded-2xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-3.5 py-2 text-xs font-semibold transition"
                      >
                        Add
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Proof of Growth Footer */}
              <div className="rounded-2xl bg-sanctuary-dew/40 border border-[#DFCEB5]/80 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sanctuary-deep">
                    <Award className="w-3.5 h-3.5 text-sanctuary-amber" />
                    Proof of Growth
                  </div>
                  <span className="text-[11px] font-semibold text-sanctuary-muted">
                    {proofCount > 0 ? `${proofCount} real signal${proofCount === 1 ? '' : 's'}` : 'Ready when you are'}
                  </span>
                </div>

                {proofCount === 0 ? (
                  <p className="text-xs text-[#6B7E84]">
                    Completed rhythm steps, daily anchors, and resilience wins for {pillar.name} will gently gather here.
                  </p>
                ) : (
                  <div className="space-y-1.5 text-xs text-[#38545D]">
                    {metric.anchorCheckInsThisWeek > 0 && (
                      <p>
                        • Practiced {metric.anchorCheckInsThisWeek} daily anchor check-in
                        {metric.anchorCheckInsThisWeek === 1 ? '' : 's'} this week
                      </p>
                    )}
                    {metric.completedTasks.slice(0, 2).map((t) => (
                      <p key={t.id} className="truncate">
                        • Completed: <span className="font-medium">{t.title}</span>
                      </p>
                    ))}
                    {metric.pillarReceipts.slice(0, 2).map((r) => (
                      <p key={r.id} className="truncate">
                        • Receipt: <span className="font-medium">{r.title}</span>
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Archived Custom Pillars Section */}
      {archivedPillars.length > 0 && (
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setShowArchived((prev) => !prev)}
            className="text-xs font-semibold text-sanctuary-muted hover:text-sanctuary-deep underline underline-offset-4"
          >
            {showArchived
              ? 'Hide archived custom pillars'
              : `Show ${archivedPillars.length} archived custom pillar${archivedPillars.length === 1 ? '' : 's'}`}
          </button>

          {showArchived && (
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {archivedPillars.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl border border-sanctuary-mist/60 bg-sanctuary-paper/70 p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-sanctuary-deep">{p.name}</p>
                    <p className="text-xs text-[#6C848B] line-clamp-1">{p.intention}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleArchivePillar(p.id)}
                    className="inline-flex items-center gap-1 rounded-full border border-sanctuary-mist bg-white px-3 py-1 text-xs font-semibold text-sanctuary-deep hover:bg-sanctuary-dew/40 shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Restore
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* "Shape with Anbu" Co-Creation Modal */}
      {shapingPillar && (
        <div className="fixed inset-0 z-50 bg-[#1B3139]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl border border-sanctuary-mist bg-sanctuary-paper p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-sanctuary-pine">
                  Shape with Anbu · {shapingPillar.name}
                </p>
                <h3 className="font-serif text-2xl font-semibold text-sanctuary-deep mt-0.5">
                  Turn a big goal into 3 light steps
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShapingPillar(null)}
                className="p-1.5 rounded-full text-sanctuary-muted hover:bg-sanctuary-dew/70"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRunShapeGoal} className="space-y-3">
              <textarea
                rows={2}
                value={shapeGoalInput}
                onChange={(e) => setShapeGoalInput(e.target.value)}
                placeholder={`e.g., "Get better at managing evening stress" or "Organize my ${shapingPillar.name.toLowerCase()} gently"`}
                className="w-full rounded-2xl border border-sanctuary-mist bg-white px-4 py-3 text-sm text-sanctuary-deep placeholder:text-[#8BA2A8] focus:outline-none focus:border-sanctuary-pine resize-none"
              />
              <button
                type="submit"
                disabled={shapeLoading || !shapeGoalInput.trim()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-sanctuary-deep hover:bg-[#1B3741] disabled:opacity-55 text-sanctuary-light py-2.5 text-sm font-semibold transition"
              >
                {shapeLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Anbu is shaping gentle steps...
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    Shape into 3 Low-Pressure Steps
                  </>
                )}
              </button>
            </form>

            {shapedResult && (
              <div className="space-y-3 pt-2 border-t border-sanctuary-mist/60">
                <p className="text-sm text-sanctuary-deep bg-sanctuary-dew/45 rounded-2xl p-3.5 leading-relaxed">
                  {shapedResult.encouragement}
                </p>

                <div className="space-y-2.5">
                  {shapedResult.steps.map((step, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl border border-sanctuary-mist bg-white p-3.5 flex items-start justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-sanctuary-deep">{step.title}</p>
                        <p className="text-xs text-sanctuary-muted mt-0.5">{step.note}</p>
                        <span className="inline-block mt-1.5 text-[10px] font-bold uppercase tracking-wider text-sanctuary-pine">
                          Best window: {step.flow}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(sentStepIdx[idx])}
                        onClick={() => {
                          onSendStepToRhythm(step.title, step.flow, shapingPillar.id);
                          setSentStepIdx((prev) => ({ ...prev, [idx]: true }));
                        }}
                        className="shrink-0 inline-flex items-center gap-1 rounded-full border border-sanctuary-pine/40 bg-sanctuary-pine/10 hover:bg-sanctuary-pine/20 disabled:opacity-60 px-3 py-1.5 text-[11px] font-semibold text-sanctuary-deep transition"
                      >
                        {sentStepIdx[idx] ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-sanctuary-pine" />
                            In Rhythm
                          </>
                        ) : (
                          <>
                            <Send className="w-3 h-3 text-sanctuary-pine" />
                            To Rhythm
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleSaveShapedAsGoal}
                    disabled={savedAsGoal}
                    className="rounded-full border border-sanctuary-mist bg-white hover:bg-sanctuary-dew/40 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-sanctuary-deep transition"
                  >
                    {savedAsGoal ? 'Saved as Pillar Intention' : 'Save as Pillar Intention'}
                  </button>
                  <button
                    type="button"
                    onClick={handleSendAllShapedToRhythm}
                    className="rounded-full bg-sanctuary-pine hover:bg-sanctuary-accent-hover text-sanctuary-light px-4 py-2 text-xs font-semibold shadow-sm transition"
                  >
                    Send All 3 to Rhythm & Tasks
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
