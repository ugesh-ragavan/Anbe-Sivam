import React, { useMemo, useState } from 'react';
import {
  AlarmClock,
  ArrowRight,
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  Flame,
  Inbox,
  Loader2,
  Mic,
  MicOff,
  Moon,
  Plus,
  Sparkles,
  Sun,
  Sunrise,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  DailyAnchor,
  LifePillar,
  MoodCheckIn,
  ReminderTone,
  RhythmFlow,
  RhythmTask,
} from '../types';
import {
  buildReminderNudgeCopy,
  getCurrentWeekDates,
  getTodayIsoDate,
  normalizePillarId,
} from '../services/anbuAgent';
import {
  requestOptimizeDay,
  requestParseBulkTasks,
  type OptimizeDayResult,
  type ParsedBulkTask,
} from '../services/sivamBrain';

interface RhythmTasksPageProps {
  pillars: LifePillar[];
  tasks: RhythmTask[];
  anchors: DailyAnchor[];
  moodCheckIns: MoodCheckIn[];
  micLanguage: 'en-IN' | 'ta-IN';
  onAddTask: (
    title: string,
    flow: RhythmFlow,
    pillar: string,
    source: 'agentic' | 'manual',
    extras?: Partial<Pick<RhythmTask, 'queueStatus' | 'reminderTone' | 'scheduledDay' | 'scheduledTime'>>
  ) => void;
  onToggleTask: (id: string) => void;
  onUpdateTask: (id: string, patch: Partial<RhythmTask>) => void;
  onDeleteTask: (id: string) => void;
  onApproveQueuedTask: (id: string, patch?: Partial<RhythmTask>) => void;
  onSnoozeTask: (id: string) => void;
  onAddAnchor: (input: { title: string; pillar: string; frequency: 'daily' | 'weekly' }) => void;
  onToggleAnchorDate: (anchorId: string, isoDate: string) => void;
  onDeleteAnchor: (anchorId: string) => void;
  onTriggerNudgeBanner?: (message: string, tone: ReminderTone) => void;
}

const FLOW_CONFIG: Array<{
  id: RhythmFlow;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'morning',
    label: 'Morning',
    subtitle: 'Fresh energy · gentle start',
    icon: <Sunrise className="w-4 h-4 text-[#C9826B]" />,
  },
  {
    id: 'afternoon',
    label: 'Afternoon',
    subtitle: 'Steady focus · main momentum',
    icon: <Sun className="w-4 h-4 text-[#477C83]" />,
  },
  {
    id: 'evening',
    label: 'Evening',
    subtitle: 'Wind-down · soft closure',
    icon: <Moon className="w-4 h-4 text-[#234653]" />,
  },
  {
    id: 'anytime',
    label: 'Anytime / Flexible',
    subtitle: 'Whenever energy opens up',
    icon: <Clock className="w-4 h-4 text-[#58747D]" />,
  },
];

const TONE_META: Record<ReminderTone, { label: string; short: string }> = {
  mom_care: { label: 'Mom Care', short: 'Mom Care' },
  best_friend: { label: 'Best Friend', short: 'Best Friend' },
  witty_roast: { label: 'Witty / Sarcastic', short: 'Witty Roast' },
};

export const RhythmTasksPage: React.FC<RhythmTasksPageProps> = ({
  pillars,
  tasks,
  anchors,
  moodCheckIns,
  micLanguage,
  onAddTask,
  onToggleTask,
  onUpdateTask,
  onDeleteTask,
  onApproveQueuedTask,
  onSnoozeTask,
  onAddAnchor,
  onToggleAnchorDate,
  onDeleteAnchor,
  onTriggerNudgeBanner,
}) => {
  const activePillars = useMemo(() => pillars.filter((p) => !p.archived), [pillars]);
  const pillarNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of pillars) map[p.id] = p.name;
    return map;
  }, [pillars]);

  const weekDates = useMemo(() => getCurrentWeekDates(), []);
  const todayIso = useMemo(() => getTodayIsoDate(0), []);

  // Quick single-task composer
  const [newTitle, setNewTitle] = useState('');
  const [newFlow, setNewFlow] = useState<RhythmFlow>('morning');
  const [newPillar, setNewPillar] = useState<string>('career');
  const [newTone, setNewTone] = useState<ReminderTone>('mom_care');
  const [newTime, setNewTime] = useState('');
  const [newDay, setNewDay] = useState<'today' | 'tomorrow'>('today');

  // Natural-Language Bulk Entry
  const [bulkText, setBulkText] = useState('');
  const [bulkLoading, setBulkLoading] = useState(false);
  const [parsedBulk, setParsedBulk] = useState<ParsedBulkTask[]>([]);
  const [isDictating, setIsDictating] = useState(false);

  // Optimize My Day (Overload Protection)
  const [optimizeLoading, setOptimizeLoading] = useState(false);
  const [optimizePlan, setOptimizePlan] = useState<OptimizeDayResult | null>(null);

  // Inline Queue Editor
  const [editingQueueId, setEditingQueueId] = useState<string | null>(null);
  const [queueEditFlow, setQueueEditFlow] = useState<RhythmFlow>('anytime');
  const [queueEditPillar, setQueueEditPillar] = useState<string>('career');
  const [queueEditTime, setQueueEditTime] = useState<string>('');

  // Active filter by pillar
  const [pillarFilter, setPillarFilter] = useState<string>('all');

  // New Anchor form
  const [anchorTitle, setAnchorTitle] = useState('');
  const [anchorPillar, setAnchorPillar] = useState<string>('health');
  const [anchorFreq, setAnchorFreq] = useState<'daily' | 'weekly'>('daily');

  // Inline nudge preview banner
  const [localNudge, setLocalNudge] = useState<{ text: string; tone: ReminderTone } | null>(null);

  const captureQueue = useMemo(
    () => tasks.filter((t) => t.queueStatus === 'pending_review'),
    [tasks]
  );

  const approvedTasks = useMemo(
    () =>
      tasks.filter((t) => {
        if (t.queueStatus === 'pending_review') return false;
        if (pillarFilter !== 'all' && normalizePillarId(t.pillar) !== pillarFilter) return false;
        return true;
      }),
    [tasks, pillarFilter]
  );

  const todayTasks = useMemo(
    () => approvedTasks.filter((t) => (t.scheduledDay || 'today') === 'today'),
    [approvedTasks]
  );

  const tomorrowTasks = useMemo(
    () => approvedTasks.filter((t) => t.scheduledDay === 'tomorrow'),
    [approvedTasks]
  );

  const priorityIdSet = useMemo(
    () => new Set(optimizePlan?.priorityIds || []),
    [optimizePlan]
  );

  const handleManualAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onAddTask(newTitle.trim(), newFlow, newPillar, 'manual', {
      queueStatus: 'approved',
      reminderTone: newTone,
      scheduledDay: newDay,
      scheduledTime: newTime || undefined,
    });
    setNewTitle('');
    setNewTime('');
  };

  const handleBulkParse = async () => {
    if (!bulkText.trim()) return;
    setBulkLoading(true);
    try {
      const result = await requestParseBulkTasks({
        text: bulkText.trim(),
        pillars: activePillars.map((p) => ({
          id: p.id,
          name: p.name,
          focusAreas: p.focusAreas,
        })),
      });
      setParsedBulk(result);
    } finally {
      setBulkLoading(false);
    }
  };

  const handleConfirmBulkTasks = () => {
    for (const item of parsedBulk) {
      onAddTask(item.title, item.flow, item.pillarId, 'manual', {
        queueStatus: 'approved',
        reminderTone: 'mom_care',
        scheduledDay: item.scheduledDay,
        scheduledTime: item.scheduledTime || undefined,
      });
    }
    setParsedBulk([]);
    setBulkText('');
  };

  const handleVoiceBulkDictation = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec || isDictating) return;
    const rec = new Rec();
    rec.lang = micLanguage || 'en-IN';
    rec.interimResults = false;
    setIsDictating(true);
    rec.onresult = (e) => {
      const spoken = e.results[0]?.[0]?.transcript?.trim();
      if (spoken) {
        setBulkText((prev) => (prev ? `${prev}, ${spoken}` : spoken));
      }
    };
    rec.onerror = () => setIsDictating(false);
    rec.onend = () => setIsDictating(false);
    try {
      rec.start();
    } catch {
      setIsDictating(false);
    }
  };

  const handleOptimizeDay = async () => {
    const openToday = todayTasks.filter((t) => !t.completed);
    setOptimizeLoading(true);
    try {
      const latestMood = moodCheckIns[0]
        ? `${moodCheckIns[0].emotion} (${moodCheckIns[0].intensity}/10)`
        : 'steady';
      const plan = await requestOptimizeDay({
        mood: latestMood,
        tasks: openToday.map((t) => ({
          id: t.id,
          title: t.title,
          flow: t.flow,
          pillar: pillarNameById[normalizePillarId(t.pillar)] || t.pillar,
          snoozeCount: t.snoozeCount || 0,
        })),
        pillars: activePillars.map((p) => ({ id: p.id, name: p.name, focusAreas: p.focusAreas })),
      });
      setOptimizePlan(plan);
    } finally {
      setOptimizeLoading(false);
    }
  };

  const handleApplyDeferrals = () => {
    if (!optimizePlan) return;
    for (const id of optimizePlan.deferIds) {
      onUpdateTask(id, { scheduledDay: 'tomorrow' });
    }
    setOptimizePlan((prev) => (prev ? { ...prev, deferIds: [], overloaded: false } : null));
  };

  const handleSnoozeWithFeedback = (task: RhythmTask) => {
    const nextSnooze = (task.snoozeCount || 0) + 1;
    onSnoozeTask(task.id);
    const updatedTask: RhythmTask = { ...task, snoozeCount: nextSnooze };
    const pName = pillarNameById[normalizePillarId(task.pillar)] || task.pillar;
    const copy = buildReminderNudgeCopy(updatedTask, pName);
    const tone = task.reminderTone || 'mom_care';
    setLocalNudge({ text: copy, tone });
    onTriggerNudgeBanner?.(copy, tone);
  };

  const handlePreviewNudge = (task: RhythmTask) => {
    const pName = pillarNameById[normalizePillarId(task.pillar)] || task.pillar;
    const copy = buildReminderNudgeCopy(task, pName);
    const tone = task.reminderTone || 'mom_care';
    setLocalNudge({ text: copy, tone });
    onTriggerNudgeBanner?.(copy, tone);
  };

  const handleCreateAnchor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!anchorTitle.trim()) return;
    onAddAnchor({
      title: anchorTitle.trim(),
      pillar: anchorPillar,
      frequency: anchorFreq,
    });
    setAnchorTitle('');
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Header + Optimize My Day CTA */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#477C83]">
            Energy-Aligned Daily Flow · Zero Overdue Guilt
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#234653] mt-1">
            Rhythm & Tasks
          </h1>
          <p className="text-sm text-[#58747D] mt-1 max-w-2xl">
            Organize your day around natural energy windows, review tasks Anbu captured from chat, and protect your peace from overload.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOptimizeDay}
          disabled={optimizeLoading}
          className="inline-flex items-center gap-2 self-start sm:self-auto rounded-full bg-[#234653] hover:bg-[#1B3741] disabled:opacity-60 text-[#F8F4EC] px-4 py-2.5 text-xs font-semibold shadow-sm transition"
        >
          {optimizeLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Wand2 className="w-3.5 h-3.5 text-[#B9D0CE]" />
          )}
          Optimize My Day with Anbu
        </button>
      </div>

      {/* Live Personality Nudge Preview Banner */}
      {localNudge && (
        <div className="rounded-3xl border border-[#477C83]/35 bg-gradient-to-r from-[#F8F4EC] via-[#EEF5F4] to-[#F8F4EC] px-5 py-4 flex items-start justify-between gap-4 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-2xl bg-[#477C83]/15 text-[#234653] flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4 text-[#477C83]" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#477C83]">
                Anbu Nudge · {TONE_META[localNudge.tone].label}
              </p>
              <p className="text-sm text-[#234653] mt-0.5 leading-relaxed">{localNudge.text}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLocalNudge(null)}
            className="p-1 text-[#58747D] hover:text-[#234653]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Overload Protection / AI Day Plan Card */}
      {optimizePlan && (
        <div className="rounded-3xl border border-[#C9826B]/35 bg-[#FBF6EE] p-5 shadow-sm space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-[#C9826B] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-bold text-[#234653]">
                  {optimizePlan.overloaded
                    ? 'Overload Protection Active — Let’s Lighten Today'
                    : 'Your Paced Rhythm Plan'}
                </h2>
                <p className="text-sm text-[#43616A] mt-1 leading-relaxed">
                  {optimizePlan.summary}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOptimizePlan(null)}
              className="p-1 text-[#6C848B] hover:text-[#234653]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {optimizePlan.deferIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E6D6C0]">
              <p className="text-xs text-[#6E5649]">
                Anbu suggests gently shifting {optimizePlan.deferIds.length} non-urgent step
                {optimizePlan.deferIds.length === 1 ? '' : 's'} to Tomorrow so you can breathe.
              </p>
              <button
                type="button"
                onClick={handleApplyDeferrals}
                className="rounded-full bg-[#C9826B] hover:bg-[#B47059] text-white px-4 py-1.5 text-xs font-semibold transition"
              >
                Shift {optimizePlan.deferIds.length} to Tomorrow
              </button>
            </div>
          )}
        </div>
      )}

      {/* SIVAM's Autonomous Capture Queue */}
      {captureQueue.length > 0 && (
        <section className="rounded-3xl border border-[#477C83]/40 bg-[#EFF6F5] p-5 space-y-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Inbox className="w-4 h-4 text-[#477C83]" />
              <h2 className="text-sm font-bold text-[#234653]">
                Anbu’s Autonomous Capture Queue ({captureQueue.length})
              </h2>
            </div>
            <span className="text-[11px] font-medium text-[#58747D]">
              Captured silently from your chats · approve in 1 tap
            </span>
          </div>

          <div className="space-y-2.5">
            {captureQueue.map((item) => {
              const isEditing = editingQueueId === item.id;
              const pName = pillarNameById[normalizePillarId(item.pillar)] || item.pillar;
              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-[#B9D0CE] bg-white/95 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 flex-1">
                    <p className="text-sm font-semibold text-[#234653]">{item.title}</p>
                    {!isEditing ? (
                      <p className="text-xs text-[#58747D]">
                        {item.scheduledDay === 'tomorrow' ? 'Tomorrow' : 'Today'} · {item.flow} ·{' '}
                        <span className="font-semibold text-[#477C83]">{pName}</span>
                        {item.scheduledTime ? ` · ${item.scheduledTime}` : ''}
                      </p>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <select
                          value={queueEditFlow}
                          onChange={(e) => setQueueEditFlow(e.target.value as RhythmFlow)}
                          className="rounded-xl border border-[#B9D0CE] bg-[#F8F4EC] px-2.5 py-1 text-xs text-[#234653]"
                        >
                          <option value="morning">Morning</option>
                          <option value="afternoon">Afternoon</option>
                          <option value="evening">Evening</option>
                          <option value="anytime">Anytime</option>
                        </select>
                        <select
                          value={queueEditPillar}
                          onChange={(e) => setQueueEditPillar(e.target.value)}
                          className="rounded-xl border border-[#B9D0CE] bg-[#F8F4EC] px-2.5 py-1 text-xs text-[#234653]"
                        >
                          {activePillars.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="time"
                          value={queueEditTime}
                          onChange={(e) => setQueueEditTime(e.target.value)}
                          className="rounded-xl border border-[#B9D0CE] bg-[#F8F4EC] px-2.5 py-1 text-xs text-[#234653]"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isEditing ? (
                      <button
                        type="button"
                        onClick={() => {
                          onApproveQueuedTask(item.id, {
                            flow: queueEditFlow,
                            pillar: queueEditPillar,
                            scheduledTime: queueEditTime || undefined,
                          });
                          setEditingQueueId(null);
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-[#477C83] text-white px-3.5 py-1.5 text-xs font-semibold"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Save & Approve
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onApproveQueuedTask(item.id)}
                          className="inline-flex items-center gap-1 rounded-full bg-[#234653] hover:bg-[#1A3640] text-[#F8F4EC] px-3.5 py-1.5 text-xs font-semibold transition"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingQueueId(item.id);
                            setQueueEditFlow(item.flow);
                            setQueueEditPillar(normalizePillarId(item.pillar));
                            setQueueEditTime(item.scheduledTime || '');
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[#B9D0CE] bg-[#F8F4EC] hover:bg-white px-3 py-1.5 text-xs font-semibold text-[#234653]"
                        >
                          <Edit3 className="w-3 h-3" />
                          Edit
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteTask(item.id)}
                      className="rounded-full px-2.5 py-1.5 text-xs font-semibold text-[#7A8F96] hover:text-[#B85D43]"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Natural-Language Bulk Task Entry + Quick Add */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Natural-Language Bulk Parser */}
        <section className="rounded-3xl border border-[#B9D0CE]/80 bg-[#F8F4EC] p-5 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#234653]">
                Natural-Language Bulk Capture
              </h2>
              <p className="text-xs text-[#58747D]">
                Speak or type a brain-dump—Anbu sorts it into windows & matching pillars.
              </p>
            </div>
            <button
              type="button"
              onClick={handleVoiceBulkDictation}
              className={`p-2 rounded-full border transition ${
                isDictating
                  ? 'border-[#C9826B] bg-[#C9826B]/15 text-[#9F553E]'
                  : 'border-[#B9D0CE] bg-white text-[#234653] hover:bg-[#E9DCC8]/40'
              }`}
              title="Dictate tasks by voice"
            >
              {isDictating ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          </div>

          <textarea
            rows={2}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder='e.g., "Call the bank tomorrow at 10 AM, 20-min walk this evening, and review my portfolio afternoon"'
            className="w-full rounded-2xl border border-[#B9D0CE] bg-white px-3.5 py-2.5 text-sm text-[#234653] placeholder:text-[#8CA2A8] focus:outline-none focus:border-[#477C83] resize-none"
          />

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleBulkParse}
              disabled={bulkLoading || !bulkText.trim()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#477C83] hover:bg-[#3A686E] disabled:opacity-55 text-[#F8F4EC] px-4 py-2 text-xs font-semibold transition"
            >
              {bulkLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              Parse with Anbu
            </button>
          </div>

          {parsedBulk.length > 0 && (
            <div className="pt-2 border-t border-[#B9D0CE]/60 space-y-2">
              {parsedBulk.map((pt, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[#B9D0CE] bg-white px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#234653] truncate">{pt.title}</p>
                    <p className="text-[#58747D]">
                      {pt.scheduledDay} · {pt.flow} · {pillarNameById[pt.pillarId] || pt.pillarId}
                      {pt.scheduledTime ? ` · ${pt.scheduledTime}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setParsedBulk((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="text-[#8CA2A8] hover:text-[#B85D43]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={handleConfirmBulkTasks}
                className="w-full rounded-full bg-[#234653] text-[#F8F4EC] py-2 text-xs font-semibold"
              >
                Add {parsedBulk.length} Parsed Step{parsedBulk.length === 1 ? '' : 's'} to Rhythm
              </button>
            </div>
          )}
        </section>

        {/* Quick Single Task Composer */}
        <form
          onSubmit={handleManualAdd}
          className="rounded-3xl border border-[#B9D0CE]/80 bg-[#F8F4EC] p-5 space-y-3 shadow-sm"
        >
          <div>
            <h2 className="text-sm font-bold text-[#234653]">Add a Gentle Step</h2>
            <p className="text-xs text-[#58747D]">
              Pair it with an energy window, Life Pillar, and Anbu reminder tone.
            </p>
          </div>

          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="What's one small thing you'd like to do?"
            className="w-full rounded-2xl border border-[#B9D0CE] bg-white px-3.5 py-2.5 text-sm text-[#234653] placeholder:text-[#8CA2A8] focus:outline-none focus:border-[#477C83]"
          />

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <select
              value={newFlow}
              onChange={(e) => setNewFlow(e.target.value as RhythmFlow)}
              className="rounded-xl border border-[#B9D0CE] bg-white px-2.5 py-2 text-xs text-[#234653]"
            >
              <option value="morning">Morning</option>
              <option value="afternoon">Afternoon</option>
              <option value="evening">Evening</option>
              <option value="anytime">Anytime</option>
            </select>

            <select
              value={newPillar}
              onChange={(e) => setNewPillar(e.target.value)}
              className="rounded-xl border border-[#B9D0CE] bg-white px-2.5 py-2 text-xs text-[#234653]"
            >
              {activePillars.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <select
              value={newTone}
              onChange={(e) => setNewTone(e.target.value as ReminderTone)}
              className="rounded-xl border border-[#B9D0CE] bg-white px-2.5 py-2 text-xs text-[#234653]"
            >
              <option value="mom_care">Mom Care</option>
              <option value="best_friend">Best Friend</option>
              <option value="witty_roast">Witty Roast</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <select
                value={newDay}
                onChange={(e) => setNewDay(e.target.value as 'today' | 'tomorrow')}
                className="rounded-xl border border-[#B9D0CE] bg-white px-2.5 py-1.5 text-xs text-[#234653]"
              >
                <option value="today">Today</option>
                <option value="tomorrow">Tomorrow</option>
              </select>
              <input
                type="time"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
                title="Optional reminder time"
                className="rounded-xl border border-[#B9D0CE] bg-white px-2.5 py-1.5 text-xs text-[#234653]"
              />
            </div>

            <button
              type="submit"
              disabled={!newTitle.trim()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#234653] hover:bg-[#1A3640] disabled:opacity-50 text-[#F8F4EC] px-4 py-2 text-xs font-semibold transition"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Step
            </button>
          </div>
        </form>
      </div>

      {/* Pillar Filter Strip */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#58747D] mr-1">
          Filter Pillar:
        </span>
        <button
          type="button"
          onClick={() => setPillarFilter('all')}
          className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
            pillarFilter === 'all'
              ? 'bg-[#234653] text-[#F8F4EC]'
              : 'bg-[#F8F4EC] border border-[#B9D0CE] text-[#234653] hover:bg-white'
          }`}
        >
          All Pillars
        </button>
        {activePillars.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPillarFilter(p.id)}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
              pillarFilter === p.id
                ? 'bg-[#477C83] text-[#F8F4EC]'
                : 'bg-[#F8F4EC] border border-[#B9D0CE] text-[#234653] hover:bg-white'
            }`}
          >
            {p.name}
          </button>
        ))}
      </div>

      {/* Today's Energy-Aligned Windows */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {FLOW_CONFIG.map((flow) => {
          const items = todayTasks.filter((t) => t.flow === flow.id);
          return (
            <section
              key={flow.id}
              className="rounded-3xl border border-[#B9D0CE]/75 bg-[#F8F4EC]/95 p-5 space-y-3 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-white border border-[#B9D0CE]/70 flex items-center justify-center">
                    {flow.icon}
                  </div>
                  <div>
                    <h3 className="font-serif text-xl font-semibold text-[#234653]">
                      {flow.label}
                    </h3>
                    <p className="text-[11px] text-[#668087]">{flow.subtitle}</p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#58747D]">
                  {items.filter((i) => i.completed).length}/{items.length}
                </span>
              </div>

              {items.length === 0 ? (
                <p className="text-xs italic text-[#7B9298] py-3">
                  Open breathing room here. Add a step whenever it feels helpful.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {items.map((task) => {
                    const pName = pillarNameById[normalizePillarId(task.pillar)] || task.pillar;
                    const isPriority = priorityIdSet.has(task.id);
                    const tone = task.reminderTone || 'mom_care';

                    return (
                      <div
                        key={task.id}
                        className={`rounded-2xl border p-3.5 space-y-2.5 transition ${
                          isPriority
                            ? 'border-[#477C83] bg-[#EFF7F6] shadow-xs'
                            : 'border-[#B9D0CE]/70 bg-white/90'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <button
                            type="button"
                            onClick={() => onToggleTask(task.id)}
                            className="flex items-start gap-2.5 text-left flex-1 min-w-0"
                          >
                            {task.completed ? (
                              <CheckCircle2 className="w-4 h-4 text-[#477C83] shrink-0 mt-0.5" />
                            ) : (
                              <Circle className="w-4 h-4 text-[#93B0B3] shrink-0 mt-0.5" />
                            )}
                            <div className="min-w-0">
                              <p
                                className={`text-sm leading-snug ${
                                  task.completed
                                    ? 'line-through text-[#83999F]'
                                    : 'font-medium text-[#234653]'
                                }`}
                              >
                                {task.title}
                              </p>
                              <div className="flex items-center gap-2 flex-wrap mt-1 text-[11px] text-[#5F7B83]">
                                <span className="font-semibold text-[#477C83]">{pName}</span>
                                {task.scheduledTime && <span>· {task.scheduledTime}</span>}
                                {isPriority && (
                                  <span className="font-bold text-[#234653]">
                                    · Anbu Top Focus
                                  </span>
                                )}
                                {(task.snoozeCount || 0) > 0 && (
                                  <span className="text-[#9E604A]">
                                    · Snoozed {task.snoozeCount}×
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => onDeleteTask(task.id)}
                            className="p-1 text-[#90A6AC] hover:text-[#B85D43]"
                            aria-label="Delete task"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Gentle Actions & Reminder Tone Row */}
                        {!task.completed && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E9EEF0]">
                            <div className="flex items-center gap-1.5">
                              <select
                                value={tone}
                                onChange={(e) =>
                                  onUpdateTask(task.id, {
                                    reminderTone: e.target.value as ReminderTone,
                                  })
                                }
                                className="rounded-lg border border-[#D4E2E1] bg-[#F8F4EC] px-2 py-1 text-[11px] font-medium text-[#234653]"
                                title="Choose Anbu reminder voice"
                              >
                                <option value="mom_care">Mom Care</option>
                                <option value="best_friend">Best Friend</option>
                                <option value="witty_roast">Witty Roast</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => handlePreviewNudge(task)}
                                className="p-1.5 rounded-lg border border-[#D4E2E1] bg-white hover:bg-[#E9DCC8]/40 text-[#477C83]"
                                title="Hear/preview this nudge"
                              >
                                <Bell className="w-3 h-3" />
                              </button>
                            </div>

                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => handleSnoozeWithFeedback(task)}
                                className="inline-flex items-center gap-1 rounded-full border border-[#D4E2E1] bg-[#F8F4EC] hover:bg-[#E9DCC8]/60 px-2.5 py-1 text-[11px] font-semibold text-[#234653]"
                              >
                                <AlarmClock className="w-3 h-3 text-[#C9826B]" />
                                Snooze
                              </button>
                              {task.flow !== 'evening' && (
                                <button
                                  type="button"
                                  onClick={() => onUpdateTask(task.id, { flow: 'evening' })}
                                  className="rounded-full border border-[#D4E2E1] bg-white hover:bg-[#E9DCC8]/50 px-2.5 py-1 text-[11px] font-medium text-[#47646D]"
                                >
                                  Move to Evening
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateTask(task.id, { scheduledDay: 'tomorrow' })
                                }
                                className="inline-flex items-center gap-1 rounded-full border border-[#D4E2E1] bg-white hover:bg-[#E9DCC8]/50 px-2.5 py-1 text-[11px] font-medium text-[#47646D]"
                              >
                                Shift to tomorrow
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Gentle Tomorrow Bucket */}
      {tomorrowTasks.length > 0 && (
        <section className="rounded-3xl border border-[#DFCEB5] bg-[#FBF7F0] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#C9826B]" />
              <h2 className="font-serif text-xl font-semibold text-[#234653]">
                Resting for Tomorrow ({tomorrowTasks.length})
              </h2>
            </div>
            <span className="text-xs text-[#6B7F85]">Safely parked—no red overdue pressure</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {tomorrowTasks.map((task) => {
              const pName = pillarNameById[normalizePillarId(task.pillar)] || task.pillar;
              return (
                <div
                  key={task.id}
                  className="rounded-2xl border border-[#E5D7C2] bg-white/90 px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#234653] truncate">{task.title}</p>
                    <p className="text-[11px] text-[#668087]">
                      {task.flow} · {pName}
                      {task.scheduledTime ? ` · ${task.scheduledTime}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onUpdateTask(task.id, { scheduledDay: 'today' })}
                      className="rounded-full border border-[#B9D0CE] bg-[#F8F4EC] hover:bg-white px-3 py-1 text-[11px] font-semibold text-[#234653]"
                    >
                      Bring to today
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
                      className="p-1 text-[#90A6AC] hover:text-[#B85D43]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Daily Anchors (Gentle Habit Consistency — Days Practiced This Week) */}
      <section className="rounded-3xl border border-[#B9D0CE]/80 bg-[#F8F4EC] p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#477C83]" />
              <h2 className="font-serif text-2xl font-semibold text-[#234653]">
                Daily Anchors
              </h2>
            </div>
            <p className="text-xs text-[#58747D] mt-0.5">
              Gentle recurring rituals tracked by days practiced this week—never brittle streak resets.
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          {anchors.map((anchor) => {
            const pName = pillarNameById[normalizePillarId(anchor.pillar)] || anchor.pillar;
            const practicedThisWeek = weekDates.filter((d) =>
              anchor.completedDates.includes(d.iso)
            ).length;
            const doneToday = anchor.completedDates.includes(todayIso);

            return (
              <div
                key={anchor.id}
                className="rounded-2xl border border-[#B9D0CE]/75 bg-white/90 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleAnchorDate(anchor.id, todayIso)}
                    className={`mt-0.5 w-6 h-6 rounded-full border flex items-center justify-center shrink-0 transition ${
                      doneToday
                        ? 'bg-[#477C83] border-[#477C83] text-white'
                        : 'border-[#9BB8B9] text-transparent hover:border-[#477C83]'
                    }`}
                    title="Mark practiced today"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <div>
                    <p className="text-sm font-semibold text-[#234653]">{anchor.title}</p>
                    <p className="text-xs text-[#58747D] mt-0.5">
                      <span className="font-semibold text-[#477C83]">{pName}</span> ·{' '}
                      {anchor.frequency} ·{' '}
                      <span className="font-medium text-[#234653]">
                        Practiced {practicedThisWeek} {practicedThisWeek === 1 ? 'day' : 'days'} this week
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between md:justify-end gap-3">
                  <div className="flex items-center gap-1.5">
                    {weekDates.map((d) => {
                      const active = anchor.completedDates.includes(d.iso);
                      return (
                        <button
                          key={d.iso}
                          type="button"
                          onClick={() => onToggleAnchorDate(anchor.id, d.iso)}
                          className={`w-8 h-8 rounded-xl text-[11px] font-semibold border transition flex flex-col items-center justify-center ${
                            active
                              ? 'bg-[#477C83] border-[#477C83] text-white'
                              : d.isToday
                              ? 'bg-[#E9DCC8]/65 border-[#C9826B]/60 text-[#234653]'
                              : 'bg-[#F8F4EC] border-[#D4E2E1] text-[#6D858C] hover:border-[#477C83]'
                          }`}
                          title={`${d.label} (${d.iso})`}
                        >
                          {d.label.slice(0, 2)}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteAnchor(anchor.id)}
                    className="p-1.5 text-[#90A6AC] hover:text-[#B85D43]"
                    aria-label="Delete daily anchor"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Add Daily Anchor Form */}
        <form
          onSubmit={handleCreateAnchor}
          className="pt-2 border-t border-[#B9D0CE]/60 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
        >
          <input
            type="text"
            value={anchorTitle}
            onChange={(e) => setAnchorTitle(e.target.value)}
            placeholder="Add a gentle anchor (e.g., 10-min sunset walk, stretch before bed)"
            className="flex-1 rounded-2xl border border-[#B9D0CE] bg-white px-3.5 py-2 text-xs text-[#234653] placeholder:text-[#8CA2A8] focus:outline-none focus:border-[#477C83]"
          />
          <select
            value={anchorPillar}
            onChange={(e) => setAnchorPillar(e.target.value)}
            className="rounded-2xl border border-[#B9D0CE] bg-white px-3 py-2 text-xs text-[#234653]"
          >
            {activePillars.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select
            value={anchorFreq}
            onChange={(e) => setAnchorFreq(e.target.value as 'daily' | 'weekly')}
            className="rounded-2xl border border-[#B9D0CE] bg-white px-3 py-2 text-xs text-[#234653]"
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
          </select>
          <button
            type="submit"
            disabled={!anchorTitle.trim()}
            className="rounded-full bg-[#234653] hover:bg-[#1A3640] disabled:opacity-50 text-[#F8F4EC] px-4 py-2 text-xs font-semibold transition"
          >
            Add Anchor
          </button>
        </form>
      </section>
    </div>
  );
};
