import React, { useEffect, useRef, useState } from 'react';

export type SplashAct = 'ripple' | 'machine' | 'bubble' | 'reveal' | 'exiting';

export interface SivamSplashLoaderProps {
  /** True once initial auth & workspace data have finished initializing */
  isAppReady: boolean;
  /** Start from Act 1 ('portal'/'ripple') on cold launch, or Act 2 ('box'/'plunge'/'machine') on mid-session wake */
  initialStage?: 'portal' | 'box' | 'plunge' | 'ripple' | 'machine';
  /** App-level reduced motion preference (also honors prefers-reduced-motion media query) */
  reducedMotion?: boolean;
  /** Status caption shown only if loading waits past Act 2 (2.0s) */
  loadingCaption?: string;
  /** Called once the Act 3 reveal dissolve or Skip finishes */
  onComplete: () => void;
}

function usePrefersReducedMotion(propReducedMotion?: boolean): boolean {
  const [mediaReduced, setMediaReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setMediaReduced(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  return Boolean(propReducedMotion || mediaReduced);
}

/**
 * Pure lightweight SVG of SIVAM's smiling companion avatar
 * inside its breathing golden-teal aura ring with a warm waving hand.
 */
const SivamSmilingAvatarWithWave: React.FC<{
  showWave: boolean;
  isReducedMotion: boolean;
}> = ({ showWave, isReducedMotion }) => (
  <svg
    viewBox="0 0 216 188"
    className="w-full h-full select-none overflow-visible"
    fill="none"
    aria-label="ANBU'DEN smiling companion avatar waving warmly"
  >
    <defs>
      <radialGradient id="sivam-companion-aura" cx="50%" cy="48%" r="52%">
        <stop offset="0%" stopColor="#2A9D8F" stopOpacity="0.42" />
        <stop offset="62%" stopColor="#D4AF37" stopOpacity="0.2" />
        <stop offset="100%" stopColor="#1D3B42" stopOpacity="0" />
      </radialGradient>
      <clipPath id="sivam-portal-avatar-clip">
        <circle cx="96" cy="94" r="66" />
      </clipPath>
    </defs>

    {/* Breathing Aura Ring */}
    <circle
      cx="96"
      cy="94"
      r="85"
      fill="url(#sivam-companion-aura)"
      className={isReducedMotion ? undefined : 'sivam-aura-breath'}
    />

    <circle
      cx="96"
      cy="94"
      r="79"
      stroke="#D4AF37"
      strokeOpacity="0.65"
      strokeWidth="1.5"
      strokeDasharray="6 5"
    />

    <circle
      cx="96"
      cy="94"
      r="71"
      stroke="#2A9D8F"
      strokeOpacity="0.92"
      strokeWidth="2.4"
    />

    <circle
      cx="96"
      cy="94"
      r="66"
      fill="#234653"
      stroke="#E9DCC8"
      strokeOpacity="0.32"
      strokeWidth="1.5"
    />

    {/* Smiling Companion Portrait */}
    <g clipPath="url(#sivam-portal-avatar-clip)">
      <path
        d="M42 168 C46 136 68 126 96 126 C124 126 146 136 150 168 Z"
        fill="#B45A46"
        stroke="#1E1612"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <path
        d="M77 127 Q96 141 115 127"
        stroke="#8B3B2B"
        strokeWidth="4.2"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M77 127 Q96 141 115 127"
        stroke="#1E1612"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
      <rect
        x="87"
        y="110"
        width="18"
        height="20"
        rx="7"
        fill="#E69F78"
        stroke="#1E1612"
        strokeWidth="2.4"
      />
      <circle cx="63" cy="88" r="6.5" fill="#F6CBA7" stroke="#1E1612" strokeWidth="2.4" />
      <circle cx="129" cy="88" r="6.5" fill="#F6CBA7" stroke="#1E1612" strokeWidth="2.4" />
      <path
        d="M65 82 C65 58 78 48 96 48 C114 48 127 58 127 82 C127 105 113 119 96 119 C79 119 65 105 65 82 Z"
        fill="#F6CBA7"
        stroke="#1E1612"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <path
        d="M62 80 C59 60 72 40 97 40 C119 40 132 55 130 79 C127 67 120 62 109 62 C98 62 90 57 80 60 C71 63 66 70 62 80 Z"
        fill="#342E2E"
        stroke="#1E1612"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path
        d="M80 48 C90 43 104 44 114 50"
        stroke="#5E5655"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path d="M75 73 Q82 69 88 72" stroke="#1E1612" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M104 72 Q110 69 117 73" stroke="#1E1612" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M76 83 Q82 77 88 83" stroke="#1E1612" strokeWidth="2.7" strokeLinecap="round" />
      <path d="M104 83 Q110 77 116 83" stroke="#1E1612" strokeWidth="2.7" strokeLinecap="round" />
      <ellipse cx="75" cy="92" rx="5.2" ry="3" fill="#E68A6B" fillOpacity="0.48" />
      <ellipse cx="117" cy="92" rx="5.2" ry="3" fill="#E68A6B" fillOpacity="0.48" />
      <path
        d="M96 84 L94 93 Q96 95 99 93"
        stroke="#C77A57"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M84 100 Q96 110 108 100" stroke="#1E1612" strokeWidth="2.7" strokeLinecap="round" />
    </g>

    {/* Warm Waving Hand */}
    {showWave && (
      <g transform="translate(154, 72)" className={isReducedMotion ? undefined : 'sivam-warm-wave'}>
        <path d="M16 42 L26 24" stroke="#B45A46" strokeWidth="10" strokeLinecap="round" />
        <path d="M16 42 L26 24" stroke="#1E1612" strokeWidth="2.4" strokeLinecap="round" />
        <path
          d="M20 26 C18 19 20 12 24 11 C26 11 27 15 27 18 C28 11 31 6 34 7 C37 8 36 15 35 19 C37 12 40 9 43 10 C45 11 44 18 42 22 C45 18 48 16 50 18 C52 20 47 28 43 32 C39 36 30 37 24 33 C21 31 20 29 20 26 Z"
          fill="#F6CBA7"
          stroke="#1E1612"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path d="M13 10 Q10 6 13 2" stroke="#D4AF37" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M49 9 Q53 5 52 1" stroke="#2A9D8F" strokeWidth="2.1" strokeLinecap="round" />
      </g>
    )}
  </svg>
);

export const SivamSplashLoader: React.FC<SivamSplashLoaderProps> = ({
  isAppReady,
  initialStage = 'portal',
  reducedMotion = false,
  loadingCaption = 'Waking up Anbu...',
  onComplete,
}) => {
  const prefersReduced = usePrefersReducedMotion(reducedMotion);
  const startAct: SplashAct =
    initialStage === 'box' || initialStage === 'plunge' || initialStage === 'machine'
      ? 'machine'
      : 'ripple';

  const [act, setAct] = useState<SplashAct>(prefersReduced ? 'reveal' : startAct);
  const [revealPopped, setRevealPopped] = useState<boolean>(prefersReduced);
  const [waitingHold, setWaitingHold] = useState<boolean>(false);

  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const isAppReadyRef = useRef(isAppReady);
  isAppReadyRef.current = isAppReady;

  const finishSplash = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    setAct('exiting');
    window.setTimeout(() => {
      onCompleteRef.current();
    }, prefersReduced ? 500 : 280);
  };

  // Reduced-motion calm 0.5s crossfade once ready
  useEffect(() => {
    if (!prefersReduced) return;
    setAct('reveal');
    setRevealPopped(true);
    if (!isAppReady) {
      setWaitingHold(true);
      return;
    }
    setWaitingHold(false);
    const t = window.setTimeout(() => {
      finishSplash();
    }, 500);
    return () => window.clearTimeout(t);
  }, [prefersReduced, isAppReady]);

  // Act 1 (0.0s -> 1.0s): "I'm Fine" Ripple -> Act 2
  useEffect(() => {
    if (prefersReduced) return;
    if (startAct === 'ripple') {
      const t = window.setTimeout(() => {
        setAct((prev) => (prev === 'ripple' ? 'machine' : prev));
      }, 980);
      return () => window.clearTimeout(t);
    }
    setAct((prev) => (prev === 'exiting' ? prev : 'machine'));
    return undefined;
  }, [prefersReduced, startAct]);

  // Act 2 (1.0s -> 2.0s): Ugiverse Idea Machine (holds gently if !isAppReady past 2.0s)
  useEffect(() => {
    if (prefersReduced || act !== 'machine') return;
    const minMachineMs = startAct === 'ripple' ? 980 : 620;
    const t = window.setTimeout(() => {
      if (isAppReadyRef.current) {
        setWaitingHold(false);
        setAct('bubble');
      } else {
        setWaitingHold(true);
      }
    }, minMachineMs);
    return () => window.clearTimeout(t);
  }, [prefersReduced, act, startAct]);

  // Resume smoothly into Act 3 once backend/auth initializes
  useEffect(() => {
    if (prefersReduced) return;
    if (act === 'machine' && waitingHold && isAppReady) {
      setWaitingHold(false);
      setAct('bubble');
    }
  }, [prefersReduced, act, waitingHold, isAppReady]);

  // Act 3 Part A (2.0s -> 2.42s): Conversation Bubble + Two Chatting Figures -> Radial Teal Bloom
  useEffect(() => {
    if (prefersReduced || act !== 'bubble') return;
    const t = window.setTimeout(() => {
      setAct((prev) => (prev === 'bubble' ? 'reveal' : prev));
    }, 440);
    return () => window.clearTimeout(t);
  }, [prefersReduced, act]);

  // Act 3 Part B (2.42s -> 3.0s): Temple-Teal Reveal ("ANBE — SIVAM") -> Home Screen Dissolve
  useEffect(() => {
    if (prefersReduced || act !== 'reveal') return;
    const raf = window.requestAnimationFrame(() => {
      setRevealPopped(true);
    });
    const doneTimer = window.setTimeout(() => {
      finishSplash();
    }, 580);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(doneTimer);
    };
  }, [prefersReduced, act]);

  const isTealPhase = act === 'reveal' || act === 'exiting';
  const isExiting = act === 'exiting';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="ANBU'DEN intro loader"
      className={`fixed inset-0 z-50 overflow-hidden select-none flex flex-col items-center justify-between px-6 py-8 sm:py-11 bg-[#FAF7F2] ${
        prefersReduced ? 'sivam-splash-reduced-fade' : ''
      }`}
      style={{
        opacity: isExiting ? 0 : 1,
        transform:
          !prefersReduced && isExiting
            ? 'translate3d(0, 0, 0) scale3d(1.015, 1.015, 1)'
            : 'translate3d(0, 0, 0) scale3d(1, 1, 1)',
        transition: prefersReduced
          ? 'opacity 500ms ease'
          : 'opacity 280ms ease-out, transform 280ms ease-out',
        willChange: 'opacity, transform',
      }}
    >
      {/* Radial Temple-Teal (#1D3B42) expansion originating from the speech bubble */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full ${
          prefersReduced ? 'sivam-splash-reduced-fade' : 'sivam-teal-expand'
        }`}
        style={{
          width: '220vmax',
          height: '220vmax',
          background:
            'radial-gradient(circle at 50% 44%, #234653 0%, #1D3B42 48%, #152B31 100%)',
          opacity: isTealPhase ? 1 : 0,
          transform: isTealPhase
            ? 'translate3d(0, 0, 0) scale3d(1, 1, 1)'
            : 'translate3d(0, 0, 0) scale3d(0.04, 0.04, 1)',
        }}
      />

      {/* Top Studio Typography ("UGIVERSE PRESENTS") */}
      <header className="relative z-10 pt-2 sm:pt-3 text-center">
        <p
          className="font-display text-[11px] sm:text-xs font-bold uppercase tracking-[0.34em]"
          style={{
            color: isTealPhase ? 'rgba(233, 220, 200, 0.86)' : '#14181C',
            opacity: act === 'ripple' ? 0.55 : isTealPhase ? 0.9 : 0.88,
            transform:
              act === 'ripple' ? 'translate3d(0, 4px, 0)' : 'translate3d(0, 0, 0)',
            transition: 'color 340ms ease, opacity 320ms ease, transform 340ms ease',
          }}
        >
          {"ANBU'DEN"}
        </p>
      </header>

      {/* Center 3-Act Kinetic Vector Stage */}
      <main className="relative z-10 flex-1 w-full max-w-md flex flex-col items-center justify-center">
        {prefersReduced ? (
          <div className="flex flex-col items-center text-center">
            <div className="w-44 h-40 sm:w-48 sm:h-44">
              <SivamSmilingAvatarWithWave showWave={false} isReducedMotion />
            </div>
            <h1 className="mt-4 font-display text-3xl sm:text-4xl font-extrabold tracking-[0.14em] text-[#F8F4EC]">
              {"ANBU'DEN"}
            </h1>
            <div className="mt-2.5 w-10 h-[1.5px] bg-[#D4AF37]/80" />
            <p className="mt-2.5 text-xs sm:text-sm font-medium tracking-wide text-[#E9DCC8]/85">
              {waitingHold ? loadingCaption : 'Your Cozy Best Friend'}
            </p>
          </div>
        ) : (
          <div className="relative w-[310px] h-[340px] sm:w-[350px] sm:h-[370px] flex items-center justify-center">
            {/* ACTS 1, 2 & 3A: Black-Ink Editorial Illustration SVG */}
            <svg
              viewBox="0 0 360 360"
              className="absolute inset-0 w-full h-full overflow-visible"
              fill="none"
              aria-hidden="true"
              style={{
                opacity: isTealPhase ? 0 : 1,
                transform: isTealPhase
                  ? 'translate3d(0, 0, 0) scale3d(1.16, 1.16, 1)'
                  : 'translate3d(0, 0, 0) scale3d(1, 1, 1)',
                transition: 'opacity 220ms ease-out, transform 280ms ease-out',
              }}
            >
              {/* ACT 1 (0.0s - 1.0s): THE "I'M FINE" RIPPLE */}
              {act === 'ripple' && (
                <g>
                  {/* Concentric Hand-Drawn Water Ripples */}
                  <ellipse
                    cx="180"
                    cy="242"
                    rx="116"
                    ry="27"
                    stroke="#14181C"
                    strokeWidth="2.4"
                    strokeOpacity="0.45"
                    className="sivam-ripple-ring"
                    style={{ '--ripple-delay': '180ms' } as React.CSSProperties}
                  />
                  <ellipse
                    cx="180"
                    cy="242"
                    rx="82"
                    ry="19"
                    stroke="#14181C"
                    strokeWidth="2.8"
                    strokeOpacity="0.72"
                    className="sivam-ripple-ring"
                    style={{ '--ripple-delay': '90ms' } as React.CSSProperties}
                  />
                  <ellipse
                    cx="180"
                    cy="242"
                    rx="48"
                    ry="11"
                    stroke="#14181C"
                    strokeWidth="3.2"
                    className="sivam-ripple-ring"
                    style={{ '--ripple-delay': '0ms' } as React.CSSProperties}
                  />

                  {/* Minimalist Ink Hand Sticking Up in a Quiet "I'm Fine" Thumbs-Up */}
                  <g className="sivam-thumb-fine">
                    {/* Wrist rising from water center */}
                    <path
                      d="M167 242 L166 206 L194 206 L193 242"
                      fill="#FAF7F2"
                      stroke="#14181C"
                      strokeWidth="3.2"
                      strokeLinejoin="round"
                    />
                    {/* Minimalist Thumbs-Up Fist & Thumb */}
                    <path
                      d="M165 208 C160 208 158 196 164 192 C168 189 172 183 174 171 C175 159 179 152 184 152 C189 152 191 160 190 172 L189 182 L201 182 C206 182 208 189 203 192 C207 194 207 200 202 202 C205 205 204 211 199 212 C201 216 198 220 192 220 L170 220 C166 220 165 215 165 208 Z"
                      fill="#FAF7F2"
                      stroke="#14181C"
                      strokeWidth="3.2"
                      strokeLinejoin="round"
                    />
                    {/* Crisp finger creases */}
                    <path d="M189 191 L202 191" stroke="#14181C" strokeWidth="2.4" strokeLinecap="round" />
                    <path d="M189 201 L201 201" stroke="#14181C" strokeWidth="2.4" strokeLinecap="round" />
                    <path d="M189 211 L198 211" stroke="#14181C" strokeWidth="2.4" strokeLinecap="round" />
                  </g>

                  {/* Front Waterline Arc Occluding Wrist Seam */}
                  <path
                    d="M142 242 Q180 250 218 242"
                    stroke="#14181C"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                  {/* Quiet Comic Captions */}
                  <text
                    x="180"
                    y="296"
                    textAnchor="middle"
                    fill="#14181C"
                    fillOpacity="0.72"
                    fontSize="12"
                    fontWeight="600"
                    letterSpacing="0.16em"
                    className="font-mono"
                  >
                    “I’M FINE.”
                  </text>
                </g>
              )}

              {/* ACT 2 (1.0s - 2.0s): THE UGIVERSE IDEA MACHINE */}
              {act === 'machine' && (
                <g className="sivam-machine-morph">
                  {/* Bold Vertical Paper Ribbon Labeled "IDEA" Feeding Into Top Slot */}
                  <g className="sivam-idea-ribbon">
                    <rect
                      x="159"
                      y="36"
                      width="42"
                      height="92"
                      rx="3"
                      fill="#FAF7F2"
                      stroke="#14181C"
                      strokeWidth="3"
                    />
                    <text
                      x="180"
                      y="59"
                      textAnchor="middle"
                      fill="#14181C"
                      fontSize="12"
                      fontWeight="800"
                      letterSpacing="0.08em"
                      className="font-display"
                    >
                      I
                    </text>
                    <text
                      x="180"
                      y="76"
                      textAnchor="middle"
                      fill="#14181C"
                      fontSize="12"
                      fontWeight="800"
                      letterSpacing="0.08em"
                      className="font-display"
                    >
                      D
                    </text>
                    <text
                      x="180"
                      y="93"
                      textAnchor="middle"
                      fill="#14181C"
                      fontSize="12"
                      fontWeight="800"
                      letterSpacing="0.08em"
                      className="font-display"
                    >
                      E
                    </text>
                    <text
                      x="180"
                      y="110"
                      textAnchor="middle"
                      fill="#D4AF37"
                      fontSize="12"
                      fontWeight="800"
                      letterSpacing="0.08em"
                      className="font-display"
                    >
                      A
                    </text>
                  </g>

                  {/* Top Funnel Lip */}
                  <path
                    d="M144 126 L216 126 L204 142 L156 142 Z"
                    fill="#FAF7F2"
                    stroke="#14181C"
                    strokeWidth="3.2"
                    strokeLinejoin="round"
                  />

                  {/* Playful Hand-Drawn Studio Crank Machine Body */}
                  <rect
                    x="112"
                    y="142"
                    width="136"
                    height="96"
                    rx="14"
                    fill="#FAF7F2"
                    stroke="#14181C"
                    strokeWidth="3.4"
                  />
                  {/* Machine inner dial & studio plate */}
                  <circle cx="145" cy="182" r="14" stroke="#14181C" strokeWidth="2.8" />
                  <path d="M145 182 L153 175" stroke="#2A9D8F" strokeWidth="2.8" strokeLinecap="round" />
                  <rect
                    x="170"
                    y="168"
                    width="62"
                    height="28"
                    rx="6"
                    fill="#14181C"
                  />
                  <text
                    x="201"
                    y="185"
                    textAnchor="middle"
                    fill="#FAF7F2"
                    fontSize="8.5"
                    fontWeight="700"
                    letterSpacing="0.1em"
                    className="font-mono"
                  >
                    {"ANBU'DEN"}
                  </text>
                  {/* Little rivet & warm indicator dot */}
                  <circle cx="182" cy="216" r="4" fill="#D4AF37" stroke="#14181C" strokeWidth="1.8" />
                  <circle cx="201" cy="216" r="4" fill="#2A9D8F" stroke="#14181C" strokeWidth="1.8" />
                  <circle cx="220" cy="216" r="4" fill="#FAF7F2" stroke="#14181C" strokeWidth="1.8" />

                  {/* Turning Hand Crank */}
                  <line x1="248" y1="192" x2="256" y2="192" stroke="#14181C" strokeWidth="4" />
                  <g className="sivam-crank-turn">
                    <line
                      x1="256"
                      y1="192"
                      x2="288"
                      y2="164"
                      stroke="#14181C"
                      strokeWidth="3.6"
                      strokeLinecap="round"
                    />
                    <circle cx="256" cy="192" r="5" fill="#14181C" />
                    <circle
                      cx="289"
                      cy="163"
                      r="7.5"
                      fill="#D4AF37"
                      stroke="#14181C"
                      strokeWidth="2.8"
                    />
                  </g>

                  {/* Bottom Output Slot */}
                  <rect x="148" y="236" width="64" height="8" rx="3" fill="#14181C" />

                  {/* Lively Curling Ink Ribbons Emerging from Bottom */}
                  <path
                    d="M162 244 C152 268 124 274 128 296 C131 312 156 310 158 296"
                    stroke="#14181C"
                    strokeWidth="3"
                    strokeLinecap="round"
                    className="sivam-stroke-draw"
                    style={{ '--dash': 160, '--draw-dur': '650ms', '--draw-delay': '140ms' } as React.CSSProperties}
                  />
                  <path
                    d="M180 244 C178 272 192 284 182 310 C176 324 162 320 166 306"
                    stroke="#2A9D8F"
                    strokeWidth="3"
                    strokeLinecap="round"
                    className="sivam-stroke-draw"
                    style={{ '--dash': 160, '--draw-dur': '650ms', '--draw-delay': '210ms' } as React.CSSProperties}
                  />
                  <path
                    d="M198 244 C208 266 234 276 226 298 C221 312 200 308 202 293"
                    stroke="#14181C"
                    strokeWidth="3"
                    strokeLinecap="round"
                    className="sivam-stroke-draw"
                    style={{ '--dash': 160, '--draw-dur': '650ms', '--draw-delay': '260ms' } as React.CSSProperties}
                  />
                </g>
              )}

              {/* ACT 3A (2.0s - 2.44s): CONVERSATION BUBBLE + TWO CHATTING FIGURES */}
              {act === 'bubble' && (
                <g className="sivam-bubble-inflate">
                  {/* Soft Golden-Teal Inner Glow Behind Bubble */}
                  <ellipse cx="180" cy="212" rx="110" ry="68" fill="#2A9D8F" fillOpacity="0.14" />

                  {/* Big Hand-Drawn Speech Bubble */}
                  <path
                    d="M84 166 C84 134 114 118 180 118 C246 118 276 134 276 166 L276 232 C276 264 246 278 180 278 L142 278 L112 304 L120 276 C96 268 84 252 84 232 Z"
                    fill="#1D3B42"
                    stroke="#14181C"
                    strokeWidth="3.6"
                    strokeLinejoin="round"
                  />
                  {/* Inside Bubble Warm Quote Lines */}
                  <line x1="132" y1="186" x2="228" y2="186" stroke="#E9DCC8" strokeOpacity="0.45" strokeWidth="3.2" strokeLinecap="round" />
                  <line x1="146" y1="206" x2="214" y2="206" stroke="#D4AF37" strokeOpacity="0.7" strokeWidth="3.2" strokeLinecap="round" />

                  {/* Two Minimal Ink Figures Sitting Casually on Top Having a Warm Chat */}
                  {/* Left Figure */}
                  <g className="sivam-chat-buddy-l">
                    <circle cx="148" cy="76" r="10.5" fill="#FAF7F2" stroke="#14181C" strokeWidth="3" />
                    <path
                      d="M140 90 C140 86 156 86 156 90 L158 118 L138 118 Z"
                      fill="#14181C"
                    />
                    {/* Dangling legs over top edge of speech bubble */}
                    <path d="M142 117 L138 134" stroke="#14181C" strokeWidth="3.2" strokeLinecap="round" />
                    <path d="M153 117 L151 135" stroke="#14181C" strokeWidth="3.2" strokeLinecap="round" />
                    {/* Gesturing hand */}
                    <path d="M156 98 Q166 94 170 88" stroke="#14181C" strokeWidth="2.8" strokeLinecap="round" />
                  </g>

                  {/* Right Figure (Companion leaning in warmly) */}
                  <g className="sivam-chat-buddy-r">
                    <circle cx="212" cy="76" r="10.5" fill="#FAF7F2" stroke="#14181C" strokeWidth="3" />
                    <path
                      d="M204 90 C204 86 220 86 220 90 L222 118 L202 118 Z"
                      fill="#2A9D8F"
                      stroke="#14181C"
                      strokeWidth="2.6"
                      strokeLinejoin="round"
                    />
                    {/* Dangling legs over top edge of speech bubble */}
                    <path d="M207 117 L209 135" stroke="#14181C" strokeWidth="3.2" strokeLinecap="round" />
                    <path d="M218 117 L222 134" stroke="#14181C" strokeWidth="3.2" strokeLinecap="round" />
                    {/* Gesturing hand */}
                    <path d="M204 98 Q194 94 190 89" stroke="#14181C" strokeWidth="2.8" strokeLinecap="round" />
                  </g>

                  {/* Gentle Conversation Sparks Between Figures */}
                  <path d="M174 62 L177 54" stroke="#D4AF37" strokeWidth="2.4" strokeLinecap="round" />
                  <path d="M186 62 L183 54" stroke="#2A9D8F" strokeWidth="2.4" strokeLinecap="round" />
                </g>
              )}
            </svg>

            {/* ACT 3B (2.44s - 3.0s): TEMPLE TEAL EXPANSION + SMILING AVATAR + "ANBE — SIVAM" REVEAL */}
            {isTealPhase && (
              <div className="relative w-full h-full flex flex-col items-center justify-center text-center">
                <div
                  className="sivam-spring-pop w-44 h-40 sm:w-48 sm:h-44"
                  style={{
                    transform: revealPopped
                      ? 'translate3d(0, 0, 0) scale3d(1, 1, 1)'
                      : 'translate3d(0, 36px, 0) scale3d(0.56, 0.56, 1)',
                    opacity: revealPopped ? 1 : 0,
                  }}
                >
                  <SivamSmilingAvatarWithWave showWave isReducedMotion={false} />
                </div>

                <div
                  className="sivam-spring-pop mt-4 flex flex-col items-center"
                  style={{
                    transform: revealPopped
                      ? 'translate3d(0, 0, 0)'
                      : 'translate3d(0, 14px, 0)',
                    opacity: revealPopped ? 1 : 0,
                    transitionDelay: '70ms',
                  }}
                >
                  <h1 className="font-display text-3xl sm:text-[34px] font-extrabold tracking-[0.14em] text-[#F8F4EC]">
                    {"ANBU'DEN"}
                  </h1>
                  <div className="mt-2.5 w-10 h-[1.5px] bg-[#D4AF37]/85" />
                  <p className="mt-2.5 text-xs sm:text-sm font-medium tracking-wide text-[#E9DCC8]/85">
                    Your Cozy Best Friend
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Hold Caption Only When App/Backend Is Still Initializing Past Act 2 */}
        {!prefersReduced && act === 'machine' && waitingHold && (
          <p className="mt-1 text-xs sm:text-sm font-medium tracking-wide text-[#14181C]/75 text-center animate-pulse">
            {loadingCaption}
          </p>
        )}
      </main>

      {/* Bottom Right Discreet Skip Button */}
      <footer className="relative z-10 w-full flex items-center justify-end min-h-[44px]">
        <button
          type="button"
          onClick={finishSplash}
          className={`min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold tracking-wide transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
            isTealPhase
              ? 'text-[#E9DCC8]/80 hover:text-[#F8F4EC] focus-visible:ring-[#D4AF37] focus-visible:ring-offset-[#1D3B42]'
              : 'text-[#14181C]/68 hover:text-[#14181C] focus-visible:ring-[#2A9D8F] focus-visible:ring-offset-[#FAF7F2]'
          }`}
        >
          Skip
        </button>
      </footer>
    </div>
  );
};
