import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AvatarAnimationState,
  AvatarEmoteEvent,
  AvatarEmotion,
  HerbaState,
} from '../types';
import {
  resolveCompanionAnimationState,
  type SivamMoodMode,
} from '../avatarRive/sivamStateMachine';

export interface SpideyAvatarProps {
  state: HerbaState;
  animationState?: AvatarAnimationState;
  statusDetail?: string;
  emotion?: AvatarEmotion;
  moodMode?: SivamMoodMode | null;
  micMuted?: boolean;
  voiceMuted?: boolean;
  reducedMotion?: boolean;
  audioLevelRef?: React.MutableRefObject<number>;
  previewTalkNonce?: number;
  activeEmote?: AvatarEmoteEvent | null;
  size?: number;
  responsive?: boolean;
  className?: string;
}

const ANIMATION_LABELS: Record<AvatarAnimationState, string> = {
  idle: 'Ready to chat',
  listening: 'Spider-sense listening...',
  thinking: 'Thinking...',
  speaking: 'Chatting with you',
  guiding: 'Breathing with you',
  completed: 'Web-slinging win!',
  paused: 'Paused',
  loading: 'Thinking...',
  error: 'Ready to chat',
  safety: 'Safety support',
};

const SILHOUETTE_PATH =
  'M200 72 C158 72 136 106 138 152 C139 178 154 205 170 218 L170 229 C155 234 142 238 128 242 C108 248 92 268 88 286 C112 300 132 304 152 305 L164 316 C188 323 212 323 236 316 L248 305 C268 304 288 300 312 286 C308 268 292 248 272 242 C264 239 256 236 248 234 C252 225 256 218 262 218 C272 218 280 226 278 236 C282 239 286 243 288 246 C276 244 260 237 230 229 L230 218 C246 205 261 178 262 152 C264 106 242 72 200 72 Z';

const BOLTS: Array<{
  id: string;
  d: string;
  origin: string;
  delay: string;
}> = [
  {
    id: 'top',
    d: 'M197 30 L189 48 L199 48 L194 65 L209 44 L199 44 L205 30 Z',
    origin: '199px 48px',
    delay: '0s',
  },
  {
    id: 'top-left',
    d: 'M135 52 L139 71 L148 66 L154 84 L152 60 L143 65 L143 52 Z',
    origin: '146px 68px',
    delay: '0.28s',
  },
  {
    id: 'mid-left',
    d: 'M98 106 L114 116 L110 124 L129 131 L113 119 L118 112 L101 101 Z',
    origin: '114px 116px',
    delay: '0.52s',
  },
  {
    id: 'low-left',
    d: 'M105 162 L120 156 L122 164 L136 155 L120 160 L118 152 L102 158 Z',
    origin: '119px 158px',
    delay: '0.16s',
  },
  {
    id: 'top-right',
    d: 'M264 52 L260 71 L251 66 L245 84 L247 60 L256 65 L256 52 Z',
    origin: '253px 68px',
    delay: '0.38s',
  },
  {
    id: 'mid-right',
    d: 'M302 106 L286 116 L290 124 L271 131 L287 119 L282 112 L299 101 Z',
    origin: '286px 116px',
    delay: '0.12s',
  },
  {
    id: 'low-right',
    d: 'M295 162 L280 156 L278 164 L264 155 L280 160 L282 152 L298 158 Z',
    origin: '281px 158px',
    delay: '0.62s',
  },
];

export const SpideyAvatar: React.FC<SpideyAvatarProps> = ({
  state,
  animationState,
  statusDetail = '',
  emotion = 'calm',
  micMuted = false,
  voiceMuted = false,
  reducedMotion = false,
  audioLevelRef,
  previewTalkNonce = 0,
  activeEmote = null,
  size = 320,
  responsive = true,
  className = '',
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const characterGroupRef = useRef<SVGGElement | null>(null);
  const demoSpeechUntilRef = useRef<number>(0);

  const [computedSize, setComputedSize] = useState<number>(size);
  const [gaze, setGaze] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isBlinking, setIsBlinking] = useState(false);
  const [emotePopKey, setEmotePopKey] = useState<number>(0);
  const lastEmoteNonceRef = useRef<number>(0);

  const effectiveAnimationState: AvatarAnimationState =
    animationState ??
    resolveCompanionAnimationState({
      assistantState: state === 'muted' ? 'idle' : state,
    });

  const isListening = effectiveAnimationState === 'listening';
  const isThinking =
    effectiveAnimationState === 'thinking' ||
    effectiveAnimationState === 'loading';
  const isSpeaking =
    effectiveAnimationState === 'speaking' ||
    effectiveAnimationState === 'completed';
  const isExcited =
    emotion === 'excited' || effectiveAnimationState === 'completed';
  const isHappy = emotion === 'happy' || isExcited;
  const isCaring = emotion === 'caring' || effectiveAnimationState === 'safety';

  const systemReduced = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);
  const motionPaused = reducedMotion || systemReduced;

  // Trigger quick demo speak pulse on preview button click in Settings
  useEffect(() => {
    if (previewTalkNonce > 0) {
      demoSpeechUntilRef.current = performance.now() + 1800;
    }
  }, [previewTalkNonce]);

  // Trigger emote pop when activeEmote nonce increments
  useEffect(() => {
    if (
      activeEmote &&
      activeEmote.nonce !== lastEmoteNonceRef.current &&
      !motionPaused
    ) {
      lastEmoteNonceRef.current = activeEmote.nonce;
      setEmotePopKey((k) => k + 1);
    }
  }, [activeEmote, motionPaused]);

  // Responsive stage sizing matching SivamRiveAvatar (compact in Settings preview, generous on Home)
  useEffect(() => {
    if (!responsive) {
      setComputedSize(size);
      return;
    }
    const el = stageRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const captionAllowance = rect.height < 200 ? 18 : 26;
      const raw = Math.min(rect.width - 8, rect.height - captionAllowance);
      const clamped = Math.max(118, Math.min(390, Math.round(raw)));
      setComputedSize(clamped);
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [responsive, size]);

  // Natural blinking loop
  useEffect(() => {
    if (motionPaused) {
      setIsBlinking(false);
      return;
    }
    let timeoutId: number;
    let blinkOffId: number;
    const schedule = () => {
      const delay = 2800 + Math.random() * 2600;
      timeoutId = window.setTimeout(() => {
        setIsBlinking(true);
        blinkOffId = window.setTimeout(() => {
          setIsBlinking(false);
          schedule();
        }, 120);
      }, delay);
    };
    schedule();
    return () => {
      window.clearTimeout(timeoutId);
      window.clearTimeout(blinkOffId);
    };
  }, [motionPaused]);

  // Subtle pointer gaze tracking on the lenses
  useEffect(() => {
    if (motionPaused) {
      setGaze({ x: 0, y: 0 });
      return;
    }
    const handleMove = (e: PointerEvent) => {
      const el = stageRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 260));
      const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 240));
      setGaze({ x: dx * 3.2, y: dy * 2.2 });
    };
    const handleLeave = () => setGaze({ x: 0, y: 0 });
    window.addEventListener('pointermove', handleMove, { passive: true });
    document.addEventListener('pointerleave', handleLeave);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      document.removeEventListener('pointerleave', handleLeave);
    };
  }, [motionPaused]);

  // Audio-reactive gentle breathing / speaking bounce via direct SVG transform
  useEffect(() => {
    const group = characterGroupRef.current;
    if (!group || motionPaused) {
      if (group) group.style.transform = '';
      return;
    }
    let rafId = 0;
    let smoothedLevel = 0;
    const tick = (now: number) => {
      const demoActive = now < demoSpeechUntilRef.current;
      const targetLevel = demoActive
        ? 0.45 + 0.35 * Math.abs(Math.sin(now * 0.015))
        : isSpeaking
        ? Math.max(
            audioLevelRef?.current ?? 0,
            0.2 + 0.16 * Math.abs(Math.sin(now * 0.012))
          )
        : isListening
        ? (audioLevelRef?.current ?? 0) * 0.8
        : 0;
      smoothedLevel += (targetLevel - smoothedLevel) * 0.18;
      const scale = 1 + smoothedLevel * 0.038;
      const liftY = -smoothedLevel * 3.2;
      group.style.transformOrigin = '200px 215px';
      group.style.transform = `translate3d(0, ${liftY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (group) group.style.transform = '';
    };
  }, [audioLevelRef, isListening, isSpeaking, motionPaused]);

  // Lens vertical scale & expressiveness per state
  const lensScaleY = isBlinking
    ? 0.1
    : isThinking
    ? 0.72
    : isCaring
    ? 0.84
    : isExcited || isListening
    ? 1.08
    : 1;

  const lensTilt = isThinking
    ? 7
    : isHappy && !isExcited
    ? -4
    : isCaring
    ? -6
    : 0;

  // Dynamic orbit / spider-sense speeds
  const orbitSpeed = isSpeaking || isExcited
    ? '11s'
    : isListening || isThinking
    ? '15s'
    : micMuted
    ? '42s'
    : '22s';

  const senseSpeed = isExcited || isListening
    ? '0.78s'
    : isSpeaking || isThinking
    ? '1.05s'
    : '1.8s';

  const showActiveSense =
    !motionPaused &&
    (isListening || isThinking || isSpeaking || isExcited || effectiveAnimationState === 'safety');

  const captionText = statusDetail.trim()
    ? statusDetail.trim()
    : micMuted && effectiveAnimationState === 'idle'
    ? 'Mic muted'
    : ANIMATION_LABELS[effectiveAnimationState];

  const isCompact = computedSize < 165;

  return (
    <div
      ref={stageRef}
      className={`w-full h-full min-h-0 flex flex-col items-center justify-center select-none ${className}`}
    >
      <div
        className="relative flex items-center justify-center shrink-0"
        style={{ width: computedSize, height: computedSize }}
      >
        <svg
          viewBox="0 0 400 400"
          className="w-full h-full overflow-visible"
          role="img"
          aria-label={`Spidey Comic companion avatar, ${captionText}`}
          style={
            {
              '--spidey-orbit-speed': orbitSpeed,
              '--spidey-sense-speed': senseSpeed,
            } as React.CSSProperties
          }
        >
          <defs>
            <radialGradient id="spideyStageGlow" cx="50%" cy="50%" r="50%">
              <stop
                offset="0%"
                stopColor={isExcited ? '#FF4655' : '#D91C2B'}
                stopOpacity={isSpeaking || isListening ? '0.36' : '0.24'}
              />
              <stop offset="56%" stopColor="#6E0F1B" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#120407" stopOpacity="0" />
            </radialGradient>

            <radialGradient id="spideyMaskRed" cx="42%" cy="30%" r="72%">
              <stop offset="0%" stopColor="#FF3B47" />
              <stop offset="55%" stopColor="#DE1A28" />
              <stop offset="100%" stopColor="#8E0E18" />
            </radialGradient>

            <linearGradient id="spideySuitBody" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#EA2433" />
              <stop offset="65%" stopColor="#B8121F" />
              <stop offset="100%" stopColor="#770913" />
            </linearGradient>

            <linearGradient id="spideyJacket" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2A6CA3" />
              <stop offset="52%" stopColor="#18436A" />
              <stop offset="100%" stopColor="#0C1F34" />
            </linearGradient>

            <radialGradient id="spideyLens" cx="38%" cy="35%" r="72%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="68%" stopColor="#F1F4FA" />
              <stop offset="100%" stopColor="#CBD5E6" />
            </radialGradient>

            <linearGradient id="spideySenseGold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFF080" />
              <stop offset="55%" stopColor="#FFD13B" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>

            <linearGradient id="spideyArcRed" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFB0B5" stopOpacity="0.95" />
              <stop offset="40%" stopColor="#FF2E3D" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#8E0E18" stopOpacity="0.25" />
            </linearGradient>

            <clipPath id="spideyHeadClip">
              <path d="M200 84 C162 84 148 112 149 152 C150 183 170 207 200 218 C230 207 250 183 251 152 C252 112 238 84 200 84 Z" />
            </clipPath>

            <clipPath id="spideyNeckClip">
              <path d="M180 207 L220 207 L222 246 L178 246 Z" />
            </clipPath>

            <clipPath id="spideyChestClip">
              <path d="M170 236 L230 236 L246 308 Q200 322 154 308 Z" />
            </clipPath>

            <filter id="spideyDieCutShadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="8" stdDeviation="8" floodColor="#000000" floodOpacity="0.58" />
            </filter>

            <filter id="spideySenseGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Soft ambient crimson spotlight */}
          <circle cx="200" cy="200" r="176" fill="url(#spideyStageGlow)" />

          {/* Subtle crosshair ticks matching comic HUD stage */}
          <g stroke="#FF4D5E" strokeOpacity="0.16" strokeWidth="1">
            <line x1="200" y1="16" x2="200" y2="34" />
            <line x1="200" y1="366" x2="200" y2="384" />
            <line x1="16" y1="200" x2="34" y2="200" />
            <line x1="366" y1="200" x2="384" y2="200" />
          </g>

          {/* Outer subtle dashed orbit ring */}
          <g className={motionPaused ? '' : 'spidey-orbit-reverse'}>
            <circle
              cx="200"
              cy="200"
              r="168"
              fill="none"
              stroke={micMuted ? '#A37076' : '#FF5A68'}
              strokeOpacity={micMuted ? '0.26' : '0.34'}
              strokeWidth="1.2"
              strokeDasharray="6 8"
            />
          </g>

          {/* Main crimson orbital ring + red orb node */}
          <g className={motionPaused ? '' : 'spidey-orbit'}>
            <circle
              cx="200"
              cy="200"
              r="152"
              fill="none"
              stroke="url(#spideyArcRed)"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeDasharray="340 620"
              transform="rotate(-38 200 200)"
            />
            <circle
              cx="200"
              cy="200"
              r="152"
              fill="none"
              stroke="#E62B3A"
              strokeOpacity="0.32"
              strokeWidth="1.2"
              strokeDasharray="190 770"
              transform="rotate(140 200 200)"
            />
            {/* Orbiting crimson node with crisp white ring */}
            <circle cx="308" cy="92" r="5.5" fill="#E62B3A" stroke="#FFFFFF" strokeWidth="1.8" />
          </g>

          {/* Golden 4-point comic spark star */}
          <path
            d="M318 109 L320.6 115.4 L327 118 L320.6 120.6 L318 127 L315.4 120.6 L309 118 L315.4 115.4 Z"
            fill="#FFD13B"
            className={motionPaused ? '' : 'spidey-spark-twinkle'}
          />

          {/* Main animated floating / emote wrapper */}
          <g
            key={emotePopKey}
            className={
              motionPaused
                ? ''
                : emotePopKey > 0
                ? 'spidey-emote-pop'
                : 'spidey-float'
            }
          >
            {/* Yellow Spider-Sense Lightning Bolts (from reference image 2) */}
            <g filter="url(#spideySenseGlow)">
              {BOLTS.map((bolt) => (
                <path
                  key={bolt.id}
                  d={bolt.d}
                  fill="url(#spideySenseGold)"
                  stroke="#5A1C08"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                  className={showActiveSense ? 'spidey-sense-zap' : ''}
                  style={{
                    transformOrigin: bolt.origin,
                    animationDelay: bolt.delay,
                    opacity: showActiveSense ? undefined : isCaring ? 0.28 : 0.42,
                  }}
                />
              ))}
            </g>

            {/* Audio-reactive Spidey bust group */}
            <g ref={characterGroupRef}>
              {/* Die-cut white sticker border matching attached comic UI mockup */}
              <g filter="url(#spideyDieCutShadow)">
                <path
                  d={SILHOUETTE_PATH}
                  fill="#FFFFFF"
                  stroke="#FFFFFF"
                  strokeWidth="11"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </g>

              {/* Dark comic ink outer silhouette */}
              <path
                d={SILHOUETTE_PATH}
                fill="#0D0B10"
                stroke="#0D0B10"
                strokeWidth="3.5"
                strokeLinejoin="round"
              />

              {/* Red Neck */}
              <path
                d="M180 207 L220 207 L222 246 L178 246 Z"
                fill="url(#spideySuitBody)"
                stroke="#0D0B10"
                strokeWidth="2.5"
              />
              <g
                clipPath="url(#spideyNeckClip)"
                stroke="#0D0B10"
                strokeWidth="1.4"
                fill="none"
              >
                <line x1="191" y1="205" x2="189" y2="246" />
                <line x1="200" y1="205" x2="200" y2="246" />
                <line x1="209" y1="205" x2="211" y2="246" />
                <path d="M177 219 Q200 225 223 219" />
                <path d="M177 232 Q200 238 223 232" />
              </g>

              {/* Red Center Chest Suit */}
              <path
                d="M170 236 L230 236 L246 308 Q200 322 154 308 Z"
                fill="url(#spideySuitBody)"
                stroke="#0D0B10"
                strokeWidth="2.5"
              />
              <g
                clipPath="url(#spideyChestClip)"
                stroke="#0D0B10"
                strokeWidth="1.35"
                fill="none"
              >
                <path d="M200 232 L200 318" />
                <path d="M190 234 L168 314" />
                <path d="M210 234 L232 314" />
                <path d="M168 254 Q200 264 232 254" />
                <path d="M160 274 Q200 286 240 274" />
                <path d="M154 294 Q200 306 246 294" />
              </g>

              {/* Black Comic Chest Spider Emblem */}
              <g transform="translate(200 282)" fill="#0B090D" stroke="#0B090D" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                {/* Abdomen + cephalothorax */}
                <ellipse cx="0" cy="8" rx="4.2" ry="7.2" />
                <ellipse cx="0" cy="-2.2" rx="3.1" ry="3.6" />
                {/* Upper legs */}
                <path d="M-2.5 -4 L-9 -12 L-11.5 -20" fill="none" />
                <path d="M2.5 -4 L9 -12 L11.5 -20" fill="none" />
                <path d="M-3 -1.5 L-11.5 -7 L-15.5 -14" fill="none" />
                <path d="M3 -1.5 L11.5 -7 L15.5 -14" fill="none" />
                {/* Lower legs */}
                <path d="M-3 2 L-12.5 5 L-14.5 16" fill="none" />
                <path d="M3 2 L12.5 5 L14.5 16" fill="none" />
                <path d="M-2.5 6.5 L-9.5 12 L-10 22" fill="none" />
                <path d="M2.5 6.5 L9.5 12 L10 22" fill="none" />
              </g>

              {/* Open Blue-Black Comic Jacket (Left Lapel & Shoulder) */}
              <g stroke="#0D0B10" strokeWidth="2.8" strokeLinejoin="round">
                <path
                  d="M178 232 C158 238 138 242 126 246 C106 252 94 268 91 284 C112 296 135 301 162 303 L172 288 L178 232 Z"
                  fill="url(#spideyJacket)"
                />
                {/* Crisp inner dark jacket shadow fold */}
                <path
                  d="M170 236 L158 301 L176 306 L181 236 Z"
                  fill="#0E1A2A"
                  stroke="#0D0B10"
                  strokeWidth="2.4"
                />
                {/* Left shoulder comic blue highlight */}
                <path
                  d="M110 264 C119 255 133 250 148 247"
                  fill="none"
                  stroke="#5CA8E6"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeOpacity="0.65"
                />
                {/* Subtle jacket crease line */}
                <path
                  d="M138 262 Q132 280 130 295"
                  fill="none"
                  stroke="#0A1320"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                {/* Small red cuff/zipper accent */}
                <line
                  x1="176"
                  y1="252"
                  x2="173"
                  y2="294"
                  stroke="#E62B3A"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeOpacity="0.7"
                />
              </g>

              {/* Open Blue-Black Comic Jacket (Right Lapel & Shoulder) */}
              <g stroke="#0D0B10" strokeWidth="2.8" strokeLinejoin="round">
                <path
                  d="M222 232 C242 238 262 242 274 246 C294 252 306 268 309 284 C288 296 265 301 238 303 L228 288 L222 232 Z"
                  fill="url(#spideyJacket)"
                />
                {/* Inner dark jacket lapel */}
                <path
                  d="M230 236 L242 301 L224 306 L219 236 Z"
                  fill="#0E1A2A"
                  stroke="#0D0B10"
                  strokeWidth="2.4"
                />
                {/* Right shoulder comic blue highlight */}
                <path
                  d="M290 264 C281 255 267 250 252 247"
                  fill="none"
                  stroke="#5CA8E6"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeOpacity="0.65"
                />
                <path
                  d="M262 262 Q268 280 270 295"
                  fill="none"
                  stroke="#0A1320"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <line
                  x1="224"
                  y1="252"
                  x2="227"
                  y2="294"
                  stroke="#E62B3A"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeOpacity="0.7"
                />
              </g>

              {/* Masked Head */}
              <path
                d="M200 84 C162 84 148 112 149 152 C150 183 170 207 200 218 C230 207 250 183 251 152 C252 112 238 84 200 84 Z"
                fill="url(#spideyMaskRed)"
                stroke="#0D0B10"
                strokeWidth="3.5"
              />

              {/* Webbing clipped strictly inside head */}
              <g
                clipPath="url(#spideyHeadClip)"
                stroke="#0D0B10"
                strokeWidth="1.65"
                fill="none"
                strokeLinecap="round"
              >
                {/* Radial web lines radiating from nose bridge (200,164) */}
                <line x1="200" y1="164" x2="200" y2="78" />
                <line x1="200" y1="164" x2="176" y2="82" />
                <line x1="200" y1="164" x2="224" y2="82" />
                <line x1="200" y1="164" x2="152" y2="96" />
                <line x1="200" y1="164" x2="248" y2="96" />
                <line x1="200" y1="164" x2="140" y2="128" />
                <line x1="200" y1="164" x2="260" y2="128" />
                <line x1="200" y1="164" x2="140" y2="162" />
                <line x1="200" y1="164" x2="260" y2="162" />
                <line x1="200" y1="164" x2="152" y2="196" />
                <line x1="200" y1="164" x2="248" y2="196" />
                <line x1="200" y1="164" x2="176" y2="216" />
                <line x1="200" y1="164" x2="224" y2="216" />
                <line x1="200" y1="164" x2="200" y2="222" />

                {/* Concentric curved comic web rings */}
                <ellipse cx="200" cy="162" rx="18" ry="16" />
                <ellipse cx="200" cy="158" rx="34" ry="30" />
                <ellipse cx="200" cy="152" rx="50" ry="46" />
                <ellipse cx="200" cy="146" rx="68" ry="62" />
              </g>

              {/* Soft comic cel-shading crescent on right cheek + crisp top-left shine */}
              <path
                d="M233 96 C249 116 250 156 239 182 C233 196 220 207 204 214 C224 202 238 180 241 151 C242 126 238 109 233 96 Z"
                fill="#4D060D"
                fillOpacity="0.28"
                clipPath="url(#spideyHeadClip)"
              />
              <path
                d="M170 104 C178 96 190 92 201 92"
                fill="none"
                stroke="#FF8D95"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeOpacity="0.52"
              />

              {/* Expressive White Comic Lenses with Cursor Gaze + Blink + Emotion Shape */}
              <g
                transform={`translate(${gaze.x.toFixed(2)} ${gaze.y.toFixed(2)})`}
                style={{ transition: 'transform 140ms ease-out' }}
              >
                {/* Left Lens */}
                <g
                  transform={`translate(174 150) rotate(${lensTilt}) scale(1 ${lensScaleY}) translate(-174 -150)`}
                  style={{ transition: 'transform 130ms ease-out' }}
                >
                  <path
                    d="M153 128 C163 132 183 144 191 163 C181 174 166 177 156 170 C150 160 150 142 153 128 Z"
                    fill="#0D0B10"
                    stroke="#0D0B10"
                    strokeWidth="6.5"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M156 134 C165 138 180 147 186 161 C178 169 167 171 159 166 C155 157 154 145 156 134 Z"
                    fill="url(#spideyLens)"
                  />
                  {/* Subtle comic lens grid sheen */}
                  <path
                    d="M160 143 Q168 148 175 157"
                    fill="none"
                    stroke="#CBD5E6"
                    strokeWidth="1.2"
                    strokeOpacity="0.7"
                    strokeLinecap="round"
                  />
                </g>

                {/* Right Lens */}
                <g
                  transform={`translate(226 150) rotate(${-lensTilt}) scale(1 ${lensScaleY}) translate(-226 -150)`}
                  style={{ transition: 'transform 130ms ease-out' }}
                >
                  <path
                    d="M247 128 C237 132 217 144 209 163 C219 174 234 177 244 170 C250 160 250 142 247 128 Z"
                    fill="#0D0B10"
                    stroke="#0D0B10"
                    strokeWidth="6.5"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M244 134 C235 138 220 147 214 161 C222 169 233 171 241 166 C245 157 246 145 244 134 Z"
                    fill="url(#spideyLens)"
                  />
                  <path
                    d="M240 143 Q232 148 225 157"
                    fill="none"
                    stroke="#CBD5E6"
                    strokeWidth="1.2"
                    strokeOpacity="0.7"
                    strokeLinecap="round"
                  />
                </g>
              </g>

              {/* Cute Perched Mini Spider Buddy on Right Shoulder (from reference image 1) */}
              <g className={motionPaused ? '' : 'spidey-spider-bob'}>
                <g
                  transform="translate(263 236)"
                  stroke="#0A0B0F"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {/* Legs */}
                  <path d="M-4 -2 L-13 -8 L-18 2" fill="none" />
                  <path d="M-5 1 L-15 3 L-17 12" fill="none" />
                  <path d="M-3 4 L-11 11 L-10 18" fill="none" />
                  <path d="M4 -2 L13 -8 L18 2" fill="none" />
                  <path d="M5 1 L15 3 L17 12" fill="none" />
                  <path d="M3 4 L11 11 L10 18" fill="none" />
                  {/* Glossy dark navy-black body */}
                  <ellipse cx="0" cy="-2" rx="7.2" ry="6.2" fill="#172235" />
                  <ellipse cx="0" cy="4.5" rx="5.2" ry="4.5" fill="#101827" />
                  {/* Cute white sheen & tiny bright eyes */}
                  <path
                    d="M-3.2 -5.2 Q-1 -6.8 1.8 -5.4"
                    fill="none"
                    stroke="#7FB3E6"
                    strokeWidth="1.3"
                    strokeOpacity="0.85"
                  />
                  <circle cx="-1.9" cy="4.2" r="1" fill="#FFFFFF" stroke="none" />
                  <circle cx="1.9" cy="4.2" r="1" fill="#FFFFFF" stroke="none" />
                </g>
              </g>
            </g>
          </g>

          {/* Subtle muted indicator dot only when mic or voice is muted */}
          {(micMuted || voiceMuted) && (
            <g transform="translate(200 352)">
              <circle
                cx="0"
                cy="0"
                r="10"
                fill="#1D090D"
                stroke={micMuted ? '#E62B3A' : '#E8B838'}
                strokeWidth="1.6"
              />
              {micMuted ? (
                <path
                  d="M-3.5 -3.5 L3.5 3.5 M3.5 -3.5 L-3.5 3.5"
                  stroke="#FF6B78"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />
              ) : (
                <line
                  x1="-4"
                  y1="0"
                  x2="4"
                  y2="0"
                  stroke="#FFD13B"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              )}
            </g>
          )}
        </svg>
      </div>

      {/* Quiet Unboxed Caption (matches SivamRiveAvatar) */}
      <p
        className={`mt-1 font-medium tracking-wide text-sanctuary-dew/90 text-center truncate max-w-[260px] ${
          isCompact ? 'text-[10px]' : 'text-[11px]'
        }`}
      >
        {captionText}
      </p>
    </div>
  );
};
