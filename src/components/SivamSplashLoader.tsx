import React, { useEffect, useRef, useState } from 'react';

export type SplashAct = 'playing' | 'holding' | 'exiting';

export interface SivamSplashLoaderProps {
  /** True once initial auth & workspace data have finished initializing */
  isAppReady: boolean;
  /** Retained for caller compatibility */
  initialStage?: 'portal' | 'box' | 'plunge' | 'ripple' | 'machine';
  /** App-level reduced motion preference (also honors prefers-reduced-motion media query) */
  reducedMotion?: boolean;
  /** Status caption shown only if loading waits past the 4s animation */
  loadingCaption?: string;
  /** Called once the reveal dissolve or Skip finishes */
  onComplete: () => void;
}

const SPLASH_GIF_PATH = '/assets/aistudio/ugiverse_presents_AnbuDen_f99a6369_6b560f16.gif';
const GIF_DURATION_MS = 3950;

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

export const SivamSplashLoader: React.FC<SivamSplashLoaderProps> = ({
  isAppReady,
  reducedMotion = false,
  loadingCaption = 'Waking up Anbu...',
  onComplete,
}) => {
  const prefersReduced = usePrefersReducedMotion(reducedMotion);
  const [playNonce] = useState<number>(() => Date.now());
  const [gifStarted, setGifStarted] = useState<boolean>(false);
  const [act, setAct] = useState<SplashAct>('playing');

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
    }, prefersReduced ? 450 : 340);
  };

  // Reduced motion: calm typographic reveal + crossfade
  useEffect(() => {
    if (!prefersReduced) return;
    if (!isAppReady) {
      setAct('holding');
      return;
    }
    const t = window.setTimeout(() => {
      finishSplash();
    }, 550);
    return () => window.clearTimeout(t);
  }, [prefersReduced, isAppReady]);

  // Safety fallback in case browser blocks/delays GIF onLoad event
  useEffect(() => {
    if (prefersReduced || gifStarted) return;
    const fallbackTimer = window.setTimeout(() => {
      setGifStarted(true);
    }, 900);
    return () => window.clearTimeout(fallbackTimer);
  }, [prefersReduced, gifStarted]);

  // Wait one full 4.0s playthrough once the GIF loads before fading out (or holding if !isAppReady)
  useEffect(() => {
    if (prefersReduced || !gifStarted) return;
    const timer = window.setTimeout(() => {
      if (isAppReadyRef.current) {
        finishSplash();
      } else {
        setAct('holding');
      }
    }, GIF_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [prefersReduced, gifStarted]);

  // Once app finishes initializing after the 4s GIF playthrough, dissolve cleanly
  useEffect(() => {
    if (prefersReduced) return;
    if (act === 'holding' && isAppReady) {
      const t = window.setTimeout(() => {
        finishSplash();
      }, 180);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [prefersReduced, act, isAppReady]);

  const isExiting = act === 'exiting';
  const waitingHold = act === 'holding';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Ugiverse presents Anbu'Den"
      className={`fixed inset-0 z-50 overflow-hidden select-none flex flex-col items-center justify-between bg-[#F1EFE8] ${
        prefersReduced ? 'sivam-splash-reduced-fade' : ''
      }`}
      style={{
        opacity: isExiting ? 0 : 1,
        transform:
          !prefersReduced && isExiting
            ? 'translate3d(0, 0, 0) scale3d(1.012, 1.012, 1)'
            : 'translate3d(0, 0, 0) scale3d(1, 1, 1)',
        transition: prefersReduced
          ? 'opacity 500ms ease'
          : 'opacity 340ms ease-out, transform 340ms ease-out',
        willChange: 'opacity, transform',
      }}
    >
      {/* Top Spacer */}
      <div className="relative z-10 min-h-[24px]" />

      {/* Center Stage */}
      <main className="relative z-10 flex-1 w-full max-w-5xl flex flex-col items-center justify-center px-2 sm:px-6">
        {prefersReduced ? (
          <div className="flex flex-col items-center text-center">
            <p
              className="text-sm sm:text-base text-[#121316]/75 tracking-[0.04em]"
              style={{ fontFamily: 'Georgia, "Noto Serif Tamil", "Times New Roman", serif' }}
            >
              ugiverse presents
            </p>
            <h1
              className="mt-2.5 text-4xl sm:text-6xl font-medium tracking-[-0.015em] text-[#121316]"
              style={{ fontFamily: 'Georgia, "Noto Serif Tamil", "Times New Roman", serif' }}
            >
              {"Anbu'Den"}
            </h1>
            {waitingHold && (
              <p className="mt-4 text-xs sm:text-sm font-medium text-[#121316]/60">
                {loadingCaption}
              </p>
            )}
          </div>
        ) : (
          <div className="relative w-full flex flex-col items-center justify-center">
            <div className="relative w-full max-w-[920px] aspect-[16/9] overflow-hidden">
              <img
                src={`${SPLASH_GIF_PATH}?play=${playNonce}`}
                alt="Ugiverse presents Anbu'Den"
                onLoad={() => setGifStarted(true)}
                onError={() => setGifStarted(true)}
                className="w-full h-full object-contain pointer-events-none select-none"
                style={{
                  maskImage:
                    'radial-gradient(ellipse 84% 82% at 50% 50%, #000 62%, rgba(0, 0, 0, 0.55) 82%, transparent 99%)',
                  WebkitMaskImage:
                    'radial-gradient(ellipse 84% 82% at 50% 50%, #000 62%, rgba(0, 0, 0, 0.55) 82%, transparent 99%)',
                }}
              />
              {/* Seamless 4-edge feathered dissolves matching #F1EFE8 canvas */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[10%]"
                style={{
                  background: 'linear-gradient(to bottom, #F1EFE8 0%, rgba(241, 239, 232, 0.72) 40%, transparent 100%)',
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[12%]"
                style={{
                  background: 'linear-gradient(to top, #F1EFE8 0%, rgba(241, 239, 232, 0.72) 40%, transparent 100%)',
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-[12%]"
                style={{
                  background: 'linear-gradient(to right, #F1EFE8 0%, rgba(241, 239, 232, 0.75) 42%, transparent 100%)',
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-[12%]"
                style={{
                  background: 'linear-gradient(to left, #F1EFE8 0%, rgba(241, 239, 232, 0.75) 42%, transparent 100%)',
                }}
              />
            </div>

            {waitingHold && (
              <p className="mt-2 text-xs sm:text-sm font-medium tracking-wide text-[#121316]/60">
                {loadingCaption}
              </p>
            )}
          </div>
        )}
      </main>

      {/* Bottom Right Discreet Skip Button */}
      <footer className="relative z-10 w-full flex items-center justify-end px-6 py-4 min-h-[44px]">
        <button
          type="button"
          onClick={finishSplash}
          className="min-h-[44px] min-w-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold tracking-wide text-[#121316]/65 hover:text-[#121316] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#234653] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F1EFE8]"
        >
          Skip
        </button>
      </footer>
    </div>
  );
};
