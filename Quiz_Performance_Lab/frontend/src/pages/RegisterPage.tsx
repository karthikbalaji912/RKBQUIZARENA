import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

function evaluatePasswordStrength(pw: string): { score: number; label: string; color: string } {
  if (!pw) return { score: 0, label: 'Enter a password', color: 'bg-white/10' };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;

  if (score <= 1) return { score: 1, label: 'Weak', color: 'bg-rose-500' };
  if (score === 2) return { score: 2, label: 'Fair', color: 'bg-amber-400' };
  if (score === 3) return { score: 3, label: 'Good', color: 'bg-cyan-400' };
  return { score: 4, label: 'Strong', color: 'bg-emerald-400' };
}

export const RegisterPage: React.FC = () => {
  const { signUp } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);

  const [showPass, setShowPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanName = fullName.trim();
    const cleanEmail = email.trim();

    if (cleanName.length < 2) {
      setErrorMsg('Full name must be at least 2 characters.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Password and Confirm Password do not match.');
      return;
    }
    if (!acceptTerms) {
      setErrorMsg('Please accept the Terms and Conditions to create an account.');
      return;
    }

    setSubmitting(true);
    try {
      const { needsEmailConfirm } = await signUp(cleanEmail, password, cleanName);
      if (needsEmailConfirm) {
        const msg = 'Account created! Please check your email inbox to confirm your address before logging in.';
        setInfoMsg(msg);
        notify('Verify Email', msg, 'info');
        return;
      }
      notify('Account Created', 'Welcome to QUIZARENA!', 'success');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Registration failed';
      setErrorMsg(msg);
      notify('Registration Error', msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-3xl font-bold text-white">Create Account</h1>
        <p className="mt-1 text-sm text-slate-400">Join QUIZARENA and track your real-time mastery.</p>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {infoMsg && (
        <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{infoMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        <div>
          <label htmlFor="reg-fullname" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-300">
            Full Name
          </label>
          <div className="relative">
            <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-cyan-400/80" />
            <input
              id="reg-fullname"
              type="text"
              required
              disabled={submitting}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Karthik Balaji R"
              className="w-full rounded-xl border border-white/15 bg-[#060A18]/90 py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 outline-none transition focus:border-cyan-400 focus:shadow-[0_0_14px_rgba(0,245,255,0.22)]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="reg-email" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-300">
            Email Address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-cyan-400/80" />
            <input
              id="reg-email"
              type="email"
              required
              autoComplete="email"
              disabled={submitting}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              className="w-full rounded-xl border border-white/15 bg-[#060A18]/90 py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 outline-none transition focus:border-cyan-400 focus:shadow-[0_0_14px_rgba(0,245,255,0.22)]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="reg-password" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-300">
            Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-cyan-400/80" />
            <input
              id="reg-password"
              type={showPass ? 'text' : 'password'}
              required
              autoComplete="new-password"
              disabled={submitting}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a strong password"
              className="w-full rounded-xl border border-white/15 bg-[#060A18]/90 py-2.5 pl-10 pr-10 text-sm text-white placeholder-slate-500 outline-none transition focus:border-cyan-400 focus:shadow-[0_0_14px_rgba(0,245,255,0.22)]"
            />
            <button
              type="button"
              onClick={() => setShowPass((v) => !v)}
              className="absolute right-3 top-2.5 text-slate-400 hover:text-cyan-300"
              aria-label={showPass ? 'Hide password' : 'Show password'}
            >
              {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <div className="mt-1.5 space-y-1">
            <div className="grid grid-cols-4 gap-1">
              {[1, 2, 3, 4].map((seg) => (
                <div
                  key={seg}
                  className={`h-1.5 rounded-full transition-colors ${strength.score >= seg ? strength.color : 'bg-white/10'}`}
                />
              ))}
            </div>
            <p className="text-[11px] text-slate-400">
              Password strength: <span className="font-semibold text-slate-200">{strength.label}</span>
            </p>
          </div>
        </div>

        <div>
          <label htmlFor="reg-confirm" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-300">
            Confirm Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-cyan-400/80" />
            <input
              id="reg-confirm"
              type={showConfirmPass ? 'text' : 'password'}
              required
              autoComplete="new-password"
              disabled={submitting}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              className="w-full rounded-xl border border-white/15 bg-[#060A18]/90 py-2.5 pl-10 pr-10 text-sm text-white placeholder-slate-500 outline-none transition focus:border-cyan-400 focus:shadow-[0_0_14px_rgba(0,245,255,0.22)]"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPass((v) => !v)}
              className="absolute right-3 top-2.5 text-slate-400 hover:text-cyan-300"
              aria-label={showConfirmPass ? 'Hide confirm password' : 'Show confirm password'}
            >
              {showConfirmPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {confirmPassword && confirmPassword !== password && (
            <p className="mt-1 text-[11px] text-rose-300">Passwords do not match.</p>
          )}
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={acceptTerms}
            onChange={(e) => setAcceptTerms(e.target.checked)}
            className="mt-0.5 h-3.5 w-3.5 rounded border-white/25 bg-[#060A18] text-cyan-400 focus:ring-cyan-400"
          />
          <span>I accept the QUIZARENA Terms &amp; Conditions.</span>
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 via-purple-500 to-orange-500 py-3 text-sm font-bold text-slate-950 shadow-neon transition hover:-translate-y-0.5 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitting ? 'Creating Account...' : 'Create Account'}
        </button>
      </form>

      <p className="text-center text-xs text-slate-400">
        Already registered?{' '}
        <Link to="/login" className="font-bold text-cyan-300 hover:text-cyan-200 hover:underline">
          Back to Login
        </Link>
      </p>
    </div>
  );
};
