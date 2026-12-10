import React, { useState } from 'react';
import {
  ShieldCheck,
  ArrowRight,
  Mail,
  KeyRound,
  User as UserIcon,
  X,
  Cloud,
} from 'lucide-react';
import type { CountryCode } from '../types';
import { CRISIS_DIRECTORIES, detectDefaultCountryCode } from '../services/crisisController';
import { SivamBrandMark } from './HerbaAvatar';

export interface QuickWelcomeGateProps {
  initialCountryCode?: CountryCode;
  onStartImmediately: (params: { countryCode: CountryCode; adultConfirmed: true; disclosureAcceptedAt: string }) => void;
  onOpenOptionalSignIn: () => void;
}

/**
 * Lightweight under-15-second onboarding gate:
 * - Zero forced account creation, zero questionnaire, zero subscription or streaks
 * - Clear adults-only (18+) and AI emotional-support & guided-self-help disclosure
 */
export const QuickWelcomeGate: React.FC<QuickWelcomeGateProps> = ({
  initialCountryCode,
  onStartImmediately,
  onOpenOptionalSignIn,
}) => {
  const [countryCode, setCountryCode] = useState<CountryCode>(
    initialCountryCode || detectDefaultCountryCode()
  );
  const [confirmed, setConfirmed] = useState(false);

  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmed) return;
    onStartImmediately({
      countryCode,
      adultConfirmed: true,
      disclosureAcceptedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="min-h-screen sivam-shell-bg flex items-center justify-center p-4 sm:p-6 text-sanctuary-light">
      <form
        onSubmit={handleStart}
        className="w-full max-w-xl rounded-3xl overflow-hidden border border-sanctuary-mist/25 bg-sanctuary-paper text-sanctuary-ink shadow-2xl"
      >
        {/* Serene Coastal Calm Header */}
        <div className="sivam-hero-shell px-6 sm:px-8 py-7 text-sanctuary-light">
          <div className="flex items-center gap-3">
            <SivamBrandMark size={38} />
            <div>
              <h1 className="text-xl font-bold tracking-[0.18em] text-sanctuary-light">S I V A M</h1>
              <p className="text-xs text-sanctuary-mist">
                A space to pause, reflect and understand.
              </p>
            </div>
          </div>

          <p className="mt-5 text-lg sm:text-xl font-semibold leading-snug text-sanctuary-light">
            Handle everyday emotional difficulty—one clear reflection and one small step at a time.
          </p>
          <p className="mt-2 text-xs sm:text-sm text-sanctuary-mist/95 leading-relaxed">
            No account, questionnaire, or daily streak required. Start privately right now in under two minutes.
          </p>
        </div>

        {/* Clear Disclosure & Single 18+ Confirmation */}
        <div className="p-6 sm:p-8 space-y-5">
          <div className="rounded-2xl bg-white border border-sanctuary-border p-4 space-y-2 text-xs sm:text-sm text-sanctuary-muted leading-relaxed">
            <p className="font-bold text-sanctuary-ink flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-sanctuary-pine shrink-0" />
              <span>AI Emotional-Support &amp; Guided-Self-Help Companion</span>
            </p>
            <p>
              SIVAM is an <strong className="text-sanctuary-ink">AI companion</strong>, not an autonomous therapist, doctor, psychiatrist, crisis counsellor, emergency service, diagnostician, or medication advisor.
            </p>
            <p>
              If you may be in immediate danger, normal conversation pauses immediately and shows local emergency and crisis helplines. Your notes stay private on your device by default, with export and delete controls anytime.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <label htmlFor="sivam-region-select" className="font-semibold text-sanctuary-muted">
              Location for local crisis helplines:
            </label>
            <select
              id="sivam-region-select"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value as CountryCode)}
              className="rounded-xl border border-sanctuary-border bg-white px-3 py-1.5 text-xs font-semibold text-sanctuary-ink focus:outline-none focus:ring-2 focus:ring-sanctuary-pine/35"
            >
              {Object.values(CRISIS_DIRECTORIES).map((dir) => (
                <option key={dir.code} value={dir.code}>
                  {dir.countryName} (Emergency: {dir.emergencyNumber})
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-start gap-3 rounded-2xl border border-sanctuary-border bg-white p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-sanctuary-deep shrink-0"
            />
            <span className="text-xs sm:text-sm text-sanctuary-ink leading-snug">
              I confirm I am <strong>18 years or older</strong> and understand SIVAM is an AI emotional-support and guided-self-help companion—not a therapist, doctor, or emergency service.
            </span>
          </label>

          <div className="space-y-2.5">
            <button
              type="submit"
              disabled={!confirmed}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-sanctuary-deep text-sanctuary-light px-5 py-3 text-sm font-semibold hover:bg-sanctuary-surface transition disabled:opacity-45 cursor-pointer"
            >
              <span>Start now — no account needed</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onOpenOptionalSignIn}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-sanctuary-border bg-white px-4 py-2.5 text-xs font-semibold text-sanctuary-pine hover:bg-sanctuary-dew/40 transition cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>Optional: Sign in to sync privately across devices</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

export interface OptionalSignInModalProps {
  onClose: () => void;
  onGoogleSignIn: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (name: string, email: string, password: string) => Promise<void>;
  onPasswordReset: (email: string) => Promise<void>;
  authError: string | null;
  authNotice: string | null;
  busy: boolean;
}

export const OptionalSignInModal: React.FC<OptionalSignInModalProps> = ({
  onClose,
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onPasswordReset,
  authError,
  authNotice,
  busy,
}) => {
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail) return;
    if (mode === 'reset') {
      await onPasswordReset(cleanEmail);
      return;
    }
    if (mode === 'signup') {
      await onEmailSignUp(name.trim() || cleanEmail.split('@')[0] || 'Friend', cleanEmail, password);
    } else {
      await onEmailSignIn(cleanEmail, password);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-sanctuary-deep/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="optional-signin-title"
    >
      <div className="w-full max-w-md rounded-3xl bg-sanctuary-paper text-sanctuary-ink border border-sanctuary-border shadow-2xl p-6 sm:p-7 my-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="optional-signin-title" className="text-lg font-bold text-sanctuary-ink">
              {mode === 'signin'
                ? 'Optional Cloud Sync'
                : mode === 'signup'
                ? 'Create Sync Account'
                : 'Reset Password'}
            </h2>
            <p className="mt-0.5 text-xs text-sanctuary-muted">
              SIVAM always works without an account. Sign in only if you want private cross-device backup.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in"
            className="rounded-lg p-1.5 text-sanctuary-muted hover:text-sanctuary-ink hover:bg-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {authError && (
          <div className="mt-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800">
            {authError}
          </div>
        )}
        {authNotice && (
          <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900">
            {authNotice}
          </div>
        )}

        {mode !== 'reset' && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={onGoogleSignIn}
              className="mt-5 w-full flex items-center justify-center gap-2.5 rounded-xl border border-sanctuary-border bg-white px-4 py-2.5 text-sm font-semibold text-sanctuary-ink hover:bg-sanctuary-dew/40 transition disabled:opacity-60 cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              Continue with Google
            </button>

            <div className="my-4 flex items-center gap-3 text-xs text-sanctuary-muted">
              <span className="h-px flex-1 bg-sanctuary-border" />
              <span>or email</span>
              <span className="h-px flex-1 bg-sanctuary-border" />
            </div>
          </>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'signup' && (
            <div className="relative">
              <UserIcon className="w-4 h-4 text-sanctuary-sage absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Preferred name (optional)"
                maxLength={80}
                className="w-full rounded-xl border border-sanctuary-border bg-white pl-10 pr-3.5 py-2.5 text-sm text-sanctuary-ink focus:outline-none focus:ring-2 focus:ring-sanctuary-pine/35"
              />
            </div>
          )}

          <div className="relative">
            <Mail className="w-4 h-4 text-sanctuary-sage absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className="w-full rounded-xl border border-sanctuary-border bg-white pl-10 pr-3.5 py-2.5 text-sm text-sanctuary-ink focus:outline-none focus:ring-2 focus:ring-sanctuary-pine/35"
            />
          </div>

          {mode !== 'reset' && (
            <div className="relative">
              <KeyRound className="w-4 h-4 text-sanctuary-sage absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full rounded-xl border border-sanctuary-border bg-white pl-10 pr-3.5 py-2.5 text-sm text-sanctuary-ink focus:outline-none focus:ring-2 focus:ring-sanctuary-pine/35"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-sanctuary-deep text-sanctuary-light px-4 py-2.5 text-sm font-semibold hover:bg-sanctuary-surface transition disabled:opacity-60 cursor-pointer"
          >
            <span>
              {busy
                ? 'Please wait...'
                : mode === 'signin'
                ? 'Sign in'
                : mode === 'signup'
                ? 'Create sync account'
                : 'Send reset link'}
            </span>
          </button>
        </form>

        <div className="mt-4 flex items-center justify-between text-xs text-sanctuary-muted">
          {mode === 'signin' ? (
            <>
              <button
                type="button"
                onClick={() => setMode('signup')}
                className="font-semibold text-sanctuary-pine hover:underline cursor-pointer"
              >
                Create sync account
              </button>
              <button
                type="button"
                onClick={() => setMode('reset')}
                className="hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setMode('signin')}
              className="font-semibold text-sanctuary-pine hover:underline cursor-pointer"
            >
              Back to sign in
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
