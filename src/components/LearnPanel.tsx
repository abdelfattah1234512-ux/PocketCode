import React, { useMemo, useState } from 'react';
import {
  Star,
  Lock,
  CheckCircle2,
  XCircle,
  Lightbulb,
  Play,
  RotateCcw,
  ArrowRight,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  GraduationCap,
} from 'lucide-react';
import {
  ExerciseCheckResult,
  ExerciseTopic,
  LearningExercise,
  LearningProgress,
  UILanguage,
} from '../types/editor';
import { LEARNING_EXERCISES } from '../data/learningExercises';
import { TOPIC_LABELS, t } from '../utils/i18n';

interface LearnPanelProps {
  activeExercise: LearningExercise | null;
  progress: LearningProgress;
  checkResults: ExerciseCheckResult[] | null;
  checkErrors?: string[];
  timedOut?: boolean;
  justCompleted: boolean;
  isChecking: boolean;
  onSelectExercise: (exercise: LearningExercise) => void;
  onExitExercise: () => void;
  onCheckSolution: () => void;
  onResetExercise: () => void;
  onNextExercise: () => void;
  language: UILanguage;
  isDark: boolean;
}

const TOPICS_ORDER: ExerciseTopic[] = [
  'html-basics',
  'css-basics',
  'flexbox',
  'grid',
  'js-basics',
  'dom',
];

export const LearnPanel: React.FC<LearnPanelProps> = ({
  activeExercise,
  progress,
  checkResults,
  checkErrors = [],
  timedOut = false,
  justCompleted,
  isChecking,
  onSelectExercise,
  onExitExercise,
  onCheckSolution,
  onResetExercise,
  onNextExercise,
  language,
  isDark,
}) => {
  const [showHint, setShowHint] = useState(false);
  const [expandedTopics, setExpandedTopics] = useState<Set<ExerciseTopic>>(
    () => new Set<ExerciseTopic>(['html-basics', 'css-basics'])
  );

  const completedSet = useMemo(() => new Set(progress.completedIds), [progress.completedIds]);

  // Unlock rule: first exercise is always unlocked, plus any completed exercise, plus the next exercise immediately following any completed exercise
  const isExerciseUnlocked = (indexInCatalog: number): boolean => {
    if (indexInCatalog === 0) return true;
    const prev = LEARNING_EXERCISES[indexInCatalog - 1];
    const current = LEARNING_EXERCISES[indexInCatalog];
    return completedSet.has(current.id) || completedSet.has(prev.id);
  };

  const toggleTopic = (topic: ExerciseTopic) => {
    setExpandedTopics((prev) => {
      const next = new Set(prev);
      if (next.has(topic)) next.delete(topic);
      else next.add(topic);
      return next;
    });
  };

  const activeIdx = activeExercise
    ? LEARNING_EXERCISES.findIndex((e) => e.id === activeExercise.id)
    : -1;
  const hasNextExercise = activeIdx >= 0 && activeIdx < LEARNING_EXERCISES.length - 1;
  const allChecksPassed = Boolean(checkResults && checkResults.length > 0 && checkResults.every((r) => r.passed));

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Top Progress Strip */}
      <div
        className={`p-2.5 border-b space-y-2 shrink-0 ${
          isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-100 border-slate-200'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-500 flex items-center justify-center shrink-0">
            <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold leading-tight">
              {progress.stars} {t(language, 'starsEarned')}
            </div>
            <div className={`text-[11px] leading-tight ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              {progress.completedIds.length} / {LEARNING_EXERCISES.length} {t(language, 'lessonsCompleted')}
            </div>
          </div>
        </div>

        {activeExercise && (
          <button
            type="button"
            onClick={onExitExercise}
            className={`w-full min-h-[34px] px-2.5 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition ${
              isDark
                ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-200'
            }`}
          >
            {language === 'ar' ? (
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate">{t(language, 'exitSandbox')}</span>
          </button>
        )}
      </div>

      {/* Progress Bar */}
      <div className={`h-1.5 w-full shrink-0 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}>
        <div
          className="h-full bg-emerald-500 transition-all duration-300"
          style={{
            width: `${Math.round((progress.completedIds.length / LEARNING_EXERCISES.length) * 100)}%`,
          }}
        />
      </div>

      {activeExercise ? (
        /* Active Exercise View inside Sidebar */
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {/* Sandbox Safety Notice */}
          <div
            className={`p-2 rounded-lg border text-[11px] font-medium ${
              isDark
                ? 'bg-cyan-950/40 border-cyan-500/30 text-cyan-200'
                : 'bg-cyan-50 border-cyan-300 text-cyan-900'
            }`}
          >
            {t(language, 'sandboxNotice')}
          </div>

          {/* Exercise Header & Instructions */}
          <div className="space-y-1.5">
            <div className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-sky-400' : 'text-sky-700'}`}>
              {TOPIC_LABELS[activeExercise.topic][language]}
            </div>
            <h3 dir="rtl" className="text-sm font-bold leading-snug text-right">
              {activeExercise.title}
            </h3>
            <p
              dir="rtl"
              className={`text-xs leading-relaxed text-right ${
                isDark ? 'text-slate-300' : 'text-slate-700'
              }`}
            >
              {activeExercise.instructions}
            </p>
          </div>

          {/* Hint Toggle */}
          <div>
            <button
              type="button"
              onClick={() => setShowHint((v) => !v)}
              className={`min-h-[36px] px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition ${
                isDark
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-300 hover:bg-amber-500/20'
                  : 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>{showHint ? t(language, 'hideHint') : t(language, 'showHint')}</span>
            </button>
            {showHint && (
              <div
                dir="rtl"
                className={`mt-2 p-2.5 rounded-lg border text-xs leading-relaxed text-right ${
                  isDark
                    ? 'bg-slate-800/80 border-slate-700 text-amber-100'
                    : 'bg-amber-50 border-amber-200 text-slate-800'
                }`}
              >
                {activeExercise.hint}
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isChecking}
              onClick={onCheckSolution}
              className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-98 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow transition disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{isChecking ? t(language, 'loading') : t(language, 'checkSolution')}</span>
            </button>

            <button
              type="button"
              onClick={onResetExercise}
              title={t(language, 'resetExercise')}
              className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Celebration Banner */}
          {justCompleted && (
            <div
              className={`pc-celebrate p-3 rounded-xl border space-y-2 ${
                isDark
                  ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-100'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-900'
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-xs">
                <Star className="w-4 h-4 fill-amber-400 text-amber-400 shrink-0" />
                <span>{t(language, 'allPassedTitle')}</span>
              </div>
              <p className="text-[11px] opacity-90">{t(language, 'allPassedSubtitle')}</p>
              {hasNextExercise && (
                <button
                  type="button"
                  onClick={() => {
                    setShowHint(false);
                    onNextExercise();
                  }}
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition"
                >
                  <span>{t(language, 'nextExercise')}</span>
                  {language === 'ar' ? (
                    <ArrowLeft className="w-3.5 h-3.5" />
                  ) : (
                    <ArrowRight className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
          )}

          {/* Runtime Error or Timeout Notice */}
          {timedOut && (
            <div className="p-2.5 rounded-xl border bg-amber-500/15 border-amber-500/40 text-amber-300 text-xs font-medium">
              {t(language, 'learnTimedOutError')}
            </div>
          )}

          {checkErrors.length > 0 && (
            <div className="p-2.5 rounded-xl border bg-rose-500/15 border-rose-500/40 text-rose-300 text-xs space-y-1">
              <div className="font-semibold">{t(language, 'learnRuntimeErrorPrefix')}</div>
              <div className="font-mono text-[11px] break-words" dir="ltr">
                {checkErrors[0]}
              </div>
            </div>
          )}

          {/* Per-Check Results Checklist */}
          {checkResults && (
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                {allChecksPassed ? t(language, 'checkResults') : t(language, 'someFailedTitle')}
              </div>
              {checkResults.map((res, idx) => (
                <div
                  key={idx}
                  dir="rtl"
                  className={`p-2.5 rounded-xl border text-xs space-y-1 text-right ${
                    res.passed
                      ? isDark
                        ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-200'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : isDark
                      ? 'bg-rose-950/30 border-rose-500/30 text-rose-200'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  <div className="flex items-start gap-2 font-semibold">
                    {res.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <span>{res.label}</span>
                  </div>
                  {!res.passed && res.explanation && (
                    <p className="text-[11px] opacity-85 ps-6 leading-relaxed">{res.explanation}</p>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Switch Exercise Link */}
          <div className="pt-2 border-t border-slate-700/30">
            <button
              type="button"
              onClick={onExitExercise}
              className={`w-full py-2 text-xs font-medium rounded-lg transition ${
                isDark ? 'text-sky-400 hover:bg-slate-800' : 'text-sky-700 hover:bg-slate-200'
              }`}
            >
              {t(language, 'learnTitle')}
            </button>
          </div>
        </div>
      ) : (
        /* Course & Exercise Catalog */
        <div className="flex-1 overflow-y-auto p-2 space-y-2">
          <div
            className={`p-2.5 rounded-xl border flex items-start gap-2.5 ${
              isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <GraduationCap className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs font-bold">{t(language, 'learnTitle')}</div>
              <div className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {t(language, 'learnSubtitle')}
              </div>
            </div>
          </div>

          {TOPICS_ORDER.map((topic) => {
            const topicExercises = LEARNING_EXERCISES.filter((ex) => ex.topic === topic);
            const isTopicExpanded = expandedTopics.has(topic);
            const doneInTopic = topicExercises.filter((ex) => completedSet.has(ex.id)).length;

            return (
              <div
                key={topic}
                className={`rounded-xl border overflow-hidden ${
                  isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-white'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleTopic(topic)}
                  aria-expanded={isTopicExpanded}
                  className={`w-full px-2.5 py-2.5 flex items-center justify-between text-xs font-bold transition ${
                    isDark ? 'hover:bg-slate-800/80 text-slate-200' : 'hover:bg-slate-100 text-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-1.5 truncate">
                    {isTopicExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    )}
                    <span className="truncate">{TOPIC_LABELS[topic][language]}</span>
                  </div>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                      doneInTopic === topicExercises.length
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : isDark
                        ? 'bg-slate-800 text-slate-400'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {doneInTopic}/{topicExercises.length}
                  </span>
                </button>

                {isTopicExpanded && (
                  <div className={`border-t divide-y ${isDark ? 'border-slate-800 divide-slate-800/60' : 'border-slate-200 divide-slate-100'}`}>
                    {topicExercises.map((ex) => {
                      const globalIndex = LEARNING_EXERCISES.findIndex((item) => item.id === ex.id);
                      const isDone = completedSet.has(ex.id);
                      const unlocked = isExerciseUnlocked(globalIndex);

                      return (
                        <button
                          key={ex.id}
                          type="button"
                          disabled={!unlocked}
                          onClick={() => {
                            setShowHint(false);
                            onSelectExercise(ex);
                          }}
                          title={!unlocked ? t(language, 'exerciseLocked') : ex.title}
                          className={`w-full min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 text-start text-xs transition ${
                            !unlocked
                              ? 'opacity-45 cursor-not-allowed'
                              : isDark
                              ? 'hover:bg-slate-800 text-slate-200'
                              : 'hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <span className="truncate font-medium">{ex.title}</span>
                          <span className="shrink-0">
                            {isDone ? (
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                            ) : unlocked ? (
                              <ChevronRight className="w-3.5 h-3.5 text-sky-400" />
                            ) : (
                              <Lock className="w-3.5 h-3.5 text-slate-500" />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
