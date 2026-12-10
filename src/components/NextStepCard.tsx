import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Edit3,
  SkipForward,
  Bookmark,
  Trash2,
  X,
  Play,
} from 'lucide-react';
import type { NextStepSuggestion } from '../types';

export interface NextStepCardProps {
  step: NextStepSuggestion;
  compact?: boolean;
  onAccept: (id: string) => void;
  onChangeStep: (id: string, title: string, detail: string) => void;
  onSkip: (id: string) => void;
  onComplete: (id: string) => void;
  onToggleSave: (id: string) => void;
  onDelete: (id: string) => void;
  onLaunchExercise?: (exerciseId: string) => void;
}

export const NextStepCard: React.FC<NextStepCardProps> = ({
  step,
  compact = false,
  onAccept,
  onChangeStep,
  onSkip,
  onComplete,
  onToggleSave,
  onDelete,
  onLaunchExercise,
}) => {
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(step.title);
  const [draftDetail, setDraftDetail] = useState(step.detail);

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim()) return;
    onChangeStep(step.id, draftTitle.trim(), draftDetail.trim());
    setEditing(false);
  };

  const statusText =
    step.status === 'completed'
      ? 'Completed'
      : step.status === 'accepted'
      ? 'Accepted · Ready when you are'
      : step.status === 'skipped'
      ? 'Skipped'
      : 'Suggested small next step';

  if (editing) {
    return (
      <form
        onSubmit={handleSaveEdit}
        className="rounded-2xl bg-white border border-sanctuary-pine/40 p-3.5 text-sanctuary-ink space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-sanctuary-pine">Adjust this step to fit you</span>
          <button
            type="button"
            onClick={() => setEditing(false)}
            aria-label="Cancel editing step"
            className="p-1 text-sanctuary-muted hover:text-sanctuary-ink cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <input
          type="text"
          value={draftTitle}
          onChange={(e) => setDraftTitle(e.target.value)}
          maxLength={100}
          placeholder="Your small step..."
          className="w-full rounded-xl border border-sanctuary-border bg-sanctuary-paper/60 px-3 py-1.5 text-xs font-semibold text-sanctuary-ink focus:outline-none focus:ring-2 focus:ring-sanctuary-pine/35"
        />
        <textarea
          rows={2}
          value={draftDetail}
          onChange={(e) => setDraftDetail(e.target.value)}
          maxLength={360}
          placeholder="Optional detail..."
          className="w-full rounded-xl border border-sanctuary-border bg-sanctuary-paper/60 px-3 py-1.5 text-xs text-sanctuary-ink focus:outline-none focus:ring-2 focus:ring-sanctuary-pine/35 resize-none"
        />
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded-lg border border-sanctuary-border px-2.5 py-1 text-[11px] font-semibold text-sanctuary-muted cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-lg bg-sanctuary-deep text-sanctuary-light px-3 py-1 text-[11px] font-semibold cursor-pointer"
          >
            <Check className="w-3 h-3" />
            <span>Save change</span>
          </button>
        </div>
      </form>
    );
  }

  return (
    <div
      className={`rounded-2xl border transition ${
        compact
          ? 'bg-sanctuary-deep/65 border-sanctuary-mist/20 text-sanctuary-light p-3'
          : 'bg-sanctuary-dew/45 border-sanctuary-border text-sanctuary-ink p-3.5 sm:p-4'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p
            className={`text-[11px] font-semibold ${
              compact ? 'text-sanctuary-mist' : 'text-sanctuary-pine'
            }`}
          >
            {statusText}
            {step.saved ? ' · Saved' : ''}
          </p>
          <p
            className={`mt-0.5 text-sm font-bold leading-snug ${
              step.status === 'completed' ? 'line-through opacity-75' : ''
            }`}
          >
            {step.title}
          </p>
          {step.detail && (
            <p
              className={`mt-1 text-xs leading-relaxed ${
                compact ? 'text-sanctuary-mist/90' : 'text-sanctuary-muted'
              }`}
            >
              {step.detail}
            </p>
          )}
        </div>
      </div>

      {/* Direct User Controls: Accept, Change, Skip, Complete, Save, Delete */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {step.status === 'offered' && (
          <button
            type="button"
            onClick={() => onAccept(step.id)}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
              compact
                ? 'sivam-primary-btn text-sanctuary-deep'
                : 'bg-sanctuary-deep text-sanctuary-light hover:bg-sanctuary-surface'
            }`}
          >
            <Check className="w-3 h-3" />
            <span>Accept</span>
          </button>
        )}

        {step.status !== 'completed' && (
          <button
            type="button"
            onClick={() => onComplete(step.id)}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border transition cursor-pointer ${
              compact
                ? 'border-sanctuary-mist/30 bg-white/10 text-sanctuary-light hover:bg-white/18'
                : 'border-sanctuary-pine/40 bg-white text-sanctuary-deep hover:bg-sanctuary-paper'
            }`}
          >
            <CheckCircle2 className="w-3 h-3" />
            <span>Complete</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setDraftTitle(step.title);
            setDraftDetail(step.detail);
            setEditing(true);
          }}
          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium border transition cursor-pointer ${
            compact
              ? 'border-sanctuary-mist/20 text-sanctuary-mist hover:text-white hover:bg-white/10'
              : 'border-sanctuary-border bg-white text-sanctuary-ink hover:bg-sanctuary-paper'
          }`}
        >
          <Edit3 className="w-3 h-3" />
          <span>Change</span>
        </button>

        {step.status !== 'skipped' && step.status !== 'completed' && (
          <button
            type="button"
            onClick={() => onSkip(step.id)}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium border transition cursor-pointer ${
              compact
                ? 'border-sanctuary-mist/20 text-sanctuary-mist hover:text-white hover:bg-white/10'
                : 'border-sanctuary-border bg-white text-sanctuary-muted hover:text-sanctuary-ink'
            }`}
          >
            <SkipForward className="w-3 h-3" />
            <span>Skip</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onToggleSave(step.id)}
          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium border transition cursor-pointer ${
            step.saved
              ? compact
                ? 'border-sanctuary-dew/50 bg-sanctuary-dew/20 text-sanctuary-light font-semibold'
                : 'border-sanctuary-pine bg-sanctuary-pine/15 text-sanctuary-deep font-semibold'
              : compact
              ? 'border-sanctuary-mist/20 text-sanctuary-mist hover:text-white hover:bg-white/10'
              : 'border-sanctuary-border bg-white text-sanctuary-muted hover:text-sanctuary-ink'
          }`}
        >
          <Bookmark className={`w-3 h-3 ${step.saved ? 'fill-current' : ''}`} />
          <span>{step.saved ? 'Saved' : 'Save'}</span>
        </button>

        {step.exerciseId && onLaunchExercise && (
          <button
            type="button"
            onClick={() => onLaunchExercise(step.exerciseId!)}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border transition cursor-pointer ${
              compact
                ? 'border-sanctuary-mist/30 bg-white/10 text-sanctuary-light hover:bg-white/20'
                : 'border-sanctuary-pine/30 bg-white text-sanctuary-pine hover:bg-sanctuary-paper'
            }`}
          >
            <Play className="w-3 h-3 fill-current" />
            <span>Try exercise</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onDelete(step.id)}
          aria-label="Delete suggested step"
          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium transition cursor-pointer ml-auto ${
            compact
              ? 'text-sanctuary-mist/80 hover:text-[#FCE3E0]'
              : 'text-sanctuary-muted hover:text-crisis-red'
          }`}
        >
          <Trash2 className="w-3 h-3" />
          <span>Delete</span>
        </button>
      </div>
    </div>
  );
};
