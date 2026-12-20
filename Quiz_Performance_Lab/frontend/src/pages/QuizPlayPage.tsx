import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Compass,
  Flame,
  LayoutDashboard,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trophy,
  XCircle,
  Zap,
} from 'lucide-react';
import { completeQuizAttempt, startQuizAttempt, submitQuizAnswer } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import type {
  CompleteAttemptResponse,
  Difficulty,
  PlayQuestion,
  QuizMode,
  SubmitAnswerResponse,
} from '../types/quiz';
import { DifficultyBadge, ModeBadge } from '../components/DifficultyBadge';
import { EmptyState, SkeletonCard } from '../components/SkeletonCard';

const OPTION_THEMES = [
  {
    label: 'A',
    shape: '▲',
    base: 'from-rose-600/90 to-red-600/90 border-rose-400/50 hover:shadow-[0_0_24px_rgba(244,63,94,0.35)] hover:-translate-y-0.5',
  },
  {
    label: 'B',
    shape: '◆',
    base: 'from-blue-600/90 to-cyan-600/90 border-cyan-400/50 hover:shadow-[0_0_24px_rgba(0,245,255,0.3)] hover:-translate-y-0.5',
  },
  {
    label: 'C',
    shape: '●',
    base: 'from-amber-500/90 to-orange-500/90 border-amber-300/50 hover:shadow-[0_0_24px_rgba(249,115,22,0.35)] hover:-translate-y-0.5',
  },
  {
    label: 'D',
    shape: '■',
    base: 'from-emerald-600/90 to-teal-600/90 border-emerald-400/50 hover:shadow-[0_0_24px_rgba(16,185,129,0.35)] hover:-translate-y-0.5',
  },
] as const;

interface AnswerAuditItem {
  question: PlayQuestion;
  selectedOption: number | null;
  result: SubmitAnswerResponse;
}

export const QuizPlayPage: React.FC = () => {
  const { quizId } = useParams();
  const [searchParams] = useSearchParams();
  const { refreshProfile } = useAuth();
  const { notify } = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [attemptId, setAttemptId] = useState<number | null>(null);
  const [mode, setMode] = useState<QuizMode>('practice');
  const [questions, setQuestions] = useState<PlayQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  const [timeLeft, setTimeLeft] = useState(30);
  const [submitting, setSubmitting] = useState(false);
  const [selectedOption, setSelectedOption] = useState<1 | 2 | 3 | 4 | null>(null);
  const [feedback, setFeedback] = useState<SubmitAnswerResponse | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [survivalEnded, setSurvivalEnded] = useState(false);

  const [history, setHistory] = useState<AnswerAuditItem[]>([]);
  const [completed, setCompleted] = useState<CompleteAttemptResponse | null>(null);

  const questionStartMsRef = useRef<number>(Date.now());
  const sessionStartMsRef = useRef<number>(Date.now());
  const lockedRef = useRef<boolean>(false);

  const startSession = useCallback(async () => {
    setLoading(true);
    setError(null);
    setCompleted(null);
    setHistory([]);
    setFeedback(null);
    setSelectedOption(null);
    setCurrentIndex(0);
    setScore(0);
    setStreak(0);
    setSurvivalEnded(false);
    lockedRef.current = false;

    try {
      const modeParam = (searchParams.get('mode') as QuizMode) || 'practice';
      const diffParam = (searchParams.get('difficulty') as Difficulty | 'mixed') || null;
      const subjectParam = searchParams.get('subjectId') ? Number(searchParams.get('subjectId')) : null;
      const chapterParam = searchParams.get('chapterId') ? Number(searchParams.get('chapterId')) : null;
      const countParam = searchParams.get('count') ? Number(searchParams.get('count')) : 10;

      const res = await startQuizAttempt({
        quizId: quizId ? Number(quizId) : null,
        mode: modeParam,
        difficulty: diffParam,
        subjectId: subjectParam,
        chapterId: chapterParam,
        questionCount: countParam,
      });

      setAttemptId(res.attempt_id);
      setMode(res.mode);
      setQuestions(res.questions);
      const firstLimit = res.questions[0]?.time_limit_seconds || 30;
      setTimeLeft(firstLimit);
      questionStartMsRef.current = Date.now();
      sessionStartMsRef.current = Date.now();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to launch this quiz right now.');
    } finally {
      setLoading(false);
    }
  }, [quizId, searchParams]);

  useEffect(() => {
    void startSession();
  }, [startSession]);

  const currentQuestion = questions[currentIndex];

  const handleSubmitAnswer = useCallback(
    async (choice: 1 | 2 | 3 | 4 | null) => {
      if (!attemptId || !currentQuestion || lockedRef.current || feedback) return;
      lockedRef.current = true;
      setSubmitting(true);
      setSelectedOption(choice);

      const elapsedMs = Math.max(0, Date.now() - questionStartMsRef.current);
      try {
        const res = await submitQuizAnswer({
          attemptId,
          questionId: currentQuestion.id,
          selectedOption: choice,
          timeSpentMs: elapsedMs,
        });
        setFeedback(res);
        setScore(res.total_score);
        setStreak(res.current_streak);
        setHistory((prev) => [...prev, { question: currentQuestion, selectedOption: choice, result: res }]);

        if (mode === 'survival' && !res.is_correct) {
          setSurvivalEnded(true);
          notify('Survival Run Ended', 'One miss ends Survival Mode — wrap up your score card!', 'info');
        }
      } catch (err) {
        lockedRef.current = false;
        notify('Submission Issue', err instanceof Error ? err.message : 'Could not save that answer.', 'error');
      } finally {
        setSubmitting(false);
      }
    },
    [attemptId, currentQuestion, feedback, mode, notify]
  );

  useEffect(() => {
    if (loading || completed || !currentQuestion || feedback) return;

    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          void handleSubmitAnswer(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [loading, completed, currentQuestion, feedback, handleSubmitAnswer]);

  const handleNextOrFinish = useCallback(async () => {
    if (!attemptId) return;
    const isLast = currentIndex + 1 >= questions.length || survivalEnded;

    if (!isLast) {
      const nextIdx = currentIndex + 1;
      setCurrentIndex(nextIdx);
      setFeedback(null);
      setSelectedOption(null);
      lockedRef.current = false;
      setTimeLeft(questions[nextIdx]?.time_limit_seconds || 30);
      questionStartMsRef.current = Date.now();
      return;
    }

    try {
      setSubmitting(true);
      const totalDuration = Math.max(1, Math.round((Date.now() - sessionStartMsRef.current) / 1000));
      const summary = await completeQuizAttempt(attemptId, totalDuration);
      setCompleted(summary);
      await refreshProfile();
      notify('Quiz Complete!', `Score: ${summary.score.toLocaleString()} pts (${summary.accuracy}%)`, 'success');
    } catch (err) {
      notify('Finish Error', err instanceof Error ? err.message : 'Could not finalize results.', 'error');
    } finally {
      setSubmitting(false);
    }
  }, [attemptId, currentIndex, questions, survivalEnded, refreshProfile, notify]);

  // Keyboard shortcuts: 1-4 to answer, Enter/Space for Next
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (completed || loading || !currentQuestion) return;
      if (!feedback && ['1', '2', '3', '4'].includes(e.key)) {
        void handleSubmitAnswer(Number(e.key) as 1 | 2 | 3 | 4);
      } else if (feedback && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        void handleNextOrFinish();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [completed, loading, currentQuestion, feedback, handleSubmitAnswer, handleNextOrFinish]);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <SkeletonCard className="h-24" />
        <SkeletonCard className="h-72" />
      </div>
    );
  }

  if (error || !currentQuestion) {
    return (
      <EmptyState
        icon={<ShieldAlert className="h-6 w-6" />}
        title="Unable to Launch Quiz"
        description={error || 'No questions matched this quiz selection.'}
        action={
          <Link to="/discover" className="rounded-xl bg-cyan-400 px-4 py-2 text-xs font-bold text-slate-950">
            Back to Discover
          </Link>
        }
      />
    );
  }

  if (completed) {
    const correctCount = history.filter((h) => h.result.is_correct).length;
    const incorrectCount = history.length - correctCount;
    const xpEarned = Math.max(10, Math.round(completed.score / 10));
    const optLabels = ['A', 'B', 'C', 'D'];

    return (
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-4xl space-y-6">
        <div className="glass-card relative overflow-hidden rounded-3xl border border-cyan-400/30 p-8 text-center">
          <div className="pointer-events-none absolute -top-24 left-1/2 h-48 w-96 -translate-x-1/2 rounded-full bg-cyan-500/15 blur-3xl" />

          <motion.div
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 220, damping: 16 }}
            className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-400 via-orange-500 to-pink-500 shadow-[0_0_32px_rgba(249,115,22,0.45)]"
          >
            <Trophy className="h-10 w-10 text-slate-950" />
          </motion.div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-400/35 bg-purple-500/15 px-3 py-1 text-xs font-bold text-purple-200">
            <Zap className="h-3.5 w-3.5 text-amber-300" /> +{xpEarned.toLocaleString()} XP Earned
          </span>

          <h1 className="mt-3 font-display text-3xl font-extrabold text-white sm:text-4xl">Arena Run Complete</h1>
          <p className="mt-1 text-sm text-slate-300">
            Your score and streak have been added to the global leaderboard.
          </p>

          <div className="mt-7 grid grid-cols-2 gap-3.5 sm:grid-cols-5">
            <div className="rounded-2xl border border-cyan-400/25 bg-white/[0.04] p-4">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Final Score</div>
              <div className="mt-1 font-display text-2xl font-bold text-cyan-300">
                {completed.score.toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl border border-emerald-400/25 bg-white/[0.04] p-4">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Accuracy</div>
              <div className="mt-1 font-display text-2xl font-bold text-emerald-300">{completed.accuracy}%</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Correct / Wrong</div>
              <div className="mt-1 font-display text-2xl font-bold text-white">
                <span className="text-emerald-300">{correctCount}</span>
                <span className="mx-1 text-slate-500">/</span>
                <span className="text-rose-300">{incorrectCount}</span>
              </div>
            </div>
            <div className="rounded-2xl border border-amber-400/25 bg-white/[0.04] p-4">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Best Streak</div>
              <div className="mt-1 font-display text-2xl font-bold text-amber-300">{completed.max_streak}x</div>
            </div>
            <div className="col-span-2 rounded-2xl border border-purple-400/25 bg-white/[0.04] p-4 sm:col-span-1">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Time Taken</div>
              <div className="mt-1 font-display text-2xl font-bold text-purple-300">{completed.duration_seconds}s</div>
            </div>
          </div>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => void startSession()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 via-purple-500 to-orange-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-neon transition hover:brightness-110"
            >
              <RotateCcw className="h-4 w-4" /> Retry Quiz
            </button>
            <Link
              to="/discover"
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10"
            >
              <Compass className="h-4 w-4 text-cyan-300" /> Explore Quizzes
            </Link>
            <Link
              to="/leaderboard"
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10"
            >
              <Trophy className="h-4 w-4 text-amber-300" /> Leaderboard
            </Link>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10"
            >
              <LayoutDashboard className="h-4 w-4 text-purple-300" /> Dashboard
            </Link>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
              <Award className="h-5 w-5 text-cyan-300" /> Answer Review &amp; Explanations
            </h2>
            <span className="text-xs text-slate-400">
              {correctCount} of {history.length} answered correctly
            </span>
          </div>
          <div className="space-y-3">
            {history.map((item, idx) => {
              const opts = [
                item.question.option_a,
                item.question.option_b,
                item.question.option_c,
                item.question.option_d,
              ];
              const yourPick = item.selectedOption ? opts[item.selectedOption - 1] : 'Timed out';
              const rightAns = opts[item.result.correct_option - 1];

              return (
                <div
                  key={item.question.id}
                  className={`rounded-2xl border p-4 text-sm ${
                    item.result.is_correct
                      ? 'border-emerald-400/25 bg-emerald-500/[0.06]'
                      : 'border-rose-400/25 bg-rose-500/[0.06]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-semibold text-white">
                      {idx + 1}. {item.question.question_text}
                    </p>
                    {item.result.is_correct ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-bold text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" /> +{item.result.points_earned} pts
                      </span>
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-0.5 text-xs font-bold text-rose-300">
                        <XCircle className="h-3.5 w-3.5" /> 0 pts
                      </span>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs">
                    <span className={item.result.is_correct ? 'text-emerald-300' : 'text-rose-300'}>
                      Your answer: {item.selectedOption ? `${optLabels[item.selectedOption - 1]}) ` : ''}
                      {yourPick}
                    </span>
                    {!item.result.is_correct && (
                      <span className="text-emerald-300">
                        Correct: {optLabels[item.result.correct_option - 1]}) {rightAns}
                      </span>
                    )}
                  </div>

                  {item.result.explanation && (
                    <p className="mt-2 rounded-xl bg-black/25 px-3 py-2 text-xs leading-relaxed text-slate-200">
                      {item.result.explanation}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </motion.div>
    );
  }

  const limit = currentQuestion.time_limit_seconds || 30;
  const timePct = Math.max(0, Math.min(100, (timeLeft / limit) * 100));
  const progressPct = ((currentIndex + (feedback ? 1 : 0)) / questions.length) * 100;
  const options = [
    currentQuestion.option_a,
    currentQuestion.option_b,
    currentQuestion.option_c,
    currentQuestion.option_d,
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Arena HUD Header */}
      <div className="glass-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-lg bg-white/10 px-2.5 py-1 font-mono text-xs font-bold text-cyan-300">
              Q{currentIndex + 1} / {questions.length}
            </span>
            <DifficultyBadge difficulty={currentQuestion.difficulty} />
            <ModeBadge mode={mode} />
            <span className="hidden text-xs text-slate-400 sm:inline">
              {currentQuestion.subject_name} &bull; {currentQuestion.category_name}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <motion.div
              key={streak}
              initial={{ scale: 1.25 }}
              animate={{ scale: 1 }}
              className="flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-sm font-bold text-amber-300"
            >
              <Flame className="h-4 w-4" /> {streak}x
            </motion.div>
            <div className="rounded-lg border border-purple-400/30 bg-purple-500/15 px-3 py-1 font-mono text-sm font-bold text-purple-200">
              {score.toLocaleString()} pts
            </div>
            <div
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1 font-mono text-sm font-bold ${
                timeLeft <= 5
                  ? 'animate-pulse border border-rose-400/50 bg-rose-500/25 text-rose-200'
                  : 'border border-cyan-400/30 bg-cyan-500/15 text-cyan-200'
              }`}
            >
              <Clock className="h-4 w-4" /> {timeLeft}s
            </div>
          </div>
        </div>

        {/* Question Progress & Countdown Bars */}
        <div className="mt-3.5 space-y-1.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <motion.div
              className="h-full bg-gradient-to-r from-purple-500 via-cyan-400 to-orange-400"
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 0.35 }}
            />
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/5">
            <div
              className={`h-full transition-all duration-700 ${
                timeLeft <= 5 ? 'bg-rose-500' : timeLeft <= 10 ? 'bg-amber-400' : 'bg-cyan-400'
              }`}
              style={{ width: `${timePct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Interactive Question Stage */}
      <AnimatePresence mode="wait">
        <motion.div
          key={currentQuestion.id}
          initial={{ opacity: 0, y: 14, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ duration: 0.25 }}
          className="glass-card rounded-3xl p-6 sm:p-8"
        >
          <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
            <span>{currentQuestion.chapter_name}</span>
            <span className="text-cyan-300">Base {currentQuestion.points} pts</span>
          </div>
          <h2 className="font-display text-xl font-bold leading-snug text-white sm:text-2xl">
            {currentQuestion.question_text}
          </h2>

          {/* Four Tactile Kahoot-Style Answer Cards */}
          <div className="mt-7 grid gap-3.5 sm:grid-cols-2">
            {options.map((text, idx) => {
              const optNum = (idx + 1) as 1 | 2 | 3 | 4;
              const theme = OPTION_THEMES[idx];
              const isSelected = selectedOption === optNum;
              const isCorrectChoice = feedback?.correct_option === optNum;

              let stateClasses = `bg-gradient-to-br ${theme.base} text-white`;
              if (feedback) {
                if (isCorrectChoice) {
                  stateClasses =
                    'bg-emerald-500/30 border-emerald-400 text-white ring-2 ring-emerald-400 shadow-[0_0_28px_rgba(16,185,129,0.4)] scale-[1.01]';
                } else if (isSelected && !feedback.is_correct) {
                  stateClasses = 'bg-rose-500/30 border-rose-400 text-rose-100 ring-1 ring-rose-400/60';
                } else {
                  stateClasses = 'bg-white/5 border-white/10 text-slate-400 opacity-45';
                }
              } else if (isSelected && submitting) {
                stateClasses = `bg-gradient-to-br ${theme.base} ring-2 ring-white text-white`;
              }

              return (
                <motion.button
                  key={optNum}
                  type="button"
                  whileTap={!feedback && !submitting ? { scale: 0.98 } : undefined}
                  disabled={Boolean(feedback) || submitting}
                  onClick={() => void handleSubmitAnswer(optNum)}
                  className={`flex min-h-[80px] items-center gap-3.5 rounded-2xl border p-4 text-left transition-all ${stateClasses}`}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/30 font-mono text-base font-bold">
                    {theme.shape}
                  </span>
                  <span className="flex-1 text-sm font-semibold leading-snug sm:text-[15px]">{text}</span>
                  <span className="hidden rounded-md bg-black/25 px-2 py-0.5 font-mono text-[11px] font-bold text-white/80 sm:inline">
                    {theme.label}
                  </span>
                </motion.button>
              );
            })}
          </div>

          {/* Immediate Feedback Banner */}
          {feedback && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={`mt-6 rounded-2xl border p-4 sm:p-5 ${
                feedback.is_correct
                  ? 'border-emerald-400/40 bg-emerald-500/15'
                  : 'border-rose-400/40 bg-rose-500/15'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {feedback.is_correct ? (
                    <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-300" />
                  ) : (
                    <XCircle className="h-6 w-6 shrink-0 text-rose-300" />
                  )}
                  <div>
                    <div className="font-display text-base font-bold text-white">
                      {feedback.is_correct
                        ? `Correct! +${feedback.points_earned} pts`
                        : selectedOption === null
                        ? 'Time Expired — Correct option highlighted above'
                        : 'Not quite — Streak reset'}
                    </div>
                    {feedback.is_correct && (
                      <div className="text-xs text-emerald-200/90">
                        Speed Bonus +{feedback.speed_bonus} &bull; Streak Bonus +{feedback.streak_bonus}
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleNextOrFinish()}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-cyan-300 disabled:opacity-60"
                >
                  {currentIndex + 1 >= questions.length || survivalEnded ? 'Finish & View Results' : 'Next Question'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
              {feedback.explanation && (
                <p className="mt-3 flex items-start gap-2 rounded-xl bg-black/25 px-3 py-2 text-xs leading-relaxed text-slate-200">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-300" />
                  {feedback.explanation}
                </p>
              )}
            </motion.div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
