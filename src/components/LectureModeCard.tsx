import React, { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Headphones,
  Loader2,
  MessageSquare,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import type { LectureSession } from '../types';

export interface LectureTopicPickerProps {
  suggestedTopics: string[];
  onStartLecture: (topic: string, chaptersCount: number) => void;
  onClose: () => void;
}

export const LectureTopicPicker: React.FC<LectureTopicPickerProps> = ({
  suggestedTopics,
  onStartLecture,
  onClose,
}) => {
  const [customTopic, setCustomTopic] = useState('');
  const [chaptersCount, setChaptersCount] = useState<number>(4);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customTopic.trim();
    if (!trimmed) return;
    onStartLecture(trimmed, chaptersCount);
  };

  return (
    <div className="pointer-events-auto max-w-xl w-full max-h-[54dvh] sm:max-h-[60vh] overflow-y-auto overscroll-contain rounded-2xl bg-[#132C35]/95 backdrop-blur-md border border-sanctuary-mist/25 px-3 py-2.5 sm:px-4 sm:py-3.5 text-sanctuary-light shadow-2xl space-y-2.5 sm:space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-7 w-7 rounded-xl bg-sanctuary-dew/15 text-sanctuary-dew flex items-center justify-center shrink-0">
            <Headphones className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-wide text-sanctuary-light">
              Lecture Time with Anbu
            </p>
            <p className="text-[11px] text-sanctuary-mist/80 truncate">
              Chapter-by-chapter audio deep dive (~45s per chapter, on demand)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close lecture picker"
          className="p-1.5 rounded-lg text-sanctuary-mist/75 hover:text-sanctuary-light hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Personalized quick topic suggestions */}
      <div className="flex flex-wrap gap-1.5">
        {suggestedTopics.slice(0, 4).map((topic) => (
          <button
            key={topic}
            type="button"
            onClick={() => onStartLecture(topic, chaptersCount)}
            className="rounded-xl bg-white/8 hover:bg-white/16 border border-sanctuary-mist/20 px-2.5 py-1.5 text-xs font-medium text-sanctuary-light transition cursor-pointer text-left"
          >
            {topic}
          </button>
        ))}
      </div>

      {/* Custom topic form + chapter length */}
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <input
          type="text"
          value={customTopic}
          onChange={(e) => setCustomTopic(e.target.value)}
          placeholder="Or type any topic (e.g., dopamine reset, stoicism, interviews)..."
          className="flex-1 min-w-0 rounded-xl bg-black/25 border border-sanctuary-mist/25 px-3 py-2 text-xs text-sanctuary-light placeholder:text-sanctuary-mist/55 focus:outline-none focus:border-sanctuary-dew/60"
        />
        <div className="flex items-center gap-1.5 shrink-0">
          <select
            aria-label="Number of lecture chapters"
            value={chaptersCount}
            onChange={(e) => setChaptersCount(Number(e.target.value))}
            className="rounded-xl bg-black/25 border border-sanctuary-mist/25 px-2.5 py-2 text-xs font-semibold text-sanctuary-light focus:outline-none cursor-pointer"
          >
            <option value={3} className="bg-[#163039]">3 ch</option>
            <option value={4} className="bg-[#163039]">4 ch</option>
            <option value={5} className="bg-[#163039]">5 ch</option>
          </select>
          <button
            type="submit"
            disabled={!customTopic.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl sivam-primary-btn text-sanctuary-deep px-3.5 py-2 text-xs font-bold hover:opacity-95 transition disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Start</span>
          </button>
        </div>
      </form>
    </div>
  );
};

export interface LecturePlayerCardProps {
  session: LectureSession;
  onTogglePause: () => void;
  onSelectChapter: (index: number) => void;
  onStop: () => void;
  onAskQuestion: (chapterTitle: string) => void;
  onNewTopic: () => void;
}

export const LecturePlayerCard: React.FC<LecturePlayerCardProps> = ({
  session,
  onTogglePause,
  onSelectChapter,
  onStop,
  onAskQuestion,
  onNewTopic,
}) => {
  const [showScript, setShowScript] = useState(false);

  if (session.status === 'loading') {
    return (
      <div className="pointer-events-auto max-w-xl w-full rounded-2xl bg-[#132C35]/94 backdrop-blur-md border border-sanctuary-mist/25 px-4 py-3 text-sanctuary-light shadow-2xl flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Loader2 className="w-4 h-4 text-sanctuary-dew animate-spin shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-sanctuary-light truncate">
              Preparing Lecture Time · {session.topic}
            </p>
            <p className="text-[11px] text-sanctuary-mist/80">
              Structuring bite-sized chapters for smooth spoken flow...
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onStop}
          aria-label="Cancel lecture"
          className="p-1.5 rounded-lg text-sanctuary-mist/75 hover:text-sanctuary-light hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }

  const total = session.chapters.length;
  const safeIndex = Math.max(0, Math.min(total - 1, session.currentIndex));
  const chapter = session.chapters[safeIndex];
  if (!chapter) return null;

  const isPlaying = session.status === 'playing';
  const isCompleted = session.status === 'completed';

  return (
    <div className="pointer-events-auto max-w-xl w-full max-h-[54dvh] sm:max-h-[60vh] overflow-y-auto overscroll-contain rounded-2xl bg-[#132C35]/94 backdrop-blur-md border border-sanctuary-mist/25 px-3 py-2.5 sm:px-3.5 sm:py-3 text-sanctuary-light shadow-2xl space-y-2 sm:space-y-2.5">
      {/* Header Row */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sanctuary-dew">
            <Headphones className="w-3 h-3 shrink-0" />
            <span>
              {isCompleted
                ? `Lecture Complete · ${total} Chapters`
                : `Lecture Time · Chapter ${safeIndex + 1} of ${total}`}
            </span>
          </div>
          <p className="text-xs sm:text-sm font-bold text-sanctuary-light truncate mt-0.5">
            {chapter.title}
          </p>
        </div>

        <button
          type="button"
          onClick={onStop}
          title="End Lecture Mode"
          aria-label="End Lecture Mode"
          className="p-1.5 rounded-lg text-sanctuary-mist/75 hover:text-sanctuary-light hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Clickable Chapter Progress Segments */}
      <div className="flex items-center gap-1.5" role="tablist" aria-label="Lecture chapters">
        {session.chapters.map((ch, idx) => {
          const active = idx === safeIndex && !isCompleted;
          const done = isCompleted || idx < safeIndex;
          return (
            <button
              key={ch.index}
              type="button"
              onClick={() => onSelectChapter(idx)}
              title={`Chapter ${idx + 1}: ${ch.title}`}
              aria-label={`Jump to chapter ${idx + 1}: ${ch.title}`}
              className={`h-1.5 flex-1 rounded-full transition cursor-pointer ${
                active
                  ? 'bg-sanctuary-dew shadow-[0_0_8px_rgba(233,220,200,0.65)]'
                  : done
                  ? 'bg-sanctuary-dew/60'
                  : 'bg-white/18 hover:bg-white/30'
              }`}
            />
          );
        })}
      </div>

      {/* Key Takeaway */}
      {chapter.takeaway && (
        <p className="text-[11px] sm:text-xs text-sanctuary-mist/90 leading-snug flex items-start gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-sanctuary-dew shrink-0 mt-0.5" />
          <span>{chapter.takeaway}</span>
        </p>
      )}

      {/* Optional Expandable Read-Along Script */}
      {showScript && (
        <div className="max-h-28 overflow-y-auto rounded-xl bg-black/25 border border-sanctuary-mist/15 px-3 py-2 text-xs text-sanctuary-light/90 leading-relaxed">
          {chapter.script}
        </div>
      )}

      {/* Transport Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1.5">
          {!isCompleted ? (
            <>
              <button
                type="button"
                disabled={safeIndex === 0}
                onClick={() => onSelectChapter(safeIndex - 1)}
                aria-label="Previous chapter"
                title="Previous chapter"
                className="inline-flex items-center justify-center h-8 w-8 rounded-xl bg-white/10 hover:bg-white/18 border border-sanctuary-mist/20 text-sanctuary-light disabled:opacity-35 transition cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onTogglePause}
                className="inline-flex items-center gap-1.5 rounded-xl sivam-primary-btn text-sanctuary-deep px-3 py-1.5 text-xs font-bold hover:opacity-95 transition cursor-pointer"
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Resume</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={safeIndex >= total - 1}
                onClick={() => onSelectChapter(safeIndex + 1)}
                aria-label="Next chapter"
                title="Next chapter"
                className="inline-flex items-center justify-center h-8 w-8 rounded-xl bg-white/10 hover:bg-white/18 border border-sanctuary-mist/20 text-sanctuary-light disabled:opacity-35 transition cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onSelectChapter(0)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 hover:bg-white/20 border border-sanctuary-mist/20 text-sanctuary-light px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay</span>
              </button>
              <button
                type="button"
                onClick={onNewTopic}
                className="inline-flex items-center gap-1.5 rounded-xl sivam-primary-btn text-sanctuary-deep px-3 py-1.5 text-xs font-bold hover:opacity-95 transition cursor-pointer"
              >
                <Headphones className="w-3.5 h-3.5" />
                <span>New topic</span>
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowScript((s) => !s)}
            className="inline-flex items-center gap-1 rounded-xl bg-black/25 hover:bg-white/12 border border-sanctuary-mist/20 px-2.5 py-1.5 text-[11px] font-medium text-sanctuary-mist hover:text-sanctuary-light transition cursor-pointer"
          >
            <BookOpen className="w-3 h-3" />
            <span>{showScript ? 'Hide text' : 'Read'}</span>
            {showScript ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
          </button>

          <button
            type="button"
            onClick={() => onAskQuestion(chapter.title)}
            title="Pause lecture and ask Anbu about this chapter"
            className="inline-flex items-center gap-1 rounded-xl bg-black/25 hover:bg-white/12 border border-sanctuary-mist/20 px-2.5 py-1.5 text-[11px] font-medium text-sanctuary-dew transition cursor-pointer"
          >
            <MessageSquare className="w-3 h-3" />
            <span>Ask</span>
          </button>

          <button
            type="button"
            onClick={onStop}
            title="Stop lecture"
            aria-label="Stop lecture"
            className="inline-flex items-center justify-center h-8 w-8 rounded-xl bg-sanctuary-amber/20 hover:bg-sanctuary-amber/35 border border-sanctuary-amber/45 text-sanctuary-light transition cursor-pointer"
          >
            <Square className="w-3 h-3 fill-current" />
          </button>
        </div>
      </div>
    </div>
  );
};
