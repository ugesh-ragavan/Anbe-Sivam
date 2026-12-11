import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Flame, Pause, Play, Plus, Trophy, X } from 'lucide-react';
import type { FocusSprintSession } from '../types';

interface FocusSprintCardProps {
  sprint: FocusSprintSession;
  pillarLabel: string;
  darkSurface?: boolean;
  onComplete: (sprintId: string, taskTitle: string, pillar: string) => void;
  onCancel?: (sprintId: string) => void;
}

function formatTimer(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const FocusSprintCard: React.FC<FocusSprintCardProps> = ({
  sprint,
  pillarLabel,
  darkSurface = false,
  onComplete,
  onCancel,
}) => {
  const [remainingSec, setRemainingSec] = useState<number>(() => {
    if (sprint.status === 'completed') return 0;
    if (sprint.startedAt && sprint.status === 'running') {
      const elapsed = Math.floor((Date.now() - new Date(sprint.startedAt).getTime()) / 1000);
      return Math.max(0, sprint.durationSeconds - elapsed);
    }
    return sprint.durationSeconds;
  });
  const [totalSec, setTotalSec] = useState<number>(sprint.durationSeconds);
  const [isRunning, setIsRunning] = useState<boolean>(sprint.status === 'running');
  const completedRef = useRef<boolean>(sprint.status === 'completed');

  useEffect(() => {
    if (sprint.status === 'completed') {
      completedRef.current = true;
      setIsRunning(false);
      setRemainingSec(0);
    } else if (sprint.status === 'cancelled') {
      setIsRunning(false);
    }
  }, [sprint.status]);

  useEffect(() => {
    if (!isRunning || sprint.status === 'completed' || sprint.status === 'cancelled') {
      return;
    }
    const id = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          if (!completedRef.current) {
            completedRef.current = true;
            setIsRunning(false);
            onComplete(sprint.id, sprint.taskTitle, sprint.pillar);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRunning, sprint.id, sprint.taskTitle, sprint.pillar, sprint.status, onComplete]);

  if (sprint.status === 'cancelled') {
    return (
      <div
        className={`mt-2.5 rounded-2xl border px-3.5 py-2.5 text-xs ${
          darkSurface
            ? 'bg-black/20 border-sanctuary-mist/20 text-sanctuary-mist/75'
            : 'bg-sanctuary-dew/35 border-sanctuary-border text-sanctuary-muted'
        }`}
      >
        Sprint skipped — no pressure, grab another one whenever you feel like it.
      </div>
    );
  }

  const isCompleted = sprint.status === 'completed' || completedRef.current;
  const progressPct = totalSec > 0 ? Math.min(100, Math.round(((totalSec - remainingSec) / totalSec) * 100)) : 100;

  return (
    <div
      className={`mt-2.5 rounded-2xl border p-3.5 transition ${
        isCompleted
          ? darkSurface
            ? 'bg-emerald-950/60 border-emerald-400/40 text-emerald-50'
            : 'bg-emerald-50/90 border-emerald-200 text-emerald-950'
          : darkSurface
          ? 'bg-[#10262E]/90 border-sanctuary-dew/35 text-sanctuary-light'
          : 'bg-sanctuary-paper border-sanctuary-pine/30 text-sanctuary-deep'
      }`}
    >
      {/* Header Row */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex items-start gap-2">
          <div
            className={`mt-0.5 h-7 w-7 rounded-xl flex items-center justify-center shrink-0 ${
              isCompleted
                ? darkSurface
                  ? 'bg-emerald-400/20 text-emerald-300'
                  : 'bg-emerald-100 text-emerald-700'
                : darkSurface
                ? 'bg-sanctuary-amber/25 text-[#F3B7A2]'
                : 'bg-sanctuary-amber/18 text-[#B5654D]'
            }`}
          >
            {isCompleted ? <Trophy className="w-4 h-4" /> : <Flame className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`text-[10px] font-bold uppercase tracking-wider ${
                  isCompleted
                    ? darkSurface
                      ? 'text-emerald-300'
                      : 'text-emerald-700'
                    : darkSurface
                    ? 'text-sanctuary-dew'
                    : 'text-sanctuary-pine'
                }`}
              >
                {isCompleted ? 'Sprint Crushed' : '10-Min Focus Sprint'}
              </span>
              <span
                className={`text-[10px] font-medium ${
                  darkSurface ? 'text-sanctuary-mist/75' : 'text-[#668087]'
                }`}
              >
                · {pillarLabel}
              </span>
            </div>
            <p className="text-xs sm:text-sm font-semibold leading-snug mt-0.5 break-words">
              {sprint.taskTitle}
            </p>
          </div>
        </div>

        {/* Countdown Readout */}
        <div className="text-right shrink-0">
          <span
            className={`font-mono text-lg sm:text-xl font-extrabold tabular-nums tracking-tight ${
              isCompleted
                ? darkSurface
                  ? 'text-emerald-300'
                  : 'text-emerald-700'
                : darkSurface
                ? 'text-sanctuary-light'
                : 'text-sanctuary-deep'
            }`}
          >
            {isCompleted ? 'DONE' : formatTimer(remainingSec)}
          </span>
        </div>
      </div>

      {/* Progress Track */}
      <div
        className={`mt-2.5 h-1.5 w-full rounded-full overflow-hidden ${
          darkSurface ? 'bg-white/10' : 'bg-sanctuary-deep/10'
        }`}
      >
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            isCompleted ? 'bg-emerald-500' : 'bg-sanctuary-pine'
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Controls or Completion Banner */}
      {isCompleted ? (
        <div className="mt-2.5 flex items-center gap-1.5 text-xs font-medium">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
          <span>Celebration logged to Story → Win Wall!</span>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsRunning((r) => !r)}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                darkSurface
                  ? 'bg-sanctuary-dew text-sanctuary-deep hover:opacity-95'
                  : 'bg-sanctuary-deep text-sanctuary-light hover:bg-[#1B3842]'
              }`}
            >
              {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isRunning ? 'Pause' : 'Start'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setRemainingSec((r) => r + 120);
                setTotalSec((t) => t + 120);
              }}
              className={`inline-flex items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold border transition cursor-pointer ${
                darkSurface
                  ? 'border-sanctuary-mist/25 text-sanctuary-mist hover:text-sanctuary-light hover:bg-white/8'
                  : 'border-sanctuary-deep/15 text-sanctuary-pine hover:bg-sanctuary-deep/5'
              }`}
            >
              <Plus className="w-3 h-3" />
              <span>2m</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (!completedRef.current) {
                  completedRef.current = true;
                  setIsRunning(false);
                  setRemainingSec(0);
                  onComplete(sprint.id, sprint.taskTitle, sprint.pillar);
                }
              }}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                darkSurface
                  ? 'bg-emerald-400/20 border border-emerald-300/45 text-emerald-100 hover:bg-emerald-400/30'
                  : 'bg-sanctuary-pine/15 border border-sanctuary-pine/30 text-sanctuary-deep hover:bg-sanctuary-pine/25'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Done!</span>
            </button>

            {onCancel && (
              <button
                type="button"
                onClick={() => onCancel(sprint.id)}
                title="Dismiss sprint"
                aria-label="Dismiss sprint"
                className={`p-1.5 rounded-xl transition cursor-pointer ${
                  darkSurface
                    ? 'text-sanctuary-mist/70 hover:text-sanctuary-light hover:bg-white/10'
                    : 'text-[#668087] hover:text-sanctuary-deep hover:bg-sanctuary-deep/5'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
