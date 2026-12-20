import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Loader2, Mail } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

export const ForgotPasswordPage: React.FC = () => {
  const { resetPassword } = useAuth();
  const { notify } = useToast();

  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setSent(false);

    const cleanEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      await resetPassword(cleanEmail);
      setSent(true);
      notify('Reset Link Sent', 'Check your email for the password recovery link.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to send password reset email';
      setErrorMsg(msg);
      notify('Reset Error', msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl font-bold text-white">Reset Password</h1>
        <p className="mt-1 text-sm text-slate-400">
          Enter your registered email and we will send a Supabase password reset link.
        </p>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {sent && (
        <div role="status" className="flex items-start gap-2.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-3 text-xs text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Password reset link sent to <strong>{email.trim()}</strong>. Follow the link in your inbox to set a new password.
          </span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="reset-email" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
            Email Address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-cyan-400/80" />
            <input
              id="reset-email"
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

        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 via-teal-300 to-emerald-400 py-3 text-sm font-bold text-slate-950 shadow-neon transition hover:-translate-y-0.5 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitting ? 'Sending Reset Link...' : 'Send Reset Link'}
        </button>
      </form>

      <div className="text-center">
        <Link to="/login" className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-300 hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Return to Login
        </Link>
      </div>
    </div>
  );
};
