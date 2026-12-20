import React, { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Award, CheckCircle2, Flame, Layers, Target, XCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { fetchUserPerformance } from '../services/api';
import type { UserPerformancePayload } from '../types/quiz';
import { DifficultyBadge } from '../components/DifficultyBadge';
import { EmptyState, SkeletonCard } from '../components/SkeletonCard';

export const AnalyticsPage: React.FC = () => {
  const { authUser } = useAuth();
  const [data, setData] = useState<UserPerformancePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        const res = await fetchUserPerformance(authUser?.id);
        if (!active) return;
        setData(res);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load your performance insights.');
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
      <div className="space-y-4">
        <SkeletonCard className="h-40" />
        <SkeletonCard className="h-72" />
      </div>
    );
  }

  if (error || !data) {
    return <EmptyState icon={<Target className="h-6 w-6" />} title="Insights Unavailable" description={error || 'Play a quiz to see your mastery stats.'} />;
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold text-white">My Mastery &amp; Performance</h1>
        <p className="mt-1 text-sm text-slate-400">
          Your accuracy, streaks, subject mastery, and recent question breakdowns across all arena sessions.
        </p>
      </div>

      {/* Summary Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="glass-card rounded-2xl p-5">
          <div className="text-xs uppercase text-slate-400">Attempts (Done / Total)</div>
          <div className="mt-1 font-display text-2xl font-bold text-white">
            {data.overall.completed_attempts ?? data.overall.total_attempts}{' '}
            <span className="text-sm font-normal text-slate-400">/ {data.overall.total_attempts}</span>
          </div>
        </div>
        <div className="glass-card rounded-2xl p-5">
          <div className="text-xs uppercase text-slate-400">Questions Answered</div>
          <div className="mt-1 font-display text-2xl font-bold text-cyan-300">{data.overall.total_questions_answered}</div>
        </div>
        <div className="glass-card rounded-2xl p-5">
          <div className="text-xs uppercase text-slate-400">Correct / Incorrect</div>
          <div className="mt-1 font-display text-2xl font-bold text-emerald-300">
            {data.overall.correct_answers} <span className="text-slate-500">/</span>{' '}
            <span className="text-rose-300">{data.overall.incorrect_answers}</span>
          </div>
        </div>
        <div className="glass-card rounded-2xl p-5">
          <div className="text-xs uppercase text-slate-400">Overall Accuracy</div>
          <div className="mt-1 font-display text-2xl font-bold text-purple-300">{data.overall.overall_accuracy}%</div>
        </div>
        <div className="glass-card rounded-2xl p-5">
          <div className="text-xs uppercase text-slate-400">Average Score</div>
          <div className="mt-1 font-display text-2xl font-bold text-orange-300">
            {(data.overall.average_score ?? 0).toLocaleString()}
          </div>
        </div>
      </div>

      {/* Difficulty-wise Breakdown */}
      {data.difficulties && data.difficulties.length > 0 && (
        <div className="glass-card rounded-2xl p-6">
          <h2 className="mb-4 flex items-center gap-2 font-display text-lg font-bold text-white">
            <Flame className="h-4 w-4 text-orange-400" /> Accuracy by Difficulty
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {data.difficulties.map((d) => (
              <div key={d.difficulty} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <DifficultyBadge difficulty={d.difficulty} />
                <div className="mt-3 font-display text-2xl font-bold text-white">{d.accuracy}%</div>
                <div className="mt-1 text-xs text-slate-400">
                  {d.correct}/{d.questions_answered} correct &bull; {(d.avg_time_ms / 1000).toFixed(1)}s avg
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Subject Ranking Chart + Table */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="glass-card rounded-2xl p-6 lg:col-span-6">
          <h2 className="mb-4 flex items-center gap-2 font-display text-lg font-bold text-white">
            <Award className="h-4 w-4 text-cyan-300" /> Subject Accuracy Overview
          </h2>
          {data.subjects.length === 0 ? (
            <p className="text-sm text-slate-400">Complete a subject challenge to unlock your chart.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.subjects}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                  <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: 'rgba(255,255,255,0.1)' }} />
                  <Bar dataKey="accuracy" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="glass-card overflow-x-auto rounded-2xl p-6 lg:col-span-6">
          <h2 className="mb-4 flex items-center gap-2 font-display text-lg font-bold text-white">
            <Layers className="h-4 w-4 text-purple-300" /> Subject Rankings
          </h2>
          {data.subjects.length === 0 ? (
            <p className="text-sm text-slate-400">No subject breakdown available yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-slate-400">
                <tr>
                  <th className="py-2">Rank</th>
                  <th className="py-2">Subject</th>
                  <th className="py-2 text-right">Attempts</th>
                  <th className="py-2 text-right">Answered</th>
                  <th className="py-2 text-right">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {data.subjects.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 font-mono font-bold text-amber-300">#{s.performance_rank}</td>
                    <td className="py-2.5 font-semibold text-white">{s.name}</td>
                    <td className="py-2.5 text-right text-slate-300">{s.attempts}</td>
                    <td className="py-2.5 text-right text-slate-300">{s.questions_answered}</td>
                    <td className="py-2.5 text-right font-bold text-cyan-300">{s.accuracy}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Chapter & Category Tables */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="glass-card overflow-x-auto rounded-2xl p-6">
          <h2 className="mb-3 font-display text-lg font-bold text-white">Chapter Breakdown</h2>
          {data.chapters.length === 0 ? (
            <p className="text-sm text-slate-400">No chapter progress recorded yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-slate-400">
                <tr>
                  <th className="py-2">Chapter</th>
                  <th className="py-2">Subject</th>
                  <th className="py-2 text-right">Correct / Wrong</th>
                  <th className="py-2 text-right">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {data.chapters.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 font-semibold text-white">{c.name}</td>
                    <td className="py-2 text-slate-400">{c.subject_name}</td>
                    <td className="py-2 text-right">
                      <span className="text-emerald-300">{c.correct}</span> /{' '}
                      <span className="text-rose-300">{c.incorrect}</span>
                    </td>
                    <td className="py-2 text-right font-bold text-cyan-300">{c.accuracy}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="glass-card overflow-x-auto rounded-2xl p-6">
          <h2 className="mb-3 font-display text-lg font-bold text-white">Category Mastery</h2>
          {data.categories.length === 0 ? (
            <p className="text-sm text-slate-400">No category progress recorded yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-slate-400">
                <tr>
                  <th className="py-2">Category</th>
                  <th className="py-2 text-right">Attempts</th>
                  <th className="py-2 text-right">Correct</th>
                  <th className="py-2 text-right">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {data.categories.map((cat) => (
                  <tr key={cat.id}>
                    <td className="py-2 font-semibold text-white">{cat.name}</td>
                    <td className="py-2 text-right text-slate-300">{cat.attempts}</td>
                    <td className="py-2 text-right text-emerald-300">{cat.correct}</td>
                    <td className="py-2 text-right font-bold text-cyan-300">{cat.accuracy}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Recent Question History */}
      <div className="glass-card overflow-x-auto rounded-2xl p-6">
        <h2 className="mb-4 font-display text-lg font-bold text-white">Recent Question History</h2>
        {data.recent_questions.length === 0 ? (
          <p className="text-sm text-slate-400">No questions answered yet.</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-slate-400">
              <tr>
                <th className="py-2 pr-3">Question</th>
                <th className="py-2 pr-3">Difficulty</th>
                <th className="py-2 pr-3">Subject / Chapter / Category</th>
                <th className="py-2 pr-3">Selected</th>
                <th className="py-2 pr-3">Result</th>
                <th className="py-2 text-right">Answered At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {data.recent_questions.map((rq) => (
                <tr key={rq.attempt_answer_id}>
                  <td className="max-w-xs py-2.5 pr-3 font-medium text-white">{rq.question_text}</td>
                  <td className="py-2.5 pr-3">
                    <DifficultyBadge difficulty={rq.difficulty} />
                  </td>
                  <td className="py-2.5 pr-3 text-slate-300">
                    <div>{rq.subject}</div>
                    <div className="text-[11px] text-slate-500">
                      {rq.chapter} &bull; {rq.category}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-slate-300">
                    {rq.selected_option ? `Opt ${rq.selected_option}` : 'Timeout'}
                  </td>
                  <td className="py-2.5 pr-3">
                    {rq.is_correct ? (
                      <span className="inline-flex items-center gap-1 text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" /> +{rq.points_earned}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-rose-300">
                        <XCircle className="h-3.5 w-3.5" /> Wrong
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 text-right text-slate-400">
                    {new Date(rq.answered_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
