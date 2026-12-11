import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  KeyRound,
  LogOut,
  Mail,
  ShieldCheck,
  Ticket,
  User as UserIcon,
  X,
} from 'lucide-react';
import { SivamBrandMark } from './HerbaAvatar';

const GoogleMark: React.FC = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
);

export interface SivamLoginGateProps {
  onGoogleSignIn: (activationCode?: string, isSignUp?: boolean) => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (
    name: string,
    email: string,
    password: string,
    activationCode: string
  ) => Promise<void>;
  onPasswordReset: (email: string) => Promise<void>;
  authError: string | null;
  authNotice: string | null;
  busy: boolean;
}

/**
 * Full-screen Login / Sign Up gate (HerbaRAJ-inspired) requiring an Admin-issued
 * Activation Code for new member signups.
 */
export const SivamLoginGate: React.FC<SivamLoginGateProps> = ({
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onPasswordReset,
  authError,
  authNotice,
  busy,
}) => {
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [activationCode, setActivationCode] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const displayError = localError || authError;

  const switchMode = (next: 'login' | 'signup' | 'reset') => {
    setMode(next);
    setLocalError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setLocalError('Please enter your email address.');
      return;
    }

    if (mode === 'reset') {
      await onPasswordReset(cleanEmail);
      return;
    }

    if (mode === 'signup') {
      const cleanCode = activationCode.trim().toUpperCase();
      if (!cleanCode || cleanCode.length < 4) {
        setLocalError('Please enter your valid Activation Code to create an account.');
        return;
      }
      if (password.length < 6) {
        setLocalError('Please choose a password with at least 6 characters.');
        return;
      }
      await onEmailSignUp(
        name.trim() || cleanEmail.split('@')[0] || 'Friend',
        cleanEmail,
        password,
        cleanCode
      );
      return;
    }

    await onEmailSignIn(cleanEmail, password);
  };

  return (
    <div className="min-h-screen sivam-shell-bg flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md rounded-3xl overflow-hidden border border-sanctuary-mist/30 bg-sanctuary-paper text-sanctuary-deep shadow-2xl">
        {/* Warm Coastal Calm Brand Header */}
        <div className="sivam-hero-shell px-6 sm:px-7 py-6 text-sanctuary-light">
          <div className="flex items-center gap-3">
            <SivamBrandMark size={40} />
            <div>
              <h1 className="text-lg font-extrabold tracking-[0.18em] text-sanctuary-light">
                S I V A M
              </h1>
              <p className="text-xs text-[#C8DCD9]">
                Anbe — Your everyday AI best friend
              </p>
            </div>
          </div>
          <p className="mt-4 text-sm text-[#EAF2F1]/90 leading-relaxed">
            {mode === 'signup'
              ? 'Enter your invite Activation Code to unlock your private Anbe — SIVAM companion.'
              : mode === 'reset'
              ? 'We’ll email you a secure link to reset your password.'
              : 'Welcome back! Sign in to continue with Anbu, My Life, and your Story.'}
          </p>
        </div>

        {/* Auth Body */}
        <div className="p-6 sm:p-7 space-y-4">
          {/* Mode Switcher */}
          {mode !== 'reset' && (
            <div className="grid grid-cols-2 rounded-2xl bg-[#ECE7DC] p-1 border border-[#D8E2E0]">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`rounded-xl py-2 text-xs font-bold transition cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white text-sanctuary-deep shadow-xs'
                    : 'text-sanctuary-muted hover:text-sanctuary-deep'
                }`}
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`rounded-xl py-2 text-xs font-bold transition cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-white text-sanctuary-deep shadow-xs'
                    : 'text-sanctuary-muted hover:text-sanctuary-deep'
                }`}
              >
                Sign Up
              </button>
            </div>
          )}

          {displayError && (
            <div
              role="alert"
              className="rounded-2xl bg-[#FDF2EE] border border-[#E5B8A8] px-3.5 py-2.5 text-xs text-[#8E3B25] leading-relaxed"
            >
              {displayError}
            </div>
          )}
          {authNotice && (
            <div className="rounded-2xl bg-[#ECF6F3] border border-[#B7DBD0] px-3.5 py-2.5 text-xs text-[#1E5649] leading-relaxed">
              {authNotice}
            </div>
          )}

          {/* Google Sign-In */}
          {mode !== 'reset' && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setLocalError(null);
                  void onGoogleSignIn(
                    mode === 'signup' ? activationCode.trim().toUpperCase() : undefined,
                    mode === 'signup'
                  );
                }}
                className="w-full flex items-center justify-center gap-2.5 rounded-2xl border border-sanctuary-border bg-white px-4 py-2.5 text-sm font-semibold text-sanctuary-deep hover:bg-sanctuary-tint transition disabled:opacity-60 cursor-pointer"
              >
                <GoogleMark />
                <span>Continue with Google</span>
              </button>

              <div className="flex items-center gap-3 text-[11px] font-medium text-sanctuary-subtle">
                <span className="h-px flex-1 bg-[#D8E2E0]" />
                <span>or with email</span>
                <span className="h-px flex-1 bg-[#D8E2E0]" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'signup' && (
              <>
                <div className="relative">
                  <Ticket className="w-4 h-4 text-sanctuary-pine absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={activationCode}
                    onChange={(e) => setActivationCode(e.target.value.toUpperCase())}
                    placeholder="6-digit Activation Code"
                    maxLength={32}
                    autoComplete="off"
                    className="w-full rounded-2xl border border-sanctuary-mist bg-white pl-10 pr-3.5 py-2.5 text-sm font-mono uppercase tracking-widest text-sanctuary-deep placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-sanctuary-subtle focus:outline-none focus:ring-2 focus:ring-sanctuary-pine/35"
                  />
                </div>

                <div className="relative">
                  <UserIcon className="w-4 h-4 text-sanctuary-subtle absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name (what Anbu should call you)"
                    maxLength={80}
                    autoComplete="name"
                    className="w-full rounded-2xl border border-sanctuary-border bg-white pl-10 pr-3.5 py-2.5 text-sm text-sanctuary-deep placeholder:text-sanctuary-subtle focus:outline-none focus:ring-2 focus:ring-sanctuary-pine/35"
                  />
                </div>
              </>
            )}

            <div className="relative">
              <Mail className="w-4 h-4 text-sanctuary-subtle absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                autoComplete="email"
                className="w-full rounded-2xl border border-sanctuary-border bg-white pl-10 pr-3.5 py-2.5 text-sm text-sanctuary-deep placeholder:text-sanctuary-subtle focus:outline-none focus:ring-2 focus:ring-sanctuary-pine/35"
              />
            </div>

            {mode !== 'reset' && (
              <div className="relative">
                <KeyRound className="w-4 h-4 text-sanctuary-subtle absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? 'Create password (6+ chars)' : 'Password'}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  className="w-full rounded-2xl border border-sanctuary-border bg-white pl-10 pr-3.5 py-2.5 text-sm text-sanctuary-deep placeholder:text-sanctuary-subtle focus:outline-none focus:ring-2 focus:ring-sanctuary-pine/35"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-4 py-3 text-sm font-semibold transition disabled:opacity-60 cursor-pointer"
            >
              <span>
                {busy
                  ? 'Please wait...'
                  : mode === 'login'
                  ? 'Log In'
                  : mode === 'signup'
                  ? 'Create Account & Activate'
                  : 'Send Password Reset Link'}
              </span>
              {!busy && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <div className="flex items-center justify-between text-xs text-sanctuary-muted pt-1">
            {mode === 'login' ? (
              <>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="font-semibold text-sanctuary-pine hover:underline cursor-pointer"
                >
                  Have an activation code? Sign up
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className="hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="font-semibold text-sanctuary-pine hover:underline cursor-pointer"
              >
                Back to Log In
              </button>
            )}
          </div>

          <div className="pt-3 border-t border-[#E2E9E7] flex items-center gap-2 text-[11px] text-sanctuary-subtle">
            <ShieldCheck className="w-3.5 h-3.5 text-sanctuary-pine shrink-0" />
            <span>
              Anbe — SIVAM is an AI motivation &amp; reflection companion, not medical or therapy care.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export interface ActivationCodeGateProps {
  userEmail: string;
  userName?: string;
  onRedeemCode: (code: string) => Promise<{ ok: boolean; error?: string }>;
  onSignOut: () => Promise<void>;
  initialError?: string | null;
}

/**
 * Full-screen Activation Code gate for signed-in accounts that have not yet redeemed
 * a 6-digit Activation Code (or custom invite code).
 */
export const ActivationCodeGate: React.FC<ActivationCodeGateProps> = ({
  userEmail,
  userName,
  onRedeemCode,
  onSignOut,
  initialError,
}) => {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError || null);

  useEffect(() => {
    setError(initialError || null);
  }, [initialError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.trim().toUpperCase();
    if (!cleaned || cleaned.length < 4) {
      setError('Please enter your 6-digit Activation Code.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const res = await onRedeemCode(cleaned);
      if (!res.ok) {
        setError(res.error || 'Invalid activation code. Please check with your admin.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify code right now.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen sivam-shell-bg flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md rounded-3xl overflow-hidden border border-sanctuary-mist/30 bg-sanctuary-paper text-sanctuary-deep shadow-2xl">
        <div className="sivam-hero-shell px-6 sm:px-7 py-6 text-sanctuary-light">
          <div className="flex items-center gap-3">
            <SivamBrandMark size={38} />
            <div>
              <h1 className="text-lg font-extrabold tracking-[0.18em] text-sanctuary-light">
                ACTIVATE SIVAM
              </h1>
              <p className="text-xs text-[#C8DCD9]">6-digit Activation Code required</p>
            </div>
          </div>
          <p className="mt-4 text-sm text-[#EAF2F1]/90 leading-relaxed">
            Hey {userName || 'Friend'}! Enter your 6-digit Activation Code to unlock your private Anbe — SIVAM workspace.
          </p>
        </div>

        <div className="p-6 sm:p-7 space-y-4">
          <div className="rounded-2xl bg-white border border-sanctuary-border px-4 py-3 text-xs text-sanctuary-muted flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-sanctuary-pine">
                Signed in as
              </p>
              <p className="font-semibold text-sanctuary-deep truncate">{userEmail}</p>
            </div>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="inline-flex items-center gap-1 rounded-xl border border-sanctuary-border bg-sanctuary-paper hover:bg-sanctuary-tint px-2.5 py-1.5 text-[11px] font-semibold text-sanctuary-deep shrink-0 cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
              <span>Log Out</span>
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-2xl bg-[#FDF2EE] border border-[#E5B8A8] px-3.5 py-2.5 text-xs text-[#8E3B25] leading-relaxed"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label
                htmlFor="sivam-activation-code-input"
                className="block text-xs font-semibold text-sanctuary-muted mb-1.5"
              >
                6-Digit Activation Code
              </label>
              <div className="relative">
                <Ticket className="w-4 h-4 text-sanctuary-pine absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="sivam-activation-code-input"
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="Enter 6-digit code"
                  maxLength={32}
                  autoComplete="off"
                  className="w-full rounded-2xl border border-sanctuary-mist bg-white pl-10 pr-3.5 py-3 text-sm font-mono uppercase tracking-widest text-sanctuary-deep placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-sanctuary-subtle focus:outline-none focus:ring-2 focus:ring-sanctuary-pine/35"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-4 py-3 text-sm font-semibold transition disabled:opacity-60 cursor-pointer"
            >
              <span>{busy ? 'Verifying code...' : 'Activate Account'}</span>
              {!busy && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <p className="text-[11px] text-sanctuary-subtle leading-relaxed">
            Ask your Anbe — SIVAM administrator for your 6-digit activation code.
          </p>
        </div>
      </div>
    </div>
  );
};

export interface AccountDisabledGateProps {
  userEmail: string;
  userName?: string;
  onSignOut: () => Promise<void>;
}

/**
 * Full-screen Access Disabled gate shown immediately if an Admin disables this user's access.
 */
export const AccountDisabledGate: React.FC<AccountDisabledGateProps> = ({
  userEmail,
  userName,
  onSignOut,
}) => (
  <div className="min-h-screen sivam-shell-bg flex items-center justify-center p-4 sm:p-6">
    <div className="w-full max-w-md rounded-3xl overflow-hidden border border-sanctuary-mist/30 bg-sanctuary-paper text-sanctuary-deep shadow-2xl">
      <div className="sivam-hero-shell px-6 sm:px-7 py-6 text-sanctuary-light">
        <div className="flex items-center gap-3">
          <SivamBrandMark size={38} />
          <div>
            <h1 className="text-lg font-extrabold tracking-[0.18em] text-sanctuary-light">
              ACCESS PAUSED
            </h1>
            <p className="text-xs text-[#C8DCD9]">Anbe — SIVAM</p>
          </div>
        </div>
        <p className="mt-4 text-sm text-[#EAF2F1]/90 leading-relaxed">
          Hi {userName || 'Friend'}, your access to Anbe — SIVAM is currently disabled by an administrator.
        </p>
      </div>

      <div className="p-6 sm:p-7 space-y-4">
        <div className="rounded-2xl bg-[#FDF2EE] border border-[#E5B8A8] px-4 py-3 text-xs text-[#8E3B25] leading-relaxed">
          Account <strong>{userEmail}</strong> does not have active access right now. Once an admin re-enables your account, this screen will unlock automatically.
        </div>

        <button
          type="button"
          onClick={() => void onSignOut()}
          className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-4 py-3 text-sm font-semibold transition cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Log Out / Switch Account</span>
        </button>
      </div>
    </div>
  </div>
);

export interface OptionalSignInModalProps {
  onClose: () => void;
  onGoogleSignIn: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (
    name: string,
    email: string,
    password: string,
    activationCode: string
  ) => Promise<void>;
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
}) => (
  <div className="fixed inset-0 z-50 bg-sanctuary-deep-hover/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
    <div className="relative w-full max-w-md">
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute top-3 right-3 z-10 rounded-xl bg-white/15 hover:bg-white/25 p-1.5 text-white cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
      <SivamLoginGate
        onGoogleSignIn={() => onGoogleSignIn()}
        onEmailSignIn={onEmailSignIn}
        onEmailSignUp={onEmailSignUp}
        onPasswordReset={onPasswordReset}
        authError={authError}
        authNotice={authNotice}
        busy={busy}
      />
    </div>
  </div>
);
