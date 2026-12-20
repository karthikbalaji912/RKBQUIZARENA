import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  Clock,
  Compass,
  Crown,
  Flame,
  Gamepad2,
  Layers,
  Play,
  Radio,
  ShieldCheck,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { fetchCategories, fetchLeaderboard, fetchQuizzes } from '../services/api';
import type { Category, LeaderboardEntry, Quiz } from '../types/quiz';
import { DifficultyBadge, ModeBadge } from '../components/DifficultyBadge';
import { RkbMonogram, SiteFooter } from '../components/RkbBranding';

const MODES = [
  { name: 'Practice Mode', desc: 'Learn at your own pace with instant explanations after every answer.', color: 'from-cyan-500/20 to-blue-500/10 border-cyan-400/30' },
  { name: 'Timed Challenge', desc: 'Race the countdown clock for huge speed multipliers and top ranks.', color: 'from-purple-500/20 to-indigo-500/10 border-purple-400/30' },
  { name: 'Survival Mode', desc: 'One mistake ends the run. High-risk endurance for streak legends.', color: 'from-amber-500/20 to-orange-500/10 border-amber-400/30' },
  { name: 'IMPOSSIBLE Mode', desc: 'Ultra-hard engineering & logic gauntlets crafted for elite challengers.', color: 'from-rose-600/25 to-fuchsia-600/15 border-rose-400/50' },
  { name: 'Subject Challenge', desc: 'Master a specific discipline across algorithms, AI, math, and systems.', color: 'from-emerald-500/20 to-teal-500/10 border-emerald-400/30' },
  { name: 'Live Multiplayer', desc: 'Host a room PIN and battle friends in synchronized real-time rounds.', color: 'from-pink-500/20 to-purple-500/10 border-pink-400/30' },
];

export const LandingPage: React.FC = () => {
  const { authUser } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const scrolledRef = useRef(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [popularQuizzes, setPopularQuizzes] = useState<Quiz[]>([]);
  const [topPlayers, setTopPlayers] = useState<LeaderboardEntry[]>([]);

  useEffect(() => {
    let rafId: number | null = null;
    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const next = window.scrollY > 24;
        if (next !== scrolledRef.current) {
          scrolledRef.current = next;
          setScrolled(next);
        }
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    let active = true;
    Promise.allSettled([fetchCategories(), fetchQuizzes(), fetchLeaderboard('all', 3)]).then((results) => {
      if (!active) return;
      if (results[0].status === 'fulfilled') setCategories(results[0].value.slice(0, 8));
      if (results[1].status === 'fulfilled') setPopularQuizzes(results[1].value.slice(0, 3));
      if (results[2].status === 'fulfilled') setTopPlayers(results[2].value.slice(0, 3));
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="arena-grid-bg min-h-screen flex flex-col">
      {/* Shrinking Sticky Public Navbar */}
      <header
        className={`sticky top-0 z-40 transition-all duration-300 ${
          scrolled
            ? 'border-b border-cyan-400/20 bg-[#070A16]/90 py-1.5 shadow-[0_10px_32px_rgba(0,0,0,0.55)] backdrop-blur-2xl'
            : 'border-b border-white/10 bg-[#090B18]/85 py-2.5 backdrop-blur-xl'
        }`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
          <Link to="/" className="group flex min-w-0 items-center gap-2 sm:gap-3">
            <img
              src="/RKB_QUIZ_ARENA.png"
              alt="QUIZARENA Logo"
              className={`w-auto shrink-0 rounded-lg object-contain drop-shadow-[0_0_14px_rgba(0,245,255,0.42)] transition-all duration-300 group-hover:scale-105 ${
                scrolled ? 'h-8 sm:h-10 lg:h-[42px]' : 'h-9 sm:h-[52px] lg:h-[58px]'
              }`}
            />
            <span
              className={`truncate font-display font-bold tracking-tight text-white transition-all duration-300 ${
                scrolled ? 'text-sm sm:text-lg' : 'text-sm sm:text-xl'
              }`}
            >
              QUIZ<span className="text-cyan-400">ARENA</span>
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {authUser ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-purple-500 px-3 py-1.5 text-xs font-bold text-slate-950 shadow-neon hover:brightness-110 sm:px-4 sm:py-2"
              >
                Open Dashboard <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="whitespace-nowrap rounded-xl border border-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-cyan-400/40 hover:text-white sm:px-3.5 sm:py-2 sm:text-xs"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="whitespace-nowrap rounded-xl bg-gradient-to-r from-cyan-400 via-purple-500 to-orange-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 shadow-neon hover:brightness-110 sm:px-4 sm:py-2 sm:text-xs"
                >
                  Create Account
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-16 px-4 py-8 sm:px-6 lg:py-12">
        {/* Hero */}
        <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#14183B] via-[#0B0F26] to-[#1A1034] px-6 py-12 sm:px-12 lg:py-16">
          <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-cyan-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-orange-500/15 blur-3xl" />

          <div className="relative z-10 grid items-center gap-10 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="space-y-6 lg:col-span-7"
            >
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3.5 py-1 text-xs font-semibold text-cyan-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  Competitive Quiz Gaming Platform
                </div>
                <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-300">
                  <RkbMonogram size="sm" />
                  <span>Engineered by Karthik Balaji R</span>
                </div>
              </div>

              <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl">
                Think Fast. Build Streaks.{' '}
                <span className="neon-text-gradient">Own the Arena.</span>
              </h1>

              <p className="max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
                Play exhilarating timed quizzes, challenge friends in live multiplayer rooms, unlock
                XP achievements, and test your limits in{' '}
                <span className="font-semibold text-rose-300">IMPOSSIBLE MODE</span> across algorithms,
                AI, systems, and mathematics.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  to={authUser ? '/play?mode=timed' : '/login'}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 via-purple-500 to-orange-500 px-6 py-3.5 text-sm font-bold text-slate-950 shadow-neon transition hover:scale-[1.02] hover:brightness-110"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Play Now
                </Link>
                <Link
                  to={authUser ? '/discover' : '/register'}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3.5 text-sm font-semibold text-white transition hover:border-cyan-400/40 hover:bg-white/10"
                >
                  <Compass className="h-4 w-4 text-cyan-300" />
                  Explore Quizzes
                </Link>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="glass-card space-y-4 rounded-2xl p-5 lg:col-span-5"
            >
              <div className="flex items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-[#070914] p-2">
                <img
                  src="/RKB_QUIZ_ARENA.png"
                  alt="RKB QUIZ ARENA — Think, Solve, Compete, Dominate"
                  className="max-h-52 w-auto object-contain drop-shadow-[0_0_20px_rgba(0,245,255,0.28)] transition-transform duration-300 hover:scale-105"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'Game Modes', value: '6 Arena Modes', icon: Gamepad2, tone: 'text-cyan-300' },
                  { label: 'Difficulty Tiers', value: 'Easy → IMPOSSIBLE', icon: Flame, tone: 'text-orange-300' },
                  { label: 'Live Matches', value: 'Room PIN Play', icon: Radio, tone: 'text-purple-300' },
                  { label: 'Verified Scoring', value: 'Speed + Streak XP', icon: ShieldCheck, tone: 'text-emerald-300' },
                ].map((stat) => {
                  const Icon = stat.icon;
                  return (
                    <div key={stat.label} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                      <Icon className={`h-4 w-4 ${stat.tone}`} />
                      <div className="mt-1.5 font-display text-sm font-bold text-white">{stat.value}</div>
                      <div className="text-[11px] text-slate-400">{stat.label}</div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </div>
        </section>

        {/* How It Works */}
        <section className="space-y-6">
          <div className="text-center">
            <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">How QUIZARENA Works</h2>
            <p className="mt-1 text-sm text-slate-400">From lobby to podium in three fast steps.</p>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {[
              {
                step: '01',
                title: 'Pick Your Arena',
                desc: 'Browse curated quizzes by subject, chapter, category, or jump straight into Live Multiplayer with a Room PIN.',
                icon: Compass,
                tone: 'text-cyan-300 border-cyan-400/30',
              },
              {
                step: '02',
                title: 'Answer Under Pressure',
                desc: 'Lock in your answer before the timer runs out. Rapid answers and consecutive streaks multiply your points.',
                icon: Zap,
                tone: 'text-amber-300 border-amber-400/30',
              },
              {
                step: '03',
                title: 'Track Mastery & Rank Up',
                desc: 'Review detailed explanations, inspect subject-by-subject accuracy, earn achievements, and climb the global podium.',
                icon: Crown,
                tone: 'text-purple-300 border-purple-400/30',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="glass-card glass-card-hover rounded-2xl p-6">
                  <div className="flex items-center justify-between">
                    <span className={`inline-flex rounded-xl border bg-white/5 p-2.5 ${item.tone}`}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="font-mono text-xs font-bold text-slate-500">STEP {item.step}</span>
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-white">{item.title}</h3>
                  <p className="mt-2 text-sm text-slate-400">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Featured Categories */}
        {categories.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-white">Featured Categories</h2>
              <Link to={authUser ? '/discover' : '/login'} className="text-xs font-semibold text-cyan-300 hover:underline">
                Explore All &rarr;
              </Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {categories.map((cat) => (
                <Link
                  key={cat.id}
                  to={authUser ? '/discover' : '/login'}
                  className="glass-card glass-card-hover flex items-center gap-3 rounded-2xl p-4"
                >
                  <div className="rounded-xl bg-purple-500/15 p-2.5 text-purple-300">
                    <Layers className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-display text-sm font-bold text-white">{cat.name}</div>
                    <div className="truncate text-[11px] text-slate-400">{cat.description || 'Challenge track'}</div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Popular Quizzes */}
        {popularQuizzes.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-white">Popular Quizzes</h2>
              <Link to={authUser ? '/discover' : '/login'} className="text-xs font-semibold text-cyan-300 hover:underline">
                Browse Catalog &rarr;
              </Link>
            </div>
            <div className="grid gap-5 md:grid-cols-3">
              {popularQuizzes.map((qz) => (
                <div key={qz.id} className="glass-card glass-card-hover flex flex-col justify-between rounded-2xl p-6">
                  <div>
                    <div className="flex flex-wrap gap-2">
                      <DifficultyBadge difficulty={qz.difficulty} />
                      <ModeBadge mode={qz.mode} />
                    </div>
                    <h3 className="mt-3 font-display text-lg font-bold text-white">{qz.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{qz.description}</p>
                  </div>
                  <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4">
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                      <Clock className="h-3.5 w-3.5" /> {qz.question_count} Questions
                    </span>
                    <Link
                      to={authUser ? `/play/${qz.id}` : '/login'}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-300"
                    >
                      <Play className="h-3.5 w-3.5" /> Play
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 6 Modes */}
        <section className="space-y-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">Six Competitive Arena Modes</h2>
            <p className="mt-1 text-sm text-slate-400">Pick your pace—from relaxed learning to high-stakes survival.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {MODES.map((m) => (
              <div
                key={m.name}
                className={`glass-card glass-card-hover rounded-2xl border bg-gradient-to-br p-5 ${m.color}`}
              >
                <h3 className="font-display text-lg font-bold text-white">{m.name}</h3>
                <p className="mt-2 text-sm text-slate-300">{m.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Leaderboard Preview */}
        <section className="glass-card rounded-3xl p-6 sm:p-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Trophy className="h-5 w-5 text-amber-400" />
              <h2 className="font-display text-2xl font-bold text-white">Arena Top Challengers</h2>
            </div>
            <Link
              to={authUser ? '/leaderboard' : '/login'}
              className="text-xs font-semibold text-cyan-300 hover:underline"
            >
              View Full Leaderboard &rarr;
            </Link>
          </div>
          {topPlayers.length === 0 ? (
            <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-sm text-slate-300">
              <span>Be the first challenger to post a verified score and claim #1 on the global podium!</span>
              <Link to={authUser ? '/discover' : '/register'} className="rounded-xl bg-cyan-400 px-4 py-2 text-xs font-bold text-slate-950">
                Start Now
              </Link>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              {topPlayers.map((p, idx) => (
                <div key={p.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 font-mono text-sm font-bold text-amber-300">
                      <Award className="h-4 w-4" /> #{idx + 1}
                    </span>
                    <ModeBadge mode={p.mode} />
                  </div>
                  <div className="mt-2 font-display text-lg font-bold text-white">{p.display_name}</div>
                  <div className="mt-1 text-xs text-slate-400">
                    <span className="font-mono font-bold text-cyan-300">{p.score.toLocaleString()} pts</span> &bull;{' '}
                    {p.accuracy}% acc
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <SiteFooter />
    </div>
  );
};
