import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BookOpen,
  Compass,
  Flame,
  LayoutDashboard,
  LogOut,
  Menu,
  Radio,
  ShieldCheck,
  Trophy,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export const Navbar: React.FC = () => {
  const { profile, authUser, signOut } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const scrolledRef = useRef(false);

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

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/discover', label: 'Discover', icon: Compass },
    { to: '/subjects', label: 'Subjects', icon: BookOpen },
    { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
    { to: '/live-arena', label: 'Live Arena', icon: Radio },
    { to: '/analytics', label: 'My Mastery', icon: BarChart3 },
  ];

  // Performance Lab and Admin Console are strictly limited to administrators
  if (profile?.role === 'admin') {
    navItems.push({ to: '/admin', label: 'Admin', icon: ShieldCheck });
    navItems.push({ to: '/db-performance', label: 'Perf Lab', icon: Activity });
  }

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <header
      className={`sticky top-0 z-40 transition-all duration-300 ${
        scrolled
          ? 'border-b border-cyan-400/20 bg-[#070A16]/90 py-1.5 shadow-[0_10px_32px_rgba(0,0,0,0.55)] backdrop-blur-2xl'
          : 'border-b border-white/10 bg-[#090B18]/85 py-2.5 backdrop-blur-xl'
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link to="/dashboard" className="group flex shrink-0 items-center gap-3">
          <img
            src="/RKB_QUIZ_ARENA.png"
            alt="QUIZARENA Logo"
            className={`w-auto rounded-lg object-contain drop-shadow-[0_0_14px_rgba(0,245,255,0.42)] transition-all duration-300 group-hover:scale-105 ${
              scrolled ? 'h-9 sm:h-10 lg:h-[42px]' : 'h-11 sm:h-[52px] lg:h-[58px]'
            }`}
          />
          <span
            className={`font-display font-bold tracking-tight text-white transition-all duration-300 ${
              scrolled ? 'text-base sm:text-lg' : 'text-lg sm:text-xl'
            }`}
          >
            QUIZ<span className="text-cyan-400">ARENA</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Dashboard Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-lg font-semibold transition-all duration-200 ${
                    scrolled ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
                  } ${
                    isActive
                      ? 'bg-gradient-to-r from-purple-600/35 to-cyan-500/25 text-cyan-300 ring-1 ring-cyan-400/40'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 sm:gap-2.5">
          {profile && (
            <div
              className={`hidden items-center gap-1 rounded-lg border border-amber-400/25 bg-amber-500/10 font-bold text-amber-300 transition-all duration-200 md:flex ${
                scrolled ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              {profile.xp.toLocaleString()} XP
            </div>
          )}

          <Link
            to="/dashboard"
            className="max-w-[140px] truncate rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-white hover:border-cyan-400/40"
          >
            {profile?.display_name || authUser?.email?.split('@')[0] || 'Player'}
          </Link>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:border-rose-400/40 hover:text-rose-300"
            aria-label="Log out"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="rounded-lg border border-white/10 p-1.5 text-slate-300 lg:hidden"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-white/10 bg-[#0D1023] px-4 py-3 lg:hidden">
          <div className="grid grid-cols-2 gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
                      isActive ? 'bg-cyan-500/20 text-cyan-300' : 'bg-white/5 text-slate-300'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </NavLink>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
};
