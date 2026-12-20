import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Clock, Crown, Flame, Medal, Radio, Trophy } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { fetchLeaderboard } from '../services/api';
import { initSupabaseClient } from '../services/supabaseClient';
import type { LeaderboardEntry } from '../types/quiz';
import { ModeBadge } from '../components/DifficultyBadge';
import { EmptyState, SkeletonCard } from '../components/SkeletonCard';

const MODE_OPTIONS = [
  { value: 'all', label: 'All Modes' },
  { value: 'impossible', label: 'IMPOSSIBLE' },
  { value: 'timed', label: 'Timed Challenge' },
  { value: 'survival', label: 'Survival' },
  { value: 'subject_challenge', label: 'Subject' },
  { value: 'chapter_challenge', label: 'Chapter' },
  { value: 'practice', label: 'Practice' },
];

export const LeaderboardPage: React.FC = () => {
  const { authUser, profile } = useAuth();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [mode, setMode] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [livePulse, setLivePulse] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const data = await fetchLeaderboard(mode, 50);
      setEntries(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load rankings right now.');
    } finally {
      setLoading(false);
    }
  }, [mode]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  // Live Leaderboard updates via Supabase Realtime
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    (async () => {
      const sb = await initSupabaseClient();
      if (!sb) return;
      const channel = sb
        .channel('leaderboard_live_feed')
        .on(
          'postgres_changes',
          { event: '*', schema: 'quiz', table: 'leaderboard_entries' },
          () => {
            setLivePulse(true);
            void load();
            setTimeout(() => setLivePulse(false), 1800);
          }
        )
        .subscribe();
      cleanup = () => {
        void sb.removeChannel(channel);
      };
    })();
    return () => cleanup?.();
  }, [load]);

  const myIndex = entries.findIndex((e) => (authUser?.id && e.user_id === authUser.id) || (profile?.display_name && e.display_name === profile.display_name));
  const myEntry = myIndex >= 0 ? entries[myIndex] : null;

  const first = entries[0];
  const second = entries[1];
  const third = entries[2];
  const podiumOrder = [
    second ? { entry: second, rank: 2, orderClass: 'md:order-1 md:mt-6', ring: 'border-slate-300/40 bg-gradient-to-b from-slate-400/15 to-white/[0.02]', badgeColor: 'text-slate-200' } : null,
    first ? { entry: first, rank: 1, orderClass: 'md:order-2', ring: 'border-amber-400/60 bg-gradient-to-b from-amber-500/20 via-purple-500/10 to-white/[0.02] shadow-[0_0_32px_rgba(245,158,11,0.2)]', badgeColor: 'text-amber-300' } : null,
    third ? { entry: third, rank: 3, orderClass: 'md:order-3 md:mt-10', ring: 'border-orange-400/40 bg-gradient-to-b from-orange-500/15 to-white/[0.02]', badgeColor: 'text-orange-300' } : null,
  ].filter(Boolean) as Array<{
    entry: LeaderboardEntry;
    rank: number;
    orderClass: string;
    ring: string;
    badgeColor: string;
  }>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-3xl font-bold text-white">Arena Leaderboard</h1>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                livePulse
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                  : 'border-cyan-400/30 bg-cyan-500/10 text-cyan-200'
              }`}
            >
              <Radio className="h-3 w-3" /> Live
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Ranked by high score, accuracy percentage, and fastest completion time.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {MODE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setMode(opt.value)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                mode === opt.value
                  ? 'bg-gradient-to-r from-cyan-400 to-purple-500 text-slate-950'
                  : 'border border-white/10 bg-white/5 text-slate-300 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Current Player Standing Banner */}
      {myEntry && (
        <div className="glass-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-cyan-400/35 bg-cyan-500/10 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-cyan-400 px-3 py-1 font-mono text-sm font-extrabold text-slate-950">
              #{myIndex + 1}
            </span>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-cyan-300">Your Best Standing</div>
              <div className="font-display text-base font-bold text-white">{myEntry.display_name}</div>
            </div>
          </div>
          <div className="flex items-center gap-5 text-xs">
            <span className="font-mono text-base font-bold text-cyan-300">{myEntry.score.toLocaleString()} pts</span>
            <span className="text-emerald-300 font-semibold">{myEntry.accuracy}% acc</span>
            <span className="text-amber-300 font-semibold">{myEntry.max_streak}x streak</span>
          </div>
        </div>
      )}

      {loading ? (
        <SkeletonCard className="h-80" />
      ) : error ? (
        <EmptyState icon={<Trophy className="h-6 w-6" />} title="Leaderboard Unavailable" description={error} />
      ) : entries.length === 0 ? (
        <EmptyState
          icon={<Trophy className="h-6 w-6" />}
          title="No Rankings Recorded Yet"
          description="Be the first challenger to complete a quiz in this mode and claim #1!"
        />
      ) : (
        <>
          {/* Top-3 Esports Podium */}
          <div className="grid items-end gap-4 md:grid-cols-3">
            {podiumOrder.map(({ entry, rank, orderClass, ring, badgeColor }) => {
              const isMe =
                (authUser?.id && entry.user_id === authUser.id) ||
                (profile?.display_name && entry.display_name === profile.display_name);
              return (
                <motion.div
                  key={entry.id}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: rank * 0.06 }}
                  className={`glass-card rounded-2xl border p-5 ${ring} ${orderClass} ${
                    isMe ? 'ring-2 ring-cyan-400/70' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`inline-flex items-center gap-1.5 font-mono text-sm font-bold ${badgeColor}`}>
                      {rank === 1 ? <Crown className="h-4 w-4 text-amber-300" /> : <Medal className="h-4 w-4" />}
                      #{rank} PODIUM
                    </span>
                    <ModeBadge mode={entry.mode} />
                  </div>
                  <div className="mt-3 flex items-center gap-2 font-display text-xl font-bold text-white">
                    <span className="truncate">{entry.display_name}</span>
                    {isMe && (
                      <span className="rounded-full bg-cyan-400/20 px-2 py-0.5 text-[10px] font-bold text-cyan-300">
                        YOU
                      </span>
                    )}
                  </div>
                  {entry.quiz_title && <div className="mt-0.5 truncate text-xs text-slate-400">{entry.quiz_title}</div>}
                  <div className="mt-4 flex items-center justify-between text-xs text-slate-300">
                    <span className="font-mono text-lg font-extrabold text-cyan-300">
                      {entry.score.toLocaleString()} pts
                    </span>
                    <span>
                      {entry.accuracy}% acc &bull; {entry.completion_time_seconds}s
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Full Standings Table */}
          <div className="glass-card overflow-x-auto rounded-2xl">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 text-xs uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Player</th>
                  <th className="px-4 py-3">Mode</th>
                  <th className="px-4 py-3 text-right">Score</th>
                  <th className="px-4 py-3 text-right">Accuracy</th>
                  <th className="px-4 py-3 text-right">Streak</th>
                  <th className="px-4 py-3 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {entries.map((row, idx) => {
                  const isMe =
                    (authUser?.id && row.user_id === authUser.id) ||
                    (profile?.display_name && row.display_name === profile.display_name);
                  return (
                    <tr
                      key={row.id}
                      className={isMe ? 'bg-cyan-500/10 hover:bg-cyan-500/15' : 'hover:bg-white/[0.03]'}
                    >
                      <td className="px-4 py-3 font-mono font-bold text-slate-300">#{idx + 1}</td>
                      <td className="px-4 py-3 font-semibold text-white">
                        <div className="flex items-center gap-2">
                          <span>{row.display_name}</span>
                          {isMe && (
                            <span className="rounded bg-cyan-400/20 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
                              YOU
                            </span>
                          )}
                        </div>
                        {row.quiz_title && <div className="text-[11px] text-slate-400">{row.quiz_title}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <ModeBadge mode={row.mode} />
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-cyan-300">
                        {row.score.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right text-emerald-300">{row.accuracy}%</td>
                      <td className="px-4 py-3 text-right text-amber-300">
                        <span className="inline-flex items-center gap-1">
                          <Flame className="h-3.5 w-3.5" /> {row.max_streak}x
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-slate-300">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" /> {row.completion_time_seconds}s
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
