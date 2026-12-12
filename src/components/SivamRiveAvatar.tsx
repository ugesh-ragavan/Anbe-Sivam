import React, { useEffect, useRef, useState } from 'react';
import { Rive, type StateMachineInput } from '@rive-app/canvas';
import type { AssistantState, AvatarAnimationState, AvatarEmoteEvent, AvatarEmotion } from '../types';
import {
  createSivamStateMachineRuntime,
  resolveCompanionAnimationState,
  resolveMoodFromEmotion,
  SIVAM_MOOD_META,
  SIVAM_STATE_MACHINE_NAME,
  stepSivamStateMachine,
  type SivamMoodMode,
  type SivamStateMachineInputs,
} from '../avatarRive/sivamStateMachine';
import { paintSivam2D, paintSivamCurly2D, type Sivam2DVariant } from './sivam2dCharacter';
import {
  AVATAR_EMOTE_DURATIONS_MS,
  computeAvatarEmoteMotion,
  paintAvatarEmoteOverlay,
} from './avatarEmotes';

export { resolveCompanionAnimationState as resolveAvatarAnimationState };

export interface SivamRiveAvatarProps {
  state: AssistantState;
  animationState?: AvatarAnimationState;
  statusDetail?: string;
  emotion?: AvatarEmotion;
  moodMode?: SivamMoodMode | null;
  variant?: Sivam2DVariant;
  micMuted?: boolean;
  voiceMuted?: boolean;
  reducedMotion?: boolean;
  rivUrl?: string;
  audioLevelRef?: React.MutableRefObject<number>;
  previewTalkNonce?: number;
  activeEmote?: AvatarEmoteEvent | null;
  className?: string;
}

const ANIMATION_LABELS: Record<AvatarAnimationState, string> = {
  idle: 'Ready to chat',
  listening: 'Listening...',
  thinking: 'Thinking...',
  speaking: 'Chatting with you',
  guiding: 'Breathing with you',
  completed: 'Hyping you up!',
  paused: 'Paused',
  loading: 'Thinking...',
  error: 'Ready to chat',
  safety: 'Safety support',
};

export const SivamRiveAvatar: React.FC<SivamRiveAvatarProps> = ({
  state,
  animationState,
  statusDetail = '',
  emotion = 'calm',
  moodMode = null,
  variant = 'wavy',
  micMuted = false,
  voiceMuted = false,
  reducedMotion = false,
  rivUrl = '',
  audioLevelRef,
  previewTalkNonce = 0,
  activeEmote = null,
  className = '',
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pixarCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const riveCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [stageSize, setStageSize] = useState(232);
  const [riveReady, setRiveReady] = useState(false);
  const [riveFailed, setRiveFailed] = useState(false);
  const [breathCue, setBreathCue] = useState<'Inhale' | 'Hold' | 'Exhale' | null>(null);

  // Live pointer gaze target (-100..100) matching Rive's lookX & lookY inputs
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const demoSpeechUntilRef = useRef<number>(0);
  const demoSpeechStartRef = useRef<number>(0);
  const emotePlaybackRef = useRef<{
    type: AvatarEmoteEvent['type'];
    startedAt: number;
    durationMs: number;
  } | null>(null);
  const lastEmoteNonceRef = useRef<number>(0);

  // Rive State Machine input references (active when a custom .riv file is loaded)
  const riveInputsRef = useRef<{
    moodMode?: StateMachineInput;
    isSpeaking?: StateMachineInput;
    mouthOpen?: StateMachineInput;
    lookX?: StateMachineInput;
    lookY?: StateMachineInput;
  }>({});

  const effectiveAnimationState =
    animationState ?? resolveCompanionAnimationState({ assistantState: state });

  const resolvedMood = resolveMoodFromEmotion(emotion, moodMode);
  const effectiveMood: SivamMoodMode =
    effectiveAnimationState === 'safety' ? 1 : resolvedMood;

  const propsRef = useRef({
    state,
    effectiveAnimationState,
    effectiveMood,
    variant,
    micMuted,
    voiceMuted,
    reducedMotion,
    riveReady,
  });
  propsRef.current = {
    state,
    effectiveAnimationState,
    effectiveMood,
    variant,
    micMuted,
    voiceMuted,
    reducedMotion,
    riveReady,
  };

  // Trigger simulated multi-syllable lip-sync animation (3 seconds) when SIVAM responds or Test Lip-Sync is clicked
  useEffect(() => {
    if (previewTalkNonce > 0) {
      const now = performance.now();
      demoSpeechStartRef.current = now;
      demoSpeechUntilRef.current = now + 3000;
    }
  }, [previewTalkNonce]);

  // Start timed 60fps emote playback whenever a new activeEmote event fires
  useEffect(() => {
    if (!activeEmote) {
      emotePlaybackRef.current = null;
      return;
    }
    if (activeEmote.nonce !== lastEmoteNonceRef.current) {
      lastEmoteNonceRef.current = activeEmote.nonce;
      emotePlaybackRef.current = {
        type: activeEmote.type,
        startedAt: performance.now(),
        durationMs: activeEmote.durationMs || AVATAR_EMOTE_DURATIONS_MS[activeEmote.type],
      };
    }
  }, [activeEmote]);

  // Responsive stage sizing so the floating HerbaRAJ-style avatar fills hero stages cleanly without clipping
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const captionReserve = 28;
      const maxDim = Math.floor(Math.min(rect.width - 16, rect.height - captionReserve));
      const clamped = Math.max(148, Math.min(410, maxDim));
      setStageSize(clamped);
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Global cursor / touch gaze tracking -> lookX (-100..100) & lookY (-100..100)
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      const nx = ((e.clientX / vw) * 2 - 1) * 100;
      const ny = ((e.clientY / vh) * 2 - 1) * 100;
      pointerRef.current.x = Math.max(-100, Math.min(100, nx));
      pointerRef.current.y = Math.max(-100, Math.min(100, ny));
    };
    const handlePointerLeave = () => {
      pointerRef.current.x = 0;
      pointerRef.current.y = 0;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerleave', handlePointerLeave, { passive: true });
    window.addEventListener('blur', handlePointerLeave);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('blur', handlePointerLeave);
    };
  }, []);

  // Optional Real @rive-app/canvas Runtime Loader (when user supplies a .riv URL or local file)
  useEffect(() => {
    const trimmed = (rivUrl || '').trim();
    riveInputsRef.current = {};
    setRiveReady(false);
    setRiveFailed(false);

    if (!trimmed) return;
    const canvas = riveCanvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    let riveInstance: Rive | null = null;

    try {
      riveInstance = new Rive({
        src: trimmed,
        canvas,
        autoplay: true,
        stateMachines: SIVAM_STATE_MACHINE_NAME,
        onLoad: () => {
          if (cancelled || !riveInstance) return;
          riveInstance.resizeDrawingSurfaceToCanvas();
          const inputs = riveInstance.stateMachineInputs(SIVAM_STATE_MACHINE_NAME) || [];
          riveInputsRef.current = {
            moodMode: inputs.find((i) => i.name === 'moodMode'),
            isSpeaking: inputs.find((i) => i.name === 'isSpeaking'),
            mouthOpen: inputs.find((i) => i.name === 'mouthOpen'),
            lookX: inputs.find((i) => i.name === 'lookX'),
            lookY: inputs.find((i) => i.name === 'lookY'),
          };
          setRiveReady(true);
        },
        onLoadError: () => {
          if (cancelled) return;
          setRiveReady(false);
          setRiveFailed(true);
        },
      });
    } catch {
      setRiveReady(false);
      setRiveFailed(true);
    }

    return () => {
      cancelled = true;
      riveInputsRef.current = {};
      try {
        riveInstance?.cleanup();
      } catch {
        // ignore cleanup error
      }
    };
  }, [rivUrl]);

  // Unified 60fps State Machine & Layered 2.5D Pixar Canvas Loop (also feeds live @rive-app/canvas inputs!)
  useEffect(() => {
    const rt = createSivamStateMachineRuntime();
    let rafId = 0;
    let lastTs = performance.now();
    let lastCue: 'Inhale' | 'Hold' | 'Exhale' | null = null;

    const systemPrefersReduced = () =>
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const {
        state: liveState,
        effectiveAnimationState: animState,
        effectiveMood: curMood,
        micMuted: isMicMuted,
        voiceMuted: isVoiceMuted,
        reducedMotion: userReduced,
        riveReady: isRiveActive,
      } = propsRef.current;

      const isReduced = Boolean(userReduced || systemPrefersReduced());
      const isPaused = animState === 'paused';

      // Determine live lip-sync vocal amplitude (0..100) from audioLevelRef or Test Lip-Sync demo
      const inDemoSpeech = now < demoSpeechUntilRef.current && !isPaused;
      const liveSpeaking =
        (liveState === 'speaking' || animState === 'speaking') && !isVoiceMuted && !isPaused;
      const isSpeaking = liveSpeaking || inDemoSpeech;

      let mouthOpen = 0;
      if (inDemoSpeech) {
        const elapsedSec = (now - demoSpeechStartRef.current) / 1000;
        // Expressive multi-syllable vowel cadence (Rest -> Wide_E -> Open_A -> Round_O)
        const env = Math.sin(Math.min(1, elapsedSec / 0.14) * (Math.PI / 2)) *
          Math.min(1, Math.max(0, (demoSpeechUntilRef.current - now) / 220));
        const syll =
          0.5 +
          0.35 * Math.sin(elapsedSec * 12.5) +
          0.22 * Math.sin(elapsedSec * 7.2 + 0.9) +
          0.16 * Math.cos(elapsedSec * 18.4);
        mouthOpen = Math.max(0, Math.min(100, syll * 92 * env));
      } else if (liveSpeaking) {
        const raw = audioLevelRef?.current ?? 0;
        if (raw > 0.025) {
          mouthOpen = Math.min(100, raw * 118);
        } else {
          // Gentle natural fallback speech modulation while TTS is active without PCM samples
          mouthOpen =
            (0.42 + 0.34 * Math.sin(now * 0.012) + 0.2 * Math.cos(now * 0.019)) * 74;
        }
      }

      const inputs: SivamStateMachineInputs = {
        moodMode: curMood,
        isSpeaking,
        mouthOpen,
        lookX: isPaused ? 0 : pointerRef.current.x,
        lookY: isPaused ? 0 : pointerRef.current.y,
      };

      // Feed real @rive-app/canvas State Machine inputs whenever a custom .riv is active
      if (isRiveActive) {
        const ri = riveInputsRef.current;
        if (ri.moodMode) ri.moodMode.value = inputs.moodMode;
        if (ri.isSpeaking) ri.isSpeaking.value = inputs.isSpeaking;
        if (ri.mouthOpen) ri.mouthOpen.value = inputs.mouthOpen;
        if (ri.lookX) ri.lookX.value = inputs.lookX;
        if (ri.lookY) ri.lookY.value = inputs.lookY;
      }

      // Always step the SivamCompanionSM solver (drives built-in 2.5D Pixar rig + guiding breath cue)
      const pose = stepSivamStateMachine({
        rt,
        dt,
        inputs,
        animationState: animState,
        reducedMotion: isReduced,
        micMuted: Boolean(isMicMuted || liveState === 'muted'),
      });

      if (pose.breathPhaseLabel !== lastCue) {
        lastCue = pose.breathPhaseLabel;
        setBreathCue(lastCue);
      }

      // Draw HerbaRAJ-style transparent floating 2D character (driven by SivamCompanionSM inputs) when no .riv file is active
      if (!isRiveActive) {
        const canvas = pixarCanvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            const cssW = canvas.clientWidth || 228;
            const cssH = canvas.clientHeight || 228;
            const targetW = Math.round(cssW * dpr);
            const targetH = Math.round(cssH * dpr);
            if (canvas.width !== targetW || canvas.height !== targetH) {
              canvas.width = targetW;
              canvas.height = targetH;
            }
            ctx.save();
            ctx.scale(dpr, dpr);
            ctx.clearRect(0, 0, cssW, cssH);

            const cx = cssW * 0.5;
            const cy = cssH * 0.51;
            const r = Math.min(cssW, cssH) * 0.37;
            const mouth01 = Math.max(0, Math.min(1, inputs.mouthOpen / 100));
            const glow01 = isSpeaking ? Math.max(0.28, mouth01) : liveState === 'listening' ? 0.22 : 0.1;
            const tSec = now / 1000;

            // 1. Soft Coastal Calm HerbaRAJ Radial Aura Halo (completely transparent edge, zero solid disc!)
            const haloR = r * (1.36 + 0.12 * glow01);
            const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, haloR);
            const innerA = isSpeaking || liveState === 'listening' ? 0.22 + glow01 * 0.14 : 0.13;
            halo.addColorStop(
              0,
              curMood === 1
                ? `rgba(224, 152, 128, ${innerA.toFixed(3)})`
                : `rgba(233, 220, 200, ${innerA.toFixed(3)})`
            );
            halo.addColorStop(0.55, 'rgba(185, 208, 206, 0.16)');
            halo.addColorStop(1, 'rgba(35, 70, 83, 0)');
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
            ctx.fill();

            // 2. Signature HerbaRAJ Delicate Concentric Rings & Rotating Coastal Arcs
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, cy, r * 1.13, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(185, 208, 206, 0.30)';
            ctx.lineWidth = 1.4;
            ctx.stroke();

            const outerR = r * 1.22;
            ctx.beginPath();
            ctx.setLineDash([5, 5]);
            ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(233, 220, 200, 0.34)';
            ctx.lineWidth = 1.3;
            ctx.stroke();
            ctx.setLineDash([]);

            const spinSpeed = isReduced || isPaused ? 0 : liveState === 'thinking' || liveState === 'working' ? 38 : 14;
            const startRad = (((tSec * spinSpeed) % 360) * Math.PI) / 180;
            const ringGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
            ringGrad.addColorStop(0, '#F8F4EC');
            ringGrad.addColorStop(0.45, '#E9DCC8');
            ringGrad.addColorStop(0.8, '#B9D0CE');
            ringGrad.addColorStop(1, '#477C83');
            ctx.strokeStyle = ringGrad;
            ctx.lineWidth = 2.4;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.arc(cx, cy, outerR, -startRad - 1.4, -startRad);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(cx, cy, outerR, -startRad + Math.PI - 0.85, -startRad + Math.PI);
            ctx.stroke();

            if (liveState !== 'idle' && !isPaused) {
              ctx.beginPath();
              ctx.arc(
                cx + Math.cos(-startRad) * outerR,
                cy + Math.sin(-startRad) * outerR,
                3.8,
                0,
                Math.PI * 2
              );
              ctx.fillStyle = '#E9DCC8';
              ctx.fill();
            }

            // Subtle floating coastal leaf & dewdrop micro-accents (classic HerbaRAJ touch)
            const lx = cx + r * 1.12;
            const ly = cy - r * 0.56 + (isReduced || isPaused ? 0 : Math.cos(tSec * 1.2) * 2.2);
            ctx.beginPath();
            ctx.moveTo(lx - 4.5, ly + 4.5);
            ctx.quadraticCurveTo(lx - 5.5, ly - 4.5, lx + 5.5, ly - 4.5);
            ctx.quadraticCurveTo(lx + 4.5, ly + 5.5, lx - 4.5, ly + 4.5);
            ctx.closePath();
            ctx.fillStyle = 'rgba(233, 220, 200, 0.20)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(233, 220, 200, 0.68)';
            ctx.lineWidth = 1.15;
            ctx.stroke();

            const dx = cx - r * 1.12;
            const dy = cy - r * 0.54 + (isReduced || isPaused ? 0 : Math.sin(tSec * 1.3) * 2.2);
            ctx.beginPath();
            ctx.moveTo(dx, dy - 5.5);
            ctx.quadraticCurveTo(dx + 4.5, dy + 2, dx, dy + 4.5);
            ctx.quadraticCurveTo(dx - 4.5, dy + 2, dx, dy - 5.5);
            ctx.closePath();
            ctx.fillStyle = 'rgba(185, 208, 206, 0.18)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(185, 208, 206, 0.66)';
            ctx.lineWidth = 1.15;
            ctx.stroke();
            ctx.restore();

            // 3. Background-Free Floating 2D Character (Wavy or Curly variant) with Expressive Emote Motion
            const curEmote = emotePlaybackRef.current;
            let activeEmoteType: AvatarEmoteEvent['type'] | null = null;
            let emoteProgress = 0;
            if (curEmote && !isPaused) {
              const p = (now - curEmote.startedAt) / curEmote.durationMs;
              if (p >= 0 && p < 1) {
                activeEmoteType = curEmote.type;
                emoteProgress = p;
              } else if (p >= 1) {
                emotePlaybackRef.current = null;
              }
            }

            const motion = computeAvatarEmoteMotion(
              activeEmoteType,
              emoteProgress,
              tSec,
              isReduced || isPaused
            );

            const effectiveEmoteEmotion: AvatarEmotion =
              activeEmoteType === 'dance'
                ? 'dance'
                : activeEmoteType === 'cheer' || activeEmoteType === 'high_five'
                ? 'excited'
                : activeEmoteType === 'thumbs_up'
                ? 'happy'
                : activeEmoteType === 'heart' || activeEmoteType === 'flying_kiss'
                ? 'caring'
                : emotion;

            const paintFn = propsRef.current.variant === 'curly' ? paintSivamCurly2D : paintSivam2D;
            ctx.save();
            ctx.translate(cx + motion.dx * r, cy + motion.dy * r);
            if (motion.rotRad !== 0) ctx.rotate(motion.rotRad);
            if (motion.scaleX !== 1 || motion.scaleY !== 1) {
              ctx.scale(motion.scaleX, motion.scaleY);
            }
            paintFn(
              ctx,
              0,
              0,
              r,
              '#E9DCC8',
              {
                t: tSec,
                glow: glow01,
                mouth: mouth01,
                wide: Math.sin(now * 0.012) * 0.45 * mouth01 + pose.visemes.wideE * 0.35,
                blink: pose.blink,
                gazeX: pose.gazeX,
                gazeY: pose.gazeY,
                bob: pose.breath * 0.016,
                earCover: Math.max(pose.micMutedCover, isMicMuted ? 1 : 0),
              },
              effectiveEmoteEmotion,
              curMood,
              isSpeaking,
              Boolean(isVoiceMuted),
              isReduced || isPaused
            );
            ctx.restore();

            // 4. Expressive Vector Emote Hand & Particle Overlay (thumbs_up, high_five, cheer, dance, flying_kiss, heart)
            if (activeEmoteType) {
              paintAvatarEmoteOverlay(
                ctx,
                cx + motion.dx * r * 0.5,
                cy + motion.dy * r * 0.5,
                r,
                activeEmoteType,
                emoteProgress,
                tSec,
                isReduced || isPaused
              );
            }
            ctx.restore();
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [audioLevelRef]);

  const moodMeta = SIVAM_MOOD_META[effectiveMood];
  const innerCanvasSize = Math.round(stageSize * 0.84);

  const hudThemeByMood: Record<
    SivamMoodMode,
    {
      outerBorder: string;
      innerBorder: string;
      innerTop: string;
      glow: string;
      outerSpeed: string;
      innerSpeed: string;
    }
  > = {
    0: {
      outerBorder: 'rgba(212, 175, 55, 0.48)',
      innerBorder: 'rgba(42, 157, 143, 0.56)',
      innerTop: '#D4AF37',
      glow: '0 0 38px rgba(42, 157, 143, 0.30)',
      outerSpeed: '28s',
      innerSpeed: '16s',
    },
    1: {
      outerBorder: 'rgba(224, 122, 95, 0.52)',
      innerBorder: 'rgba(224, 122, 95, 0.48)',
      innerTop: '#F0C75E',
      glow: '0 0 42px rgba(224, 122, 95, 0.34)',
      outerSpeed: '36s',
      innerSpeed: '22s',
    },
    2: {
      outerBorder: 'rgba(212, 175, 55, 0.68)',
      innerBorder: 'rgba(42, 157, 143, 0.68)',
      innerTop: '#F6D47A',
      glow: '0 0 44px rgba(212, 175, 55, 0.34)',
      outerSpeed: '19s',
      innerSpeed: '11s',
    },
    3: {
      outerBorder: 'rgba(226, 168, 87, 0.62)',
      innerBorder: 'rgba(212, 175, 55, 0.52)',
      innerTop: '#E07A5F',
      glow: '0 0 38px rgba(226, 168, 87, 0.30)',
      outerSpeed: '23s',
      innerSpeed: '13s',
    },
  };

  const activeHud =
    effectiveAnimationState === 'safety'
      ? {
          outerBorder: 'rgba(233, 220, 200, 0.45)',
          innerBorder: 'rgba(42, 157, 143, 0.45)',
          innerTop: '#E9DCC8',
          glow: '0 0 34px rgba(42, 157, 143, 0.24)',
          outerSpeed: '40s',
          innerSpeed: '26s',
        }
      : hudThemeByMood[effectiveMood];

  const captionText =
    effectiveAnimationState === 'guiding' && breathCue
      ? `${breathCue} slowly`
      : statusDetail.trim()
      ? statusDetail.trim()
      : effectiveAnimationState === 'speaking' && effectiveMood === 2
      ? 'Hyping you up'
      : ANIMATION_LABELS[effectiveAnimationState];

  return (
    <div
      ref={stageRef}
      className={`w-full h-full min-h-0 flex flex-col items-center justify-center select-none ${className}`}
    >
      {/* Transparent Borderless HerbaRAJ-Style Stage */}
      <div
        className="relative flex items-center justify-center shrink-0"
        style={{ width: stageSize, height: stageSize }}
      >
        {/* Built-in Transparent Floating 2D Character Canvas (instant zero-lag default & fallback) */}
        <canvas
          ref={pixarCanvasRef}
          className={`w-full h-full block ${riveReady ? 'hidden' : 'block'}`}
          aria-label={`Anbe - SIVAM companion avatar, ${moodMeta.label}, ${effectiveAnimationState}`}
        />

        {/* Real @rive-app/canvas Target (active when custom .riv file loads successfully) */}
        {Boolean(rivUrl?.trim()) && !riveFailed && (
          <div
            className={`relative z-10 rounded-full overflow-hidden flex items-center justify-center ${
              riveReady ? 'block' : 'hidden'
            }`}
            style={{
              width: innerCanvasSize,
              height: innerCanvasSize,
              boxShadow: activeHud.glow,
            }}
          >
            <canvas
              ref={riveCanvasRef}
              width={500}
              height={500}
              className="w-full h-full block rounded-full"
              aria-label={`Anbe - SIVAM Rive companion avatar, ${moodMeta.label}`}
            />
          </div>
        )}
      </div>

      {/* Quiet Unboxed Caption (Zero-Pill Typography) */}
      <p className="mt-1 text-[11px] font-medium tracking-wide text-sanctuary-dew/90 text-center truncate max-w-[260px]">
        {captionText}
      </p>
    </div>
  );
};
