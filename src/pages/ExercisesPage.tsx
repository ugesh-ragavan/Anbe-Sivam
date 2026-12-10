import React, { useMemo, useState } from 'react';
import { Play, Clock, Sparkles } from 'lucide-react';
import type { CopingExercise, ExerciseCategory } from '../types';
import { COPING_EXERCISES, EXERCISE_CATEGORY_FILTERS } from '../data/exercises';

export interface ExercisesPageProps {
  completedCountsByExerciseId: Record<string, number>;
  onStartExercise: (exercise: CopingExercise) => void;
}

export const ExercisesPage: React.FC<ExercisesPageProps> = ({
  completedCountsByExerciseId,
  onStartExercise,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'all' | ExerciseCategory>('all');

  const visibleExercises = useMemo(() => {
    if (selectedCategory === 'all') return COPING_EXERCISES;
    return COPING_EXERCISES.filter((ex) => ex.category === selectedCategory);
  }, [selectedCategory]);

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6 lg:p-8 bg-sanctuary-paper text-sanctuary-ink">
      <div className="max-w-5xl mx-auto space-y-6">
        <header>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-sanctuary-ink">
            Guided Coping Practices
          </h1>
          <p className="mt-1 text-sm text-sanctuary-muted max-w-2xl">
            Short, structured, evidence-informed exercises for everyday stress, grounding, emotional clarity, and rest. Self-guided educational practices—not medical treatment or clinical psychotherapy.
          </p>
        </header>

        {/* Interactive Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {EXERCISE_CATEGORY_FILTERS.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold border transition cursor-pointer ${
                  active
                    ? 'bg-sanctuary-deep text-sanctuary-dew border-sanctuary-deep'
                    : 'bg-white text-sanctuary-pine border-sanctuary-border hover:bg-sanctuary-dew/55'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Exercise Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleExercises.map((ex) => {
            const timesDone = completedCountsByExerciseId[ex.id] || 0;
            return (
              <article
                key={ex.id}
                className="rounded-3xl bg-white border border-sanctuary-border p-5 sm:p-6 flex flex-col justify-between gap-4"
              >
                <div>
                  <p className="text-xs font-semibold text-sanctuary-sage tabular-nums flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {ex.categoryLabel} · {ex.durationMinutes} min · {ex.steps.length} steps
                      {timesDone > 0 ? ` · Practised ${timesDone}×` : ''}
                    </span>
                  </p>

                  <h2 className="mt-1.5 text-lg font-bold text-sanctuary-ink">{ex.title}</h2>
                  <p className="mt-1.5 text-sm text-sanctuary-ink/85 leading-relaxed">{ex.summary}</p>
                  <p className="mt-2.5 text-xs text-sanctuary-muted leading-relaxed">
                    <strong className="text-sanctuary-pine">When helpful:</strong> {ex.whenHelpful}
                  </p>
                </div>

                <div className="pt-3 border-t border-sanctuary-border/70 flex items-center justify-between gap-3">
                  <span className="text-[11px] text-sanctuary-muted inline-flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-sanctuary-sage shrink-0" />
                    <span>{ex.hasBreathingPacer ? 'Includes live breathing pacer' : 'Structured step-by-step'}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onStartExercise(ex)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-sanctuary-deep text-sanctuary-dew px-4 py-2 text-xs font-semibold hover:bg-sanctuary-surface transition cursor-pointer shrink-0"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Begin practice</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
};
