import React, { useEffect, useState } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Volume2,
  Play,
  Pause,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type { CopingExercise, MoodEmotion, PracticeSessionRecord } from '../types';
import { MOOD_EMOTIONS } from '../data/exercises';

export interface PracticeRunnerModalProps {
  exercise: CopingExercise;
  onClose: () => void;
  onComplete: (record: Omit<PracticeSessionRecord, 'id' | 'completedAt'>) => Promise<void>;
  onSpeakStep?: (text: string) => void;
  speakEnabled?: boolean;
}

type BreathPhase = 'inhale' | 'hold' | 'exhale' | 'rest';

export const PracticeRunnerModal: React.FC<PracticeRunnerModalProps> = ({
  exercise,
  onClose,
  onComplete,
  onSpeakStep,
  speakEnabled = true,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [stepNotes, setStepNotes] = useState<Record<number, string>>({});
  const [beforeMood, setBeforeMood] = useState<MoodEmotion | ''>('');
  const [afterFeeling, setAfterFeeling] = useState('');
  const [saving, setSaving] = useState(false);

  // Interactive breathing pacer state
  const pattern = exercise.breathPattern || {
    inhaleSec: 4,
    holdSec: 4,
    exhaleSec: 6,
    restSec: 2,
    cycles: 4,
  };
  const [pacerRunning, setPacerRunning] = useState(false);
  const [pacerCycle, setPacerCycle] = useState(1);
  const [breathPhase, setBreathPhase] = useState<BreathPhase>('inhale');
  const [phaseSecondsLeft, setPhaseSecondsLeft] = useState(pattern.inhaleSec);

  useEffect(() => {
    if (!pacerRunning) return;
    const timer = window.setInterval(() => {
      setPhaseSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;
        if (breathPhase === 'inhale') {
          if (pattern.holdSec > 0) {
            setBreathPhase('hold');
            return pattern.holdSec;
          }
          setBreathPhase('exhale');
          return pattern.exhaleSec;
        }
        if (breathPhase === 'hold') {
          setBreathPhase('exhale');
          return pattern.exhaleSec;
        }
        if (breathPhase === 'exhale') {
          if (pattern.restSec > 0) {
            setBreathPhase('rest');
            return pattern.restSec;
          }
        }
        // End of cycle
        if (pacerCycle >= pattern.cycles) {
          setPacerRunning(false);
          setBreathPhase('inhale');
          return pattern.inhaleSec;
        }
        setPacerCycle((c) => c + 1);
        setBreathPhase('inhale');
        return pattern.inhaleSec;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [pacerRunning, breathPhase, pacerCycle, pattern]);

  const currentStep = exercise.steps[stepIdx];
  const isLastStep = stepIdx === exercise.steps.length - 1;

  const resetPacer = () => {
    setPacerRunning(false);
    setPacerCycle(1);
    setBreathPhase('inhale');
    setPhaseSecondsLeft(pattern.inhaleSec);
  };

  const handleFinish = async () => {
    setSaving(true);
    try {
      const compiledNotes = exercise.steps
        .map((st, idx) => {
          const val = (stepNotes[idx] || '').trim();
          return val ? `${st.title}: ${val}` : '';
        })
        .filter(Boolean)
        .join(' | ');
      await onComplete({
        exerciseId: exercise.id,
        exerciseTitle: exercise.title,
        category: exercise.category,
        durationMinutes: exercise.durationMinutes,
        reflectionNote: compiledNotes.slice(0, 1200),
        beforeMood: beforeMood || null,
        afterFeeling: afterFeeling.trim().slice(0, 200) || undefined,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const pacerScale =
    !pacerRunning
      ? 'scale-95'
      : breathPhase === 'inhale'
      ? 'scale-110'
      : breathPhase === 'hold'
      ? 'scale-110'
      : breathPhase === 'exhale'
      ? 'scale-85'
      : 'scale-90';

  const phaseLabel =
    breathPhase === 'inhale'
      ? 'Breathe in gently'
      : breathPhase === 'hold'
      ? 'Hold softly'
      : breathPhase === 'exhale'
      ? 'Exhale slowly'
      : 'Rest naturally';

  return (
    <div
      className="fixed inset-0 z-40 bg-sanctuary-deep/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="practice-runner-title"
    >
      <div className="w-full max-w-2xl rounded-3xl bg-sanctuary-paper text-sanctuary-ink border border-sanctuary-border shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="sivam-hero-shell text-sanctuary-dew px-6 py-5 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-sanctuary-mist">
              Practice Mode · {exercise.categoryLabel} · {exercise.durationMinutes} min · Step {stepIdx + 1} of {exercise.steps.length}
            </p>
            <h2 id="practice-runner-title" className="mt-1 text-xl font-bold text-sanctuary-dew">
              {exercise.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close exercise"
            className="rounded-xl p-2 text-sanctuary-mist hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Progress Bar */}
        <div className="h-1.5 bg-sanctuary-border/60 w-full">
          <div
            className="h-full bg-sanctuary-sage transition-all duration-300"
            style={{ width: `${((stepIdx + 1) / exercise.steps.length) * 100}%` }}
          />
        </div>

        {/* Body */}
        <div className="p-6 sm:p-7 space-y-5 max-h-[72vh] overflow-y-auto">
          {stepIdx === 0 && (
            <div className="rounded-2xl bg-white border border-sanctuary-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-sanctuary-muted">
                <span className="font-semibold text-sanctuary-ink">Optional check-in before starting:</span> how do you feel right now?
              </div>
              <select
                value={beforeMood}
                onChange={(e) => setBeforeMood(e.target.value as MoodEmotion | '')}
                className="rounded-xl border border-sanctuary-border bg-sanctuary-paper px-3 py-1.5 text-xs font-medium text-sanctuary-ink focus:outline-none focus:ring-2 focus:ring-sanctuary-sage/40"
              >
                <option value="">Skip for now</option>
                {MOOD_EMOTIONS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Optional Breathing Pacer */}
          {exercise.hasBreathingPacer && stepIdx === 1 && (
            <div className="rounded-2xl bg-sanctuary-deep text-sanctuary-dew p-6 flex flex-col items-center text-center">
              <div
                className={`w-36 h-36 rounded-full border-2 border-sanctuary-mist/60 bg-sanctuary-pine/55 flex flex-col items-center justify-center transition-transform duration-1000 ease-in-out ${pacerScale}`}
              >
                <span className="text-xs font-medium text-sanctuary-mist">{phaseLabel}</span>
                <span className="mt-1 text-3xl font-bold tabular-nums text-sanctuary-dew">
                  {phaseSecondsLeft}s
                </span>
                <span className="mt-1 text-[11px] text-sanctuary-mist/80 tabular-nums">
                  Cycle {pacerCycle} of {pattern.cycles}
                </span>
              </div>
              <div className="mt-5 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setPacerRunning((r) => !r)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sanctuary-dew text-sanctuary-deep px-4 py-2 text-xs font-bold hover:opacity-95 transition cursor-pointer"
                >
                  {pacerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{pacerRunning ? 'Pause pacer' : 'Start breathing pacer'}</span>
                </button>
                <button
                  type="button"
                  onClick={resetPacer}
                  className="inline-flex items-center gap-1 rounded-xl border border-sanctuary-mist/30 px-3 py-2 text-xs text-sanctuary-mist hover:text-white transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          )}

          {/* Active Step Instruction */}
          <div className="rounded-2xl bg-white border border-sanctuary-border p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-sanctuary-sage">Step {currentStep.index}</p>
                <h3 className="mt-0.5 text-lg font-bold text-sanctuary-ink">{currentStep.title}</h3>
              </div>
              {onSpeakStep && speakEnabled && (
                <button
                  type="button"
                  onClick={() => onSpeakStep(`${currentStep.title}. ${currentStep.instruction}`)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sanctuary-border bg-sanctuary-paper px-3 py-1.5 text-xs font-semibold text-sanctuary-pine hover:bg-sanctuary-dew/60 transition cursor-pointer shrink-0"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Read aloud</span>
                </button>
              )}
            </div>

            <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-sanctuary-ink/90">
              {currentStep.instruction}
            </p>

            {currentStep.prompt && (
              <div className="mt-4">
                <label className="block text-xs font-semibold text-sanctuary-muted mb-1.5">
                  {currentStep.prompt}
                </label>
                <textarea
                  rows={3}
                  value={stepNotes[stepIdx] || ''}
                  onChange={(e) =>
                    setStepNotes((prev) => ({
                      ...prev,
                      [stepIdx]: e.target.value,
                    }))
                  }
                  placeholder="Write privately here (optional)..."
                  className="w-full rounded-xl border border-sanctuary-border bg-sanctuary-paper/60 px-3.5 py-2.5 text-sm text-sanctuary-ink focus:outline-none focus:ring-2 focus:ring-sanctuary-sage/40 resize-none"
                />
              </div>
            )}
          </div>

          {isLastStep && (
            <div className="rounded-2xl bg-sanctuary-dew/45 border border-sanctuary-border p-4">
              <label className="block text-xs font-semibold text-sanctuary-pine mb-1.5">
                How do you feel after taking this pause? (optional)
              </label>
              <input
                type="text"
                value={afterFeeling}
                onChange={(e) => setAfterFeeling(e.target.value)}
                maxLength={180}
                placeholder="e.g., A little steadier, shoulders looser, clearer next step..."
                className="w-full rounded-xl border border-sanctuary-border bg-white px-3.5 py-2 text-sm text-sanctuary-ink focus:outline-none focus:ring-2 focus:ring-sanctuary-sage/40"
              />
            </div>
          )}

          <p className="text-[11px] text-sanctuary-muted leading-relaxed flex items-start gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-sanctuary-sage shrink-0 mt-0.5" />
            <span>{exercise.evidenceNote} Self-guided wellbeing practice — not medical or clinical therapy.</span>
          </p>
        </div>

        {/* Footer Controls */}
        <div className="px-6 py-4 bg-white border-t border-sanctuary-border flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sanctuary-border px-4 py-2 text-xs font-semibold text-sanctuary-ink hover:bg-sanctuary-paper transition disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Previous</span>
          </button>

          {!isLastStep ? (
            <button
              type="button"
              onClick={() => setStepIdx((i) => Math.min(exercise.steps.length - 1, i + 1))}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sanctuary-deep text-sanctuary-dew px-5 py-2.5 text-xs font-semibold hover:bg-sanctuary-surface transition cursor-pointer"
            >
              <span>Next step</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={handleFinish}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sanctuary-deep text-sanctuary-dew px-5 py-2.5 text-xs font-semibold hover:bg-sanctuary-surface transition disabled:opacity-60 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Complete & save to timeline'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
