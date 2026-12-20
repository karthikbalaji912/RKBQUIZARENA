import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  Award,
  BookOpen,
  Compass,
  Crown,
  Flame,
  Gamepad2,
  Play,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { fetchQuizzes, fetchUserPerformance } from '../services/api';
import type { Quiz, UserPerformancePayload } from '../types/quiz';
import { DifficultyBadge, ModeBadge } from '../components/DifficultyBadge';
import { EmptyState, SkeletonCard } from '../components/SkeletonCard';

export const DashboardPage: React.FC = () => {
  const { profile, authUser } = useAuth();
  const [perf, setPerf] = useState<UserPerformancePayload | null>(null);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        const [perfData, quizList] = await Promise.all([
          fetchUserPerformance(authUser?.id),
          fetchQuizzes(),
        ]);
        if (!active) return;
        setPerf(perfData);
        setQuizzes(quizList);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load your dashboard right now.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [authUser?.id]);

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonCard className="h-28" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
        <SkeletonCard className="h-72" />
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        icon={<Zap className="h-6 w-6" />}
        title="Dashboard Temporarily Unavailable"
        description={error}
        action={
          <Link to="/discover" className="rounded-xl bg-cyan-400 px-4 py-2 text-xs font-bold text-slate-950">
            Explore Quizzes
          </Link>
        }
      />
    );
  }

  const overall = perf?.overall;
  const xp = profile?.xp ?? 0;
  const level = Math.floor(xp / 500) + 1;
  const levelProgressPct = Math.round(((xp % 500) / 500) * 100);
  const bestStreak = profile?.best_streak ?? 0;

  const achievements = [
    {
      title: 'First Arena Run',
      desc: 'Complete your first quiz',
      unlocked: (overall?.completed_attempts ?? overall?.total_attempts ?? 0) >= 1,
      icon: Gamepad2,
    },
    {
      title: 'Sharp Shooter',
      desc: 'Reach 80%+ overall accuracy',
      unlocked: (overall?.overall_accuracy ?? 0) >= 80 && (overall?.total_questions_answered ?? 0) >= 5,
      icon: Target,
    },
    {
      title: 'Streak Master',
      desc: 'Hit a 5x answer combo',
      unlocked: bestStreak >= 5,
      icon: Flame,
    },
    {
      title: 'Arena Veteran',
      desc: 'Earn 1,000+ total XP',
      unlocked: xp >= 1000,
      icon: Crown,
    },
  ];

  const recommended = quizzes.filter((q) => q.is_featured).slice(0, 4);
  const latestSubject = perf?.subjects?.[0];
  const chartData = [...(perf?.performance_history || [])].reverse().map((h, i) => ({
    idx: `#${i + 1}`,
    accuracy: Number(h.accuracy),
    score: h.score,
  }));

  return (
    <div className="space-y-8">
      {/* Greeting + Level Progression Header directly below navbar */}
      <div className="glass-card relative overflow-hidden rounded-3xl p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-cyan-500/15 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-purple-400/30 bg-purple-500/15 px-3 py-0.5 text-xs font-bold text-purple-200">
              <Sparkles className="h-3.5 w-3.5 text-cyan-300" /> Level {level} Challenger
            </div>
            <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">
              Welcome back, <span className="neon-text-gradient">{profile?.display_name || 'Challenger'}</span>
            </h1>
            <p className="text-sm text-slate-300">
              {xp.toLocaleString()} XP total &bull; {500 - (xp % 500)} XP to Level {level + 1}
            </p>
            <div className="mt-2 h-2.5 w-full max-w-md overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-purple-500 to-orange-400 transition-all duration-500"
                style={{ width: `${Math.max(4, levelProgressPct)}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              to="/discover"
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white hover:border-cyan-400/40"
            >
              <Compass className="h-4 w-4 text-cyan-300" />
              Discover Quizzes
            </Link>
            <Link
              to="/play?mode=impossible&difficulty=impossible&count=15"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 via-fuchsia-500 to-purple-600 px-5 py-2.5 text-sm font-bold text-white shadow-purple hover:brightness-110"
            >
              <Zap className="h-4 w-4" />
              IMPOSSIBLE Mode
            </Link>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: 'Quizzes Played',
            value: overall?.total_attempts ?? 0,
            sub: `${overall?.total_questions_answered ?? 0} questions answered`,
            icon: Award,
            tone: 'text-cyan-300',
          },
          {
            label: 'Accuracy',
            value: `${overall?.overall_accuracy ?? 0}%`,
            sub: `${overall?.correct_answers ?? 0} right / ${overall?.incorrect_answers ?? 0} missed`,
            icon: Target,
            tone: 'text-emerald-300',
          },
          {
            label: 'Best Streak',
            value: `${bestStreak}x`,
            sub: `Current streak: ${profile?.current_streak ?? 0}x`,
            icon: Flame,
            tone: 'text-amber-300',
          },
          {
            label: 'Total Points',
            value: (overall?.total_score ?? 0).toLocaleString(),
            sub: `Avg ${overall?.average_score ?? 0} pts / game`,
            icon: Crown,
            tone: 'text-purple-300',
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="glass-card glass-card-hover rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  {kpi.label}
                </span>
                <Icon className={`h-4 w-4 ${kpi.tone}`} />
              </div>
              <div className="mt-2 font-display text-2xl font-bold text-white">{kpi.value}</div>
              <div className="mt-1 text-xs text-slate-400">{kpi.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Achievements + Continue Learning */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="glass-card rounded-2xl p-6 lg:col-span-7">
          <h2 className="mb-4 font-display text-lg font-bold text-white">Achievements</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {achievements.map((ach) => {
              const Icon = ach.icon;
              return (
                <div
                  key={ach.title}
                  className={`flex items-center gap-3 rounded-xl border p-3.5 transition ${
                    ach.unlocked
                      ? 'border-cyan-400/40 bg-cyan-500/10 text-white'
                      : 'border-white/10 bg-white/[0.02] text-slate-500 opacity-70'
                  }`}
                >
                  <div
                    className={`rounded-xl p-2.5 ${
                      ach.unlocked ? 'bg-cyan-400/20 text-cyan-300' : 'bg-white/5 text-slate-500'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold">{ach.title}</div>
                    <div className="text-xs opacity-80">{ach.desc}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="glass-card flex flex-col justify-between rounded-2xl border border-purple-500/30 bg-gradient-to-br from-purple-600/15 to-cyan-500/10 p-6 lg:col-span-5">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-300">
              <BookOpen className="h-4 w-4" /> Continue Learning
            </div>
            <h2 className="mt-2 font-display text-xl font-bold text-white">
              {latestSubject ? `Level up in ${latestSubject.name}` : 'Start Your First Arena Challenge'}
            </h2>
            <p className="mt-1.5 text-sm text-slate-300">
              {latestSubject
                ? `Your current accuracy in ${latestSubject.name} is ${latestSubject.accuracy}%. Push for the top rank!`
                : 'Jump into a quick 5-question Practice or Timed quiz to calibrate your skill rank.'}
            </p>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              to={latestSubject ? `/play?mode=subject_challenge&subjectId=${latestSubject.id}&count=8` : '/play?mode=practice&count=5'}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-purple-500 px-4 py-2.5 text-xs font-bold text-slate-950"
            >
              <Play className="h-3.5 w-3.5" /> {latestSubject ? 'Continue Track' : 'Quick Start Quiz'}
            </Link>
            <Link
              to="/subjects"
              className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white hover:border-cyan-400/40"
            >
              Browse Subjects
            </Link>
          </div>
        </div>
      </div>

      {/* Recent Performance & Recommended Quizzes */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="glass-card rounded-2xl p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-cyan-300" />
              <h2 className="font-display text-lg font-bold text-white">Recent Accuracy Trend</h2>
            </div>
            <Link to="/analytics" className="text-xs font-semibold text-cyan-300 hover:underline">
              Full Mastery &rarr;
            </Link>
          </div>

          {chartData.length === 0 ? (
            <div className="flex h-56 flex-col items-center justify-center text-center text-sm text-slate-400">
              Complete your first quiz to plot your live accuracy and score progression.
            </div>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="accGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#00F5FF" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#00F5FF" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="idx" stroke="#64748b" fontSize={12} />
                  <YAxis domain={[0, 100]} stroke="#64748b" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: 'rgba(255,255,255,0.1)',
                      borderRadius: 12,
                    }}
                  />
                  <Area type="monotone" dataKey="accuracy" stroke="#00F5FF" strokeWidth={2.5} fill="url(#accGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="glass-card rounded-2xl p-6 lg:col-span-5">
          <h2 className="mb-4 font-display text-lg font-bold text-white">Recommended Quizzes</h2>
          <div className="space-y-3">
            {recommended.length === 0 ? (
              <p className="text-sm text-slate-400">Explore Discover to launch a custom quiz.</p>
            ) : (
              recommended.map((qz) => (
                <div
                  key={qz.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-white">{qz.title}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <DifficultyBadge difficulty={qz.difficulty} />
                      <ModeBadge mode={qz.mode} />
                    </div>
                  </div>
                  <Link
                    to={`/play/${qz.id}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-cyan-300"
                  >
                    <Play className="h-3.5 w-3.5" /> Play
                  </Link>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Activity */}
      {perf && perf.performance_history.length > 0 && (
        <div className="glass-card overflow-x-auto rounded-2xl p-6">
          <h2 className="mb-3 font-display text-lg font-bold text-white">Recent Activity</h2>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-slate-400">
              <tr>
                <th className="py-2">Quiz</th>
                <th className="py-2">Mode</th>
                <th className="py-2 text-right">Score</th>
                <th className="py-2 text-right">Accuracy</th>
                <th className="py-2 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {perf.performance_history.slice(0, 6).map((item) => (
                <tr key={item.attempt_id}>
                  <td className="py-2.5 font-semibold text-white">{item.quiz_title}</td>
                  <td className="py-2.5"><ModeBadge mode={item.mode} /></td>
                  <td className="py-2.5 text-right font-mono text-cyan-300">{item.score.toLocaleString()}</td>
                  <td className="py-2.5 text-right text-emerald-300">{item.accuracy}%</td>
                  <td className="py-2.5 text-right text-slate-400">{item.duration_seconds}s</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
