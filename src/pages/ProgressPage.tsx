import React, { useMemo, useState } from 'react';
import { Calendar, Trash2, Info, Check } from 'lucide-react';
import type { MoodCheckIn, MoodEmotion, SivamDatabase } from '../types';
import { MOOD_EMOTIONS } from '../data/exercises';

export interface ProgressPageProps {
  db: SivamDatabase;
  onLogMood: (entry: Omit<MoodCheckIn, 'id' | 'createdAt'>) => Promise<void>;
  onDeleteMood: (id: string) => Promise<void>;
}

type TimelineFilter = 'all' | 'mood' | 'journal' | 'practice';

export const ProgressPage: React.FC<ProgressPageProps> = ({
  db,
  onLogMood,
  onDeleteMood,
}) => {
  const [emotion, setEmotion] = useState<MoodEmotion>('calm');
  const [intensity, setIntensity] = useState<number>(5);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [filter, setFilter] = useState<TimelineFilter>('all');

  const handleLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onLogMood({ emotion, intensity, note: note.trim(), tags: [] });
      setNote('');
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  // Unified chronological timeline built strictly from the user's own entries
  const timelineItems = useMemo(() => {
    const items: Array<{
      id: string;
      kind: 'mood' | 'journal' | 'practice';
      date: string;
      title: string;
      subtitle: string;
      body: string;
      canDeleteMood?: boolean;
    }> = [];

    db.moodCheckIns.forEach((m) => {
      items.push({
        id: m.id,
        kind: 'mood',
        date: m.createdAt,
        title: `Mood Check-In · ${m.emotion.charAt(0).toUpperCase() + m.emotion.slice(1)}`,
        subtitle: `Self-rated intensity ${m.intensity}/10`,
        body: m.note || 'No additional note added.',
        canDeleteMood: true,
      });
    });

    db.journalEntries.forEach((j) => {
      items.push({
        id: j.id,
        kind: 'journal',
        date: j.createdAt,
        title: `Journal · ${j.title}`,
        subtitle: j.moodEmotion
          ? `Tagged ${j.moodEmotion}${j.moodIntensity ? ` (${j.moodIntensity}/10)` : ''}`
          : 'Private reflection',
        body: j.content.slice(0, 260) + (j.content.length > 260 ? '…' : ''),
      });
    });

    db.practiceSessions.forEach((p) => {
      items.push({
        id: p.id,
        kind: 'practice',
        date: p.completedAt,
        title: `Practice · ${p.exerciseTitle}`,
        subtitle: `${p.durationMinutes} min${p.afterFeeling ? ` · After: ${p.afterFeeling}` : ''}`,
        body: p.reflectionNote || 'Completed guided coping practice.',
      });
    });

    (db.nextSteps || [])
      .filter((s) => s.status === 'completed')
      .forEach((s) => {
        items.push({
          id: s.id,
          kind: 'practice',
          date: s.updatedAt || s.createdAt,
          title: `Small Next Step Completed · ${s.title}`,
          subtitle: s.saved ? 'Saved & completed' : 'Completed',
          body: s.detail || 'Completed a small practical step you chose.',
        });
      });

    return items
      .filter((item) => (filter === 'all' ? true : item.kind === filter))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [db.moodCheckIns, db.journalEntries, db.practiceSessions, db.nextSteps, filter]);

  // Last 14 mood check-ins chronologically for SVG trend line
  const chartPoints = useMemo(() => {
    return [...db.moodCheckIns].slice(0, 14).reverse();
  }, [db.moodCheckIns]);

  const svgWidth = 640;
  const svgHeight = 160;
  const padX = 28;
  const padY = 18;

  const polylinePoints = useMemo(() => {
    if (chartPoints.length === 0) return '';
    const innerW = svgWidth - padX * 2;
    const innerH = svgHeight - padY * 2;
    return chartPoints
      .map((pt, idx) => {
        const x =
          chartPoints.length === 1
            ? svgWidth / 2
            : padX + (idx / (chartPoints.length - 1)) * innerW;
        const y = padY + ((10 - pt.intensity) / 9) * innerH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [chartPoints]);

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6 lg:p-8 bg-sanctuary-paper text-sanctuary-ink">
      <div className="max-w-5xl mx-auto space-y-6">
        <header>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-sanctuary-ink">
            Mood &amp; Personal Progress Timeline
          </h1>
          <p className="mt-1 text-sm text-sanctuary-muted">
            Notice your own patterns over time at your own pace.
          </p>
        </header>

        {/* Explicit Non-Diagnostic Transparency Notice */}
        <div className="rounded-2xl bg-sanctuary-dew/60 border border-sanctuary-border px-4 py-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-sanctuary-pine">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <p>
            <strong>Based strictly on your own entries:</strong> This timeline reflects only the moods, journals, and coping practices you have recorded yourself. Anbe - SIVAM never scores your mental health or provides a clinical diagnosis.
          </p>
        </div>

        {/* Summary Counters (Clean unboxed typography, tabular-nums) */}
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          <div className="rounded-2xl bg-white border border-sanctuary-border p-4">
            <p className="text-xs font-medium text-sanctuary-muted">Mood check-ins</p>
            <p className="mt-1 text-2xl font-bold text-sanctuary-ink tabular-nums">
              {db.moodCheckIns.length}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-sanctuary-border p-4">
            <p className="text-xs font-medium text-sanctuary-muted">Journal entries</p>
            <p className="mt-1 text-2xl font-bold text-sanctuary-ink tabular-nums">
              {db.journalEntries.length}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-sanctuary-border p-4">
            <p className="text-xs font-medium text-sanctuary-muted">Guided practices</p>
            <p className="mt-1 text-2xl font-bold text-sanctuary-ink tabular-nums">
              {db.practiceSessions.length}
            </p>
          </div>
        </div>

        {/* Check-In Form + Intensity Trend SVG */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleLog}
            className="lg:col-span-5 rounded-3xl bg-white border border-sanctuary-border p-5 space-y-4"
          >
            <h2 className="text-base font-bold text-sanctuary-ink">Log a Mood Check-In</h2>

            <div className="grid grid-cols-3 gap-1.5">
              {MOOD_EMOTIONS.map((m) => {
                const active = emotion === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setEmotion(m.id)}
                    className={`rounded-xl px-2.5 py-2 text-xs font-medium border transition cursor-pointer ${
                      active
                        ? 'bg-sanctuary-deep text-sanctuary-dew border-sanctuary-deep'
                        : 'bg-sanctuary-paper/60 text-sanctuary-ink border-sanctuary-border hover:bg-sanctuary-dew/50'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-semibold text-sanctuary-muted">Self-rated intensity</span>
                <span className="font-mono font-bold text-sanctuary-pine tabular-nums">
                  {intensity} / 10
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                value={intensity}
                onChange={(e) => setIntensity(Number(e.target.value))}
                className="w-full accent-sanctuary-pine cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-sanctuary-muted">
                <span>1 · Mild</span>
                <span>5 · Moderate</span>
                <span>10 · Very intense</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-sanctuary-muted mb-1">
                Context note (optional)
              </label>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                placeholder="What was happening around this feeling?"
                className="w-full rounded-xl border border-sanctuary-border bg-sanctuary-paper/50 px-3 py-2 text-xs text-sanctuary-ink focus:outline-none focus:ring-2 focus:ring-sanctuary-sage/40 resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-sanctuary-deep text-sanctuary-dew px-4 py-2.5 text-xs font-semibold hover:bg-sanctuary-surface transition disabled:opacity-60 cursor-pointer"
            >
              {savedNotice ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Saved to your timeline</span>
                </>
              ) : (
                <span>{saving ? 'Saving...' : 'Save mood check-in'}</span>
              )}
            </button>
          </form>

          {/* Self-Logged Intensity Trend */}
          <div className="lg:col-span-7 rounded-3xl bg-white border border-sanctuary-border p-5 flex flex-col justify-between">
            <div>
              <h2 className="text-base font-bold text-sanctuary-ink">
                Recent Self-Rated Intensity (Last {Math.min(14, chartPoints.length)} Check-Ins)
              </h2>
              <p className="text-xs text-sanctuary-muted mt-0.5">
                Plots only the 1–10 intensity numbers you logged—higher means stronger emotional intensity, not “good” or “bad”.
              </p>
            </div>

            {chartPoints.length === 0 ? (
              <div className="py-12 text-center text-xs text-sanctuary-muted">
                Log your first mood check-in on the left to start seeing your personal intensity trend.
              </div>
            ) : (
              <div className="mt-4">
                <svg
                  viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                  className="w-full h-44 overflow-visible"
                  role="img"
                  aria-label="Mood intensity history chart"
                >
                  {[1, 5, 10].map((lvl) => {
                    const y = padY + ((10 - lvl) / 9) * (svgHeight - padY * 2);
                    return (
                      <g key={lvl}>
                        <line
                          x1={padX}
                          y1={y}
                          x2={svgWidth - padX}
                          y2={y}
                          stroke="#D9CEBC"
                          strokeDasharray="4 4"
                          strokeWidth="1"
                        />
                        <text
                          x={6}
                          y={y + 4}
                          fontSize="10"
                          fill="#4A6A73"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {lvl}
                        </text>
                      </g>
                    );
                  })}

                  {chartPoints.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#477C83"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={polylinePoints}
                    />
                  )}

                  {chartPoints.map((pt, idx) => {
                    const innerW = svgWidth - padX * 2;
                    const innerH = svgHeight - padY * 2;
                    const x =
                      chartPoints.length === 1
                        ? svgWidth / 2
                        : padX + (idx / (chartPoints.length - 1)) * innerW;
                    const y = padY + ((10 - pt.intensity) / 9) * innerH;
                    return (
                      <g key={pt.id}>
                        <circle cx={x} cy={y} r="5" fill="#234653" stroke="#F8F4EC" strokeWidth="2" />
                        <title>
                          {pt.emotion} ({pt.intensity}/10) on {new Date(pt.createdAt).toLocaleDateString()}
                        </title>
                      </g>
                    );
                  })}
                </svg>

                <div className="mt-2 flex items-center justify-between text-[11px] text-sanctuary-muted tabular-nums">
                  <span>
                    {new Date(chartPoints[0].createdAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </span>
                  <span>
                    Latest: {chartPoints[chartPoints.length - 1].emotion} ({chartPoints[chartPoints.length - 1].intensity}/10)
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Chronological Timeline */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-sanctuary-ink flex items-center gap-2">
              <Calendar className="w-4 h-4 text-sanctuary-pine" />
              <span>Timeline</span>
            </h2>

            <div className="inline-flex rounded-xl bg-white border border-sanctuary-border p-1">
              {(
                [
                  ['all', 'All'],
                  ['mood', 'Moods'],
                  ['journal', 'Journals'],
                  ['practice', 'Practices'],
                ] as Array<[TimelineFilter, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilter(id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    filter === id
                      ? 'bg-sanctuary-deep text-sanctuary-dew'
                      : 'text-sanctuary-muted hover:text-sanctuary-ink'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {timelineItems.length === 0 ? (
            <div className="rounded-2xl bg-white border border-sanctuary-border p-8 text-center">
              <p className="text-sm font-semibold text-sanctuary-ink">Your timeline is quiet so far</p>
              <p className="mt-1 text-xs text-sanctuary-muted">
                As you log moods, write journal reflections, or complete coping practices, they will appear here in chronological order.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {timelineItems.map((item) => (
                <div
                  key={`${item.kind}-${item.id}`}
                  className="rounded-2xl bg-white border border-sanctuary-border p-4 flex items-start justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-sanctuary-ink">{item.title}</p>
                    <p className="text-xs text-sanctuary-pine font-medium mt-0.5 tabular-nums">
                      {new Date(item.date).toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}{' '}
                      · {item.subtitle}
                    </p>
                    <p className="mt-1.5 text-xs sm:text-sm text-sanctuary-muted leading-relaxed">
                      {item.body}
                    </p>
                  </div>

                  {item.canDeleteMood && (
                    <button
                      type="button"
                      onClick={() => onDeleteMood(item.id)}
                      aria-label="Delete mood check-in"
                      className="rounded-lg p-1.5 text-sanctuary-muted hover:text-crisis-red hover:bg-red-50 transition cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
