import type { AssistantState, AvatarAnimationState, AvatarEmotion } from '../types';

export const SIVAM_STATE_MACHINE_NAME = 'SivamCompanionSM';

/**
 * Exact moodMode numeric enum matching the SivamCompanionSM Rive State Machine:
 * 0 = Calm / Listening
 * 1 = Mom Comfort
 * 2 = Best Friend Hype
 * 3 = Witty / Sarcastic
 */
export type SivamMoodMode = 0 | 1 | 2 | 3;

export const SIVAM_MOOD_META: Record<
  SivamMoodMode,
  {
    id: SivamMoodMode;
    label: string;
    shortLabel: string;
    auraPrimary: string;
    auraAccent: string;
    statusHint: string;
  }
> = {
  0: {
    id: 0,
    label: 'Listening',
    shortLabel: 'Listening',
    auraPrimary: '#2A9D8F',
    auraAccent: '#D4AF37',
    statusHint: 'Calm & attentive',
  },
  1: {
    id: 1,
    label: 'Mom Comfort',
    shortLabel: 'Mom Comfort',
    auraPrimary: '#D4AF37',
    auraAccent: '#E07A5F',
    statusHint: 'Warm reassurance',
  },
  2: {
    id: 2,
    label: 'Best Friend Hype',
    shortLabel: 'Friend Hype',
    auraPrimary: '#38B2A6',
    auraAccent: '#F0C75E',
    statusHint: 'Upbeat encouragement',
  },
  3: {
    id: 3,
    label: 'Witty / Sarcastic',
    shortLabel: 'Witty',
    auraPrimary: '#477C83',
    auraAccent: '#E2A857',
    statusHint: 'Playful perspective',
  },
};

export interface SivamStateMachineInputs {
  moodMode: SivamMoodMode;
  isSpeaking: boolean;
  /** 0 to 100 driven live by Web Audio amplitude or TTS cadence */
  mouthOpen: number;
  /** -100 to 100 horizontal gaze target */
  lookX: number;
  /** -100 to 100 vertical gaze target */
  lookY: number;
}

export interface VisemeWeights {
  restSmile: number;
  momSoftSmile: number;
  wideE: number;
  openA: number;
  roundO: number;
}

export interface SivamRigPose {
  t: number;
  breath: number; // -1..1 (4s ambient breathing or 4-2-6 guided cycle)
  breathPhaseLabel: 'Inhale' | 'Hold' | 'Exhale' | null;
  shoulderFloat: number; // px multiplier
  hairSway: number; // -1..1 secondary motion
  blink: number; // 0 = open, 1 = closed
  gazeX: number; // -1..1
  gazeY: number; // -1..1
  headTiltRad: number;
  parallaxX: number; // -1..1
  parallaxY: number; // -1..1
  postureLift: number; // -1..1
  browLHeight: number;
  browRHeight: number;
  browLTilt: number; // positive tilts inner brow up (sympathetic)
  browRTilt: number;
  browLArch: number;
  browRArch: number;
  eyeSmile: number; // 0..1 lower eyelid warm lift
  cheekWarmth: number; // 0.3..1
  smirkSkew: number; // -1..1 asymmetric witty smirk
  mouthOpen01: number; // 0..1
  visemes: VisemeWeights;
  lotusGlow: number; // 0.35..1
  auraEnergy: number; // 0..1
  moodMode: SivamMoodMode;
  auraPrimary: string;
  auraAccent: string;
  micMutedCover: number; // 0..1
  safetyStillness: number; // 0..1
}

export interface SivamStateMachineRuntime {
  t: number;
  breathPhase: number;
  blinkTimer: number;
  blinkProgress: number;
  isBlinking: boolean;
  gazeX: number;
  gazeY: number;
  headTiltRad: number;
  hairSway: number;
  hairVel: number;
  postureLift: number;
  browLHeight: number;
  browRHeight: number;
  browLTilt: number;
  browRTilt: number;
  browLArch: number;
  browRArch: number;
  eyeSmile: number;
  cheekWarmth: number;
  smirkSkew: number;
  mouthOpen01: number;
  vowelPhase: number;
  visemeWideE: number;
  visemeOpenA: number;
  visemeRoundO: number;
  visemeMomSmile: number;
  auraEnergy: number;
  micMutedCover: number;
  safetyStillness: number;
}

export function createSivamStateMachineRuntime(): SivamStateMachineRuntime {
  return {
    t: 0,
    breathPhase: 0,
    blinkTimer: 2.8,
    blinkProgress: 0,
    isBlinking: false,
    gazeX: 0,
    gazeY: 0,
    headTiltRad: 0,
    hairSway: 0,
    hairVel: 0,
    postureLift: 0,
    browLHeight: 0,
    browRHeight: 0,
    browLTilt: 0,
    browRTilt: 0,
    browLArch: 0.25,
    browRArch: 0.25,
    eyeSmile: 0.12,
    cheekWarmth: 0.55,
    smirkSkew: 0,
    mouthOpen01: 0,
    vowelPhase: 0,
    visemeWideE: 0,
    visemeOpenA: 0,
    visemeRoundO: 0,
    visemeMomSmile: 0,
    auraEnergy: 0.2,
    micMutedCover: 0,
    safetyStillness: 0,
  };
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * Math.max(0, dt)));
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function resolveMoodFromEmotion(
  emotion: AvatarEmotion,
  overrideMood: SivamMoodMode | null
): SivamMoodMode {
  if (overrideMood !== null) return overrideMood;
  switch (emotion) {
    case 'caring':
      return 1;
    case 'happy':
    case 'excited':
    case 'dance':
      return 2;
    case 'thinking':
      return 3;
    default:
      return 0;
  }
}

export function resolveCompanionAnimationState(params: {
  assistantState: AssistantState;
  paused?: boolean;
  isGuidingExercise?: boolean;
  isLoading?: boolean;
  overrideState?: AvatarAnimationState | null;
}): AvatarAnimationState {
  const { assistantState, paused, isGuidingExercise, isLoading, overrideState } = params;
  if (assistantState === 'crisis') return 'safety';
  if (overrideState) return overrideState;
  if (paused) return 'paused';
  if (isGuidingExercise) return 'guiding';
  if (isLoading) return 'loading';
  switch (assistantState) {
    case 'listening':
      return 'listening';
    case 'thinking':
      return 'thinking';
    case 'working':
      return 'loading';
    case 'speaking':
      return 'speaking';
    case 'completed':
      return 'completed';
    case 'error':
      return 'error';
    default:
      return 'idle';
  }
}

export interface StepStateMachineArgs {
  rt: SivamStateMachineRuntime;
  dt: number;
  inputs: SivamStateMachineInputs;
  animationState: AvatarAnimationState;
  reducedMotion: boolean;
  micMuted: boolean;
}

export function stepSivamStateMachine({
  rt,
  dt,
  inputs,
  animationState,
  reducedMotion,
  micMuted,
}: StepStateMachineArgs): SivamRigPose {
  const isPaused = animationState === 'paused';
  const isSafety = animationState === 'safety';
  const isGuiding = animationState === 'guiding';
  const isThinking = animationState === 'thinking' || animationState === 'loading';
  const isCompleted = animationState === 'completed';
  const isError = animationState === 'error';

  const motionScale = isPaused ? 0 : reducedMotion ? 0.25 : isSafety ? 0.35 : 1;
  const effectiveDt = isPaused ? 0 : Math.min(0.05, Math.max(0.001, dt));
  rt.t += effectiveDt;

  // During safety mode, gently override witty/hype into calm supportive Mom Comfort / Listening warmth
  const effectiveMood: SivamMoodMode = isSafety
    ? 1
    : isCompleted
    ? 2
    : inputs.moodMode;

  // ── Layer 1: Ambient Life (4-second torso breathing or 4-2-6 guided breathing) ──
  let breath = 0;
  let breathPhaseLabel: SivamRigPose['breathPhaseLabel'] = null;
  if (isGuiding && !isPaused) {
    // 12s calming cycle: 4s inhale, 2s hold, 6s exhale
    const cycle = rt.t % 12;
    if (cycle < 4) {
      const p = cycle / 4;
      breath = -Math.cos(p * Math.PI); // -1 -> +1
      breathPhaseLabel = 'Inhale';
    } else if (cycle < 6) {
      breath = 1;
      breathPhaseLabel = 'Hold';
    } else {
      const p = (cycle - 6) / 6;
      breath = Math.cos(p * Math.PI); // +1 -> -1
      breathPhaseLabel = 'Exhale';
    }
  } else {
    // 4-second calm ambient breathing
    breath = Math.sin((rt.t * Math.PI * 2) / 4.0) * motionScale;
  }

  // Natural eye blink every ~3.5 seconds (smooth 170ms curve)
  let blink = 0;
  if (!isPaused) {
    if (!rt.isBlinking) {
      rt.blinkTimer -= effectiveDt;
      if (rt.blinkTimer <= 0) {
        rt.isBlinking = true;
        rt.blinkProgress = 0;
        rt.blinkTimer = 3.1 + Math.random() * 1.1; // ~3.5s average
      }
    } else {
      rt.blinkProgress += effectiveDt / 0.17;
      if (rt.blinkProgress >= 1) {
        rt.isBlinking = false;
        rt.blinkProgress = 0;
      } else {
        // Fast close, soft open
        const p = rt.blinkProgress;
        blink = p < 0.42 ? Math.sin((p / 0.42) * (Math.PI / 2)) : Math.cos(((p - 0.42) / 0.58) * (Math.PI / 2));
      }
    }
  }

  // ── Layer 2: 2D Gaze Tracking (-100..100 -> -1..1) ──
  let targetGazeX = clamp(inputs.lookX / 100, -1, 1) * (reducedMotion ? 0.35 : 1);
  let targetGazeY = clamp(inputs.lookY / 100, -1, 1) * (reducedMotion ? 0.35 : 1);
  if (isThinking) {
    targetGazeX = 0.42 * motionScale;
    targetGazeY = -0.34 * motionScale;
  } else if (isSafety) {
    targetGazeX *= 0.25;
    targetGazeY *= 0.2;
  }
  rt.gazeX = damp(rt.gazeX, targetGazeX, 8.5, effectiveDt || 0.016);
  rt.gazeY = damp(rt.gazeY, targetGazeY, 8.5, effectiveDt || 0.016);

  // ── Layer 3: Emotional Expression Targets (moodMode 0..3) ──
  let targetTiltDeg = rt.gazeX * 2.2;
  let targetPosture = 0;
  let targetBrowLH = 0;
  let targetBrowRH = 0;
  let targetBrowLTilt = 0;
  let targetBrowRTilt = 0;
  let targetBrowLArch = 0.25;
  let targetBrowRArch = 0.25;
  let targetEyeSmile = 0.14;
  let targetCheekWarmth = 0.52;
  let targetSmirk = 0;
  let targetMomSmile = 0;

  if (effectiveMood === 0) {
    // 0: Listening (Calm, gentle attentive smile)
    targetTiltDeg = rt.gazeX * 2.2 + Math.sin(rt.t * 0.65) * 0.9 * motionScale;
    targetBrowLH = 0.08;
    targetBrowRH = 0.08;
    targetBrowLArch = 0.28;
    targetBrowRArch = 0.28;
    targetEyeSmile = 0.18;
    targetCheekWarmth = 0.52;
  } else if (effectiveMood === 1) {
    // 1: Mom Comfort (Softly tilted head, sympathetic warm brows, comforting soft smile)
    targetTiltDeg = 5.4 * (reducedMotion ? 0.45 : 1) + rt.gazeX * 1.4;
    targetPosture = -0.1;
    targetBrowLH = 0.22;
    targetBrowRH = 0.22;
    targetBrowLTilt = 0.55; // inner corners gently raised in empathy
    targetBrowRTilt = 0.55;
    targetBrowLArch = 0.2;
    targetBrowRArch = 0.2;
    targetEyeSmile = 0.34;
    targetCheekWarmth = 0.78;
    targetMomSmile = 1;
  } else if (effectiveMood === 2) {
    // 2: Best Friend Hype (Raised energetic brows, big joyful smile, upright posture)
    targetTiltDeg = -1.6 + rt.gazeX * 2.4 + Math.sin(rt.t * 2.1) * 1.3 * motionScale;
    targetPosture = 0.45 * (reducedMotion ? 0.4 : 1);
    targetBrowLH = 0.52;
    targetBrowRH = 0.52;
    targetBrowLArch = 0.55;
    targetBrowRArch = 0.55;
    targetEyeSmile = 0.58;
    targetCheekWarmth = 0.72;
  } else if (effectiveMood === 3) {
    // 3: Witty / Sarcastic (One eyebrow arched, playful half-smirk, slight head cock)
    targetTiltDeg = -4.6 * (reducedMotion ? 0.45 : 1) + rt.gazeX * 1.8;
    targetPosture = 0.12;
    targetBrowLH = -0.18; // lowered knowing brow
    targetBrowRH = 0.58; // playfully arched right brow
    targetBrowLTilt = -0.25;
    targetBrowRTilt = 0.12;
    targetBrowLArch = 0.12;
    targetBrowRArch = 0.78;
    targetEyeSmile = 0.24;
    targetCheekWarmth = 0.48;
    targetSmirk = 0.82;
  }

  if (isThinking) {
    targetBrowLH += 0.15;
    targetBrowRH += 0.34;
    targetTiltDeg -= 2.2 * motionScale;
  } else if (isError) {
    targetBrowLH = 0.18;
    targetBrowRH = 0.18;
    targetBrowLTilt = 0.32;
    targetBrowRTilt = 0.32;
    targetSmirk = 0;
  }

  const exprLambda = 7.2;
  const stepDt = effectiveDt || 0.016;
  const prevTilt = rt.headTiltRad;
  rt.headTiltRad = damp(rt.headTiltRad, (targetTiltDeg * Math.PI) / 180, 6.2, stepDt);
  rt.postureLift = damp(rt.postureLift, targetPosture, exprLambda, stepDt);
  rt.browLHeight = damp(rt.browLHeight, targetBrowLH, exprLambda, stepDt);
  rt.browRHeight = damp(rt.browRHeight, targetBrowRH, exprLambda, stepDt);
  rt.browLTilt = damp(rt.browLTilt, targetBrowLTilt, exprLambda, stepDt);
  rt.browRTilt = damp(rt.browRTilt, targetBrowRTilt, exprLambda, stepDt);
  rt.browLArch = damp(rt.browLArch, targetBrowLArch, exprLambda, stepDt);
  rt.browRArch = damp(rt.browRArch, targetBrowRArch, exprLambda, stepDt);
  rt.eyeSmile = damp(rt.eyeSmile, targetEyeSmile, exprLambda, stepDt);
  rt.cheekWarmth = damp(rt.cheekWarmth, targetCheekWarmth, 5.0, stepDt);
  rt.smirkSkew = damp(rt.smirkSkew, targetSmirk, exprLambda, stepDt);
  rt.visemeMomSmile = damp(rt.visemeMomSmile, targetMomSmile, 6.5, stepDt);
  rt.micMutedCover = damp(rt.micMutedCover, micMuted ? 1 : 0, 8.0, stepDt);
  rt.safetyStillness = damp(rt.safetyStillness, isSafety ? 1 : 0, 5.5, stepDt);

  // Subtle spring secondary motion for Hair_Front & Hair_Back when head tilts or breathes
  const tiltDelta = rt.headTiltRad - prevTilt;
  const swayTarget = -tiltDelta * 18 + Math.sin(rt.t * 1.45) * 0.25 * motionScale;
  const springForce = (swayTarget - rt.hairSway) * 32 - rt.hairVel * 6.5;
  rt.hairVel += springForce * stepDt;
  rt.hairSway = clamp(rt.hairSway + rt.hairVel * stepDt, -1, 1);

  // ── Layer 4: Real-Time 1D Lip-Sync Viseme Blend (0 -> 100) ──
  const targetOpen01 =
    inputs.isSpeaking && !isPaused ? clamp(inputs.mouthOpen / 100, 0, 1) : 0;
  const mouthLambda = targetOpen01 > rt.mouthOpen01 ? 44 : 32;
  rt.mouthOpen01 = damp(rt.mouthOpen01, targetOpen01, mouthLambda, stepDt);
  if (targetOpen01 === 0 && rt.mouthOpen01 < 0.012) {
    rt.mouthOpen01 = 0;
  }

  if (inputs.isSpeaking && rt.mouthOpen01 > 0.03) {
    rt.vowelPhase += effectiveDt * (6.4 + rt.mouthOpen01 * 4.8);
  }

  const m = rt.mouthOpen01;
  // Smooth 1D blend across Rest_Smile -> Wide_E -> Open_A -> Round_O with organic vowel cadence
  const vowelCycle = 0.5 + 0.5 * Math.sin(rt.vowelPhase);
  const roundWave = 0.5 + 0.5 * Math.cos(rt.vowelPhase * 0.72 + 1.1);

  const rawWideE =
    m > 0.04 ? clamp(1 - Math.abs(m - 0.3) / 0.32, 0, 1) * (0.65 + 0.35 * vowelCycle) : 0;
  const rawOpenA =
    m > 0.12 ? clamp(1 - Math.abs(m - 0.62) / 0.42, 0, 1) * (0.7 + 0.3 * (1 - roundWave * 0.4)) : 0;
  const rawRoundO =
    m > 0.36 ? clamp((m - 0.36) / 0.58, 0, 1) * (0.55 + 0.45 * roundWave) : 0;

  rt.visemeWideE = damp(rt.visemeWideE, rawWideE, 30, stepDt);
  rt.visemeOpenA = damp(rt.visemeOpenA, rawOpenA, 30, stepDt);
  rt.visemeRoundO = damp(rt.visemeRoundO, rawRoundO, 28, stepDt);

  const openSum = rt.visemeWideE + rt.visemeOpenA + rt.visemeRoundO;
  const closedFactor = clamp(1 - m * 2.6, 0, 1);
  const visemes: VisemeWeights = {
    restSmile: closedFactor * (1 - rt.visemeMomSmile),
    momSoftSmile: closedFactor * rt.visemeMomSmile,
    wideE: openSum > 0.001 ? rt.visemeWideE : 0,
    openA: openSum > 0.001 ? rt.visemeOpenA : 0,
    roundO: openSum > 0.001 ? rt.visemeRoundO : 0,
  };

  // Aura & lotus pin golden-amber glow energy
  const targetAura = inputs.isSpeaking
    ? 0.45 + m * 0.55
    : animationState === 'listening'
    ? 0.38 + (0.5 + 0.5 * breath) * 0.2
    : isGuiding
    ? 0.3 + (0.5 + 0.5 * breath) * 0.55
    : 0.22 + (0.5 + 0.5 * breath) * 0.14;
  rt.auraEnergy = damp(rt.auraEnergy, targetAura, 6.5, stepDt);

  const moodMeta = SIVAM_MOOD_META[effectiveMood];
  const lotusGlow = clamp(0.5 + 0.22 * Math.sin(rt.t * 1.9) * motionScale + rt.auraEnergy * 0.28, 0.35, 1);

  return {
    t: rt.t,
    breath,
    breathPhaseLabel,
    shoulderFloat: breath * 0.012 + rt.postureLift * 0.014,
    hairSway: rt.hairSway,
    blink,
    gazeX: rt.gazeX,
    gazeY: rt.gazeY,
    headTiltRad: rt.headTiltRad,
    parallaxX: rt.gazeX,
    parallaxY: rt.gazeY,
    postureLift: rt.postureLift,
    browLHeight: rt.browLHeight,
    browRHeight: rt.browRHeight,
    browLTilt: rt.browLTilt,
    browRTilt: rt.browRTilt,
    browLArch: rt.browLArch,
    browRArch: rt.browRArch,
    eyeSmile: rt.eyeSmile,
    cheekWarmth: rt.cheekWarmth,
    smirkSkew: rt.smirkSkew,
    mouthOpen01: rt.mouthOpen01,
    visemes,
    lotusGlow,
    auraEnergy: rt.auraEnergy,
    moodMode: effectiveMood,
    auraPrimary: isSafety ? '#477C83' : moodMeta.auraPrimary,
    auraAccent: isSafety ? '#E9DCC8' : moodMeta.auraAccent,
    micMutedCover: rt.micMutedCover,
    safetyStillness: rt.safetyStillness,
  };
}

/**
 * Web Audio API vocal-frequency lip-sync binder (100Hz - 3kHz bins)
 * Directly usable to drive SivamCompanionSM's `isSpeaking` and `mouthOpen` (0..100)
 * from any HTMLAudioElement.
 */
export function bindAudioLipSync(
  audioElement: HTMLAudioElement,
  onFrame: (sample: { isSpeaking: boolean; mouthOpen: number }) => void
): () => void {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    return () => {};
  }
  const audioCtx = new AudioCtx();
  const src = audioCtx.createMediaElementSource(audioElement);
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 256;
  src.connect(analyser);
  analyser.connect(audioCtx.destination);

  const data = new Uint8Array(analyser.frequencyBinCount);
  let rafId = 0;
  let active = true;

  const tick = () => {
    if (!active) return;
    if (!audioElement.paused && !audioElement.ended) {
      analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 2; i < 24; i++) sum += data[i];
      const vocalEnergy = sum / 22;
      onFrame({
        isSpeaking: true,
        mouthOpen: Math.min(100, (vocalEnergy / 140) * 100),
      });
    } else {
      onFrame({ isSpeaking: false, mouthOpen: 0 });
    }
    rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);

  return () => {
    active = false;
    cancelAnimationFrame(rafId);
    try {
      src.disconnect();
      analyser.disconnect();
      void audioCtx.close();
    } catch {
      // ignore teardown errors
    }
  };
}
