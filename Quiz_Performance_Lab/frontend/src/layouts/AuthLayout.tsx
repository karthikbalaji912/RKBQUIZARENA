import React from 'react';
import { Link, Outlet } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Cpu, Database, ShieldCheck, Sparkles, Trophy, Zap } from 'lucide-react';
import { SiteFooter } from '../components/RkbBranding';

export const AuthLayout: React.FC = () => {
  const reduceMotion = useReducedMotion();

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-gradient-to-br from-[#190D2E] via-[#0B1026] to-[#23121E]">
      {/* Warm purple / coral / orange / subtle cyan outer gradient glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-purple-600/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-1/4 h-[26rem] w-[26rem] rounded-full bg-orange-500/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-1/3 h-80 w-80 rounded-full bg-cyan-500/15 blur-3xl"
      />

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-8 sm:px-6 lg:py-10">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="grid w-full max-w-5xl overflow-hidden rounded-[28px] border border-white/15 bg-[#0A0F24]/90 shadow-[0_30px_90px_rgba(0,0,0,0.65)] backdrop-blur-2xl lg:grid-cols-12"
        >
          {/* Left Panel: Auth Form */}
          <div className="order-1 flex flex-col justify-center px-6 py-8 sm:px-10 sm:py-10 lg:col-span-6">
            <Link to="/" className="group mb-6 inline-flex w-fit items-center gap-3.5">
              <img
                src="/RKB_QUIZ_ARENA.png"
                alt="QUIZARENA Logo"
                className="h-16 w-auto rounded-xl object-contain drop-shadow-[0_0_16px_rgba(0,245,255,0.42)] transition-transform duration-200 group-hover:scale-105 sm:h-[72px]"
              />
              <div>
                <div className="font-display text-2xl font-extrabold tracking-tight text-white">
                  QUIZ<span className="text-cyan-400">ARENA</span>
                </div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-orange-300">
                  Competitive Quiz Arena
                </div>
              </div>
            </Link>

            <Outlet />
          </div>

          {/* Right Panel: Dark Competitive Visual & Testimonial Showcase */}
          <div className="relative order-2 flex flex-col justify-between overflow-hidden border-t border-white/10 bg-[#060918] p-7 sm:p-10 lg:col-span-6 lg:border-l lg:border-t-0">
            {/* Ambient cyan & violet glows + geometric starburst */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-cyan-500/20 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-16 -left-16 h-64 w-64 rounded-full bg-purple-600/25 blur-3xl"
            />

            {/* Animated SVG Starburst / Orbital Artwork */}
            <motion.svg
              aria-hidden="true"
              viewBox="0 0 240 240"
              className="pointer-events-none absolute right-2 top-6 h-52 w-52 opacity-30 sm:h-64 sm:w-64"
              animate={reduceMotion ? undefined : { rotate: 360 }}
              transition={reduceMotion ? undefined : { duration: 48, repeat: Infinity, ease: 'linear' }}
            >
              <defs>
                <linearGradient id="arenaStarGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#00F5FF" />
                  <stop offset="50%" stopColor="#A855F7" />
                  <stop offset="100%" stopColor="#F97316" />
                </linearGradient>
              </defs>
              <circle cx="120" cy="120" r="96" fill="none" stroke="url(#arenaStarGrad)" strokeWidth="1" strokeDasharray="6 6" />
              <circle cx="120" cy="120" r="68" fill="none" stroke="#00F5FF" strokeWidth="0.9" strokeOpacity="0.6" />
              <polygon
                points="120,16 138,102 224,120 138,138 120,224 102,138 16,120 102,102"
                fill="none"
                stroke="url(#arenaStarGrad)"
                strokeWidth="1.4"
              />
            </motion.svg>

            {/* Floating decorative orbs */}
            {!reduceMotion && (
              <>
                <motion.div
                  aria-hidden="true"
                  animate={{ y: [0, -8, 0] }}
                  transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                  className="pointer-events-none absolute right-12 bottom-28 hidden h-10 w-10 items-center justify-center rounded-2xl border border-cyan-400/30 bg-cyan-500/10 text-cyan-300 sm:flex"
                >
                  <Zap className="h-4 w-4" />
                </motion.div>
                <motion.div
                  aria-hidden="true"
                  animate={{ y: [0, 8, 0] }}
                  transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut' }}
                  className="pointer-events-none absolute right-7 top-7 hidden h-9 w-9 items-center justify-center rounded-xl border border-orange-400/30 bg-orange-500/10 text-orange-300 sm:flex"
                >
                  <Trophy className="h-4 w-4" />
                </motion.div>
              </>
            )}

            <div className="relative z-10 space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                <Sparkles className="h-3.5 w-3.5" /> Competitive Learning Platform
              </div>

              <div className="flex items-center gap-4">
                <img
                  src="/RKB_QUIZ_ARENA.png"
                  alt="QUIZARENA Emblem"
                  className="h-[72px] w-auto rounded-2xl border border-white/15 object-contain drop-shadow-[0_0_20px_rgba(168,85,247,0.45)] transition-transform duration-200 hover:scale-105 sm:h-20"
                />
                <div>
                  <h2 className="font-display text-2xl font-bold leading-tight text-white">
                    Think. Solve. <span className="text-cyan-400">Compete.</span>
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Algorithms &bull; PostgreSQL Internals &bull; AI Systems
                  </p>
                </div>
              </div>

              <blockquote className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-sm leading-relaxed text-slate-200 backdrop-blur-md">
                &ldquo;QUIZARENA turns computer science &amp; engineering mastery into a fast-paced
                esports arena—pairing timed challenges, live multiplayer rooms, and IMPOSSIBLE
                gauntlets with instant streak scoring.&rdquo;
                <footer className="mt-3 flex items-center justify-between border-t border-white/10 pt-3 text-xs text-slate-400">
                  <span className="font-semibold text-orange-300">QUIZARENA Season 2026</span>
                  <span className="font-mono text-cyan-300">5 Tiers &bull; 6 Modes</span>
                </footer>
              </blockquote>
            </div>

            <div className="relative z-10 mt-6 grid grid-cols-3 gap-2.5 text-center text-[11px]">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <ShieldCheck className="mx-auto h-4 w-4 text-emerald-400" />
                <div className="mt-1 font-bold text-white">Fair Play</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <Cpu className="mx-auto h-4 w-4 text-cyan-400" />
                <div className="mt-1 font-bold text-white">Live Rooms</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <Database className="mx-auto h-4 w-4 text-orange-400" />
                <div className="mt-1 font-bold text-white">Deep Insights</div>
              </div>
            </div>
          </div>
        </motion.div>
      </main>

      <SiteFooter />
    </div>
  );
};
