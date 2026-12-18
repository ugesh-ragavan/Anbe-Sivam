import React, { useState } from 'react';
import {
  Compass,
  Heart,
  Sparkles,
  Briefcase,
  Sun,
  Sunset,
  Moon,
  Plus,
  Check,
  Trash2,
  ArrowLeft,
  Wallet,
} from 'lucide-react';
import type { NavPage, RhythmFlow, RhythmTask, SivamDatabase } from '../types';

export interface LifePillarsViewProps {
  db: SivamDatabase;
  onDeletePillarFocus?: (id: string) => void;
  onNavigate: (page: NavPage) => void;
}

export const LifePillarsView: React.FC<LifePillarsViewProps> = ({
  db,
  onDeletePillarFocus,
  onNavigate,
}) => {
  const tasks = db.rhythmTasks || [];
  const focuses = db.pillarFocuses || [];
  const careerDone = tasks.filter((t) => t.pillar === 'career' && t.completed).length;
  const careerTotal = Math.max(1, tasks.filter((t) => t.pillar === 'career').length);
  const healthDone = tasks.filter((t) => t.pillar === 'health' && t.completed).length;
  const healthTotal = Math.max(1, tasks.filter((t) => t.pillar === 'health').length);
  const financeDone = tasks.filter((t) => t.pillar === 'finance' && t.completed).length;
  const financeTotal = Math.max(1, tasks.filter((t) => t.pillar === 'finance').length);
  const soulScore = Math.min(100, 68 + db.journalEntries.length * 6);

  const pillars: Array<{
    id: 'career' | 'health' | 'finance' | 'soul';
    name: string;
    subtitle: string;
    status: string;
    percent: number;
    barClass: string;
    badgeClass: string;
    icon: React.FC<{ className?: string }>;
    note: string;
  }> = [
    {
      id: 'career',
      name: 'Career',
      subtitle: 'Purpose & Momentum',
      status: careerDone >= careerTotal ? 'Strong Momentum' : 'Steady',
      percent: Math.min(100, Math.round(58 + (careerDone / careerTotal) * 32)),
      barClass: 'bg-sanctuary-deep',
      badgeClass: 'bg-sanctuary-mist text-sanctuary-deep',
      icon: Briefcase,
      note: 'Tracking meaningful milestones and micro-celebrations without letting the daily grind blur your longer story.',
    },
    {
      id: 'health',
      name: 'Health',
      subtitle: 'Body & Vitality',
      status: healthDone > 0 ? 'Restored' : 'Needs Rest',
      percent: Math.min(100, Math.round(48 + (healthDone / healthTotal) * 38)),
      barClass: 'bg-sanctuary-amber',
      badgeClass: 'bg-sanctuary-amber/15 text-sanctuary-amber',
      icon: Heart,
      note: 'Compassionate biological attunement—gentle invitations for water, breath, and rest instead of punitive streaks.',
    },
    {
      id: 'finance',
      name: 'Finance',
      subtitle: 'Spending & Clarity',
      status: financeDone > 0 ? 'Steady' : 'Mindful',
      percent: Math.min(100, Math.round(52 + (financeDone / financeTotal) * 34)),
      barClass: 'bg-sanctuary-pine',
      badgeClass: 'bg-sanctuary-tint text-sanctuary-deep',
      icon: Wallet,
      note: 'Calm daily spending awareness, bills clarity, and steady savings habits with zero shame.',
    },
    {
      id: 'soul',
      name: 'Soul',
      subtitle: 'Inner Peace & Joy',
      status: 'Grounded',
      percent: soulScore,
      barClass: 'bg-sanctuary-pine',
      badgeClass: 'bg-sanctuary-dew/60 text-sanctuary-deep',
      icon: Sparkles,
      note: 'Centering reflections, quiet gratitude, and staying close to the people who make you feel like yourself.',
    },
  ];

  return (
    <div className="h-full overflow-y-auto bg-sanctuary-paper text-sanctuary-ink px-4 sm:px-8 py-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-sanctuary-pine">
              The Holistic Compass
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-sanctuary-ink mt-1">
              Life Pillars
            </h1>
            <p className="text-sm text-sanctuary-muted mt-1">
              A calm equilibrium check across Career, Health, Finance, and Soul—never guilt-driven tracking.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sanctuary-border bg-white px-3.5 py-2 text-xs font-semibold text-sanctuary-deep hover:bg-sanctuary-mist/60 transition cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Anbu</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {pillars.map((p) => {
            const Icon = p.icon;
            const pillarItems = focuses.filter((f) => f.pillar === p.id);
            return (
              <article
                key={p.id}
                className="bg-white border border-sanctuary-border rounded-3xl p-5 shadow-sm flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`w-9 h-9 rounded-2xl inline-flex items-center justify-center ${p.badgeClass}`}>
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="text-xs font-bold tabular-nums text-sanctuary-deep">
                      {p.percent}%
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-sanctuary-ink mt-4">{p.name}</h2>
                  <p className="text-xs text-sanctuary-muted">
                    {p.subtitle} · {p.status}
                  </p>
                  <div className="mt-3 h-2 rounded-full bg-sanctuary-mist overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${p.barClass}`}
                      style={{ width: `${p.percent}%` }}
                    />
                  </div>
                  {pillarItems.length > 0 && (
                    <ul className="mt-3 space-y-1.5">
                      {pillarItems.slice(0, 4).map((item) => (
                        <li
                          key={item.id}
                          className="rounded-xl bg-sanctuary-paper border border-sanctuary-border/80 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="text-sanctuary-ink font-medium leading-snug">
                            {item.focus}
                          </span>
                          {onDeletePillarFocus && (
                            <button
                              type="button"
                              onClick={() => onDeletePillarFocus(item.id)}
                              aria-label="Remove pillar focus"
                              className="text-sanctuary-muted hover:text-sanctuary-amber cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-sanctuary-muted">{p.note}</p>
              </article>
            );
          })}
        </div>

        <div className="bg-sanctuary-sand/45 border border-sanctuary-border rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Compass className="w-5 h-5 text-sanctuary-pine shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-sanctuary-ink">Equilibrium Note</p>
              <p className="text-xs text-sanctuary-muted mt-0.5 leading-relaxed">
                When Health dips while Career speeds up, Anbu gently lowers friction and invites a small recovery pause before burnout sets in.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('rhythm')}
            className="rounded-xl bg-sanctuary-deep text-sanctuary-light px-4 py-2 text-xs font-semibold hover:bg-sanctuary-deep/90 transition cursor-pointer whitespace-nowrap"
          >
            Open Rhythm &amp; Tasks
          </button>
        </div>
      </div>
    </div>
  );
};

export interface RhythmTasksViewProps {
  tasks: RhythmTask[];
  onAddTask: (title: string, flow: RhythmFlow, pillar: RhythmTask['pillar']) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onNavigate: (page: NavPage) => void;
}

const FLOWS: Array<{
  id: RhythmFlow;
  label: string;
  hint: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'morning', label: 'Morning Flow', hint: 'Gentle start & clarity', icon: Sun },
  { id: 'afternoon', label: 'Afternoon Flow', hint: 'Focused momentum', icon: Sunset },
  { id: 'evening', label: 'Evening Flow', hint: 'Wind-down & care', icon: Moon },
];

export const RhythmTasksView: React.FC<RhythmTasksViewProps> = ({
  tasks,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onNavigate,
}) => {
  const [title, setTitle] = useState('');
  const [flow, setFlow] = useState<RhythmFlow>('afternoon');
  const [pillar, setPillar] = useState<RhythmTask['pillar']>('career');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = title.trim();
    if (!cleaned) return;
    onAddTask(cleaned, flow, pillar);
    setTitle('');
  };

  return (
    <div className="h-full overflow-y-auto bg-sanctuary-paper text-sanctuary-ink px-4 sm:px-8 py-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-sanctuary-pine">
              The Execution Stream
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-sanctuary-ink mt-1">
              Rhythm &amp; Tasks
            </h1>
            <p className="text-sm text-sanctuary-muted mt-1">
              Low-anxiety daily flows. Mention any reminder in chat and Anbu quietly captures it here with an Undo option.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sanctuary-border bg-white px-3.5 py-2 text-xs font-semibold text-sanctuary-deep hover:bg-sanctuary-mist/60 transition cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Companion</span>
          </button>
        </div>

        {/* Add Gentle Rhythm Task */}
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-sanctuary-border rounded-3xl p-4 shadow-sm flex flex-wrap items-center gap-2.5"
        >
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            placeholder="Add a gentle task or reminder..."
            className="flex-1 min-w-[200px] rounded-xl bg-sanctuary-paper border border-sanctuary-border px-3.5 py-2.5 text-sm text-sanctuary-ink placeholder:text-sanctuary-muted/75 focus:outline-none focus:border-sanctuary-pine"
          />
          <select
            value={flow}
            onChange={(e) => setFlow(e.target.value as RhythmFlow)}
            aria-label="Time of day flow"
            className="rounded-xl bg-sanctuary-paper border border-sanctuary-border px-3 py-2.5 text-xs font-medium text-sanctuary-ink"
          >
            <option value="morning">Morning</option>
            <option value="afternoon">Afternoon</option>
            <option value="evening">Evening</option>
          </select>
          <select
            value={pillar}
            onChange={(e) => setPillar(e.target.value as RhythmTask['pillar'])}
            aria-label="Life pillar"
            className="rounded-xl bg-sanctuary-paper border border-sanctuary-border px-3 py-2.5 text-xs font-medium text-sanctuary-ink"
          >
            <option value="career">Career</option>
            <option value="health">Health</option>
            <option value="finance">Finance</option>
            <option value="soul">Soul</option>
          </select>
          <button
            type="submit"
            disabled={!title.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sanctuary-deep text-sanctuary-light px-4 py-2.5 text-xs font-semibold hover:bg-sanctuary-deep/90 transition disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </form>

        {/* Fluid Flows (Morning, Afternoon, Evening) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {FLOWS.map((fl) => {
            const Icon = fl.icon;
            const list = tasks.filter((t) => t.flow === fl.id);
            return (
              <section
                key={fl.id}
                className="bg-white border border-sanctuary-border rounded-3xl p-4 shadow-sm space-y-3"
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-sanctuary-border/80">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-xl bg-sanctuary-mist text-sanctuary-deep inline-flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </span>
                    <div>
                      <h2 className="text-sm font-bold text-sanctuary-ink">{fl.label}</h2>
                      <p className="text-[11px] text-sanctuary-muted">{fl.hint}</p>
                    </div>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-sanctuary-muted">
                    {list.length}
                  </span>
                </div>

                {list.length === 0 ? (
                  <p className="text-xs text-sanctuary-muted py-3">
                    Open space—nothing scheduled here yet.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {list.map((task) => (
                      <li
                        key={task.id}
                        className="rounded-2xl bg-sanctuary-paper border border-sanctuary-border/80 px-3 py-2.5 flex items-start gap-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => onToggleTask(task.id)}
                          aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
                          className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition cursor-pointer ${
                            task.completed
                              ? 'bg-sanctuary-pine border-sanctuary-pine text-white'
                              : 'bg-white border-sanctuary-border hover:border-sanctuary-pine'
                          }`}
                        >
                          {task.completed && <Check className="w-3 h-3" />}
                        </button>
                        <div className="flex-1 min-w-0">
                          <p
                            className={`text-xs leading-snug ${
                              task.completed
                                ? 'line-through text-sanctuary-muted'
                                : 'text-sanctuary-ink font-medium'
                            }`}
                          >
                            {task.title}
                          </p>
                          <p className="text-[10px] text-sanctuary-muted mt-1 capitalize">
                            {task.pillar}
                            {task.source === 'agentic' ? ' · Captured from chat' : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteTask(task.id)}
                          aria-label="Remove task"
                          className="text-sanctuary-muted hover:text-sanctuary-amber transition cursor-pointer shrink-0 p-0.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
};
