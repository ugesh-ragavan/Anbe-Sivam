import React, { useEffect, useRef, useState } from 'react';
import type {
  AvatarAnimationState,
  AvatarEmoteEvent,
  AvatarEmotion,
  AvatarStyle,
  HerbaState,
  SivamMoodMode,
  UiThemeId,
} from '../types';
import { SivamRiveAvatar } from './SivamRiveAvatar';
import { SpideyAvatar } from './SpideyAvatar';
import {
  AVATAR_EMOTE_DURATIONS_MS,
  computeAvatarEmoteMotion,
  paintAvatarEmoteOverlay,
} from './avatarEmotes';

const PALETTE = {
  AQUA_TEAL: '#F8F4EC',
  CERULEAN_BLUE: '#B9D0CE',
  SLATE_COBALT: '#477C83',
  INDIGO_VIOLET: '#234653',
  DEEP_PLUM: '#1A3640',
  DARK_SHELL: '#234653',
  ATTN_CORAL: '#C9826B',
  CRISIS_SOFT: '#F2A399',
  CRISIS_DEEP: '#B9382C',
};

const STATE_META: Record<
  HerbaState,
  { label: string; pri: string; acc: string; avState: 'LISTENING' | 'THINKING' | 'PROCESSING' | 'SPEAKING' }
> = {
  idle: { label: 'READY TO CHAT', pri: PALETTE.CERULEAN_BLUE, acc: PALETTE.AQUA_TEAL, avState: 'LISTENING' },
  listening: { label: 'LISTENING...', pri: PALETTE.AQUA_TEAL, acc: PALETTE.CERULEAN_BLUE, avState: 'LISTENING' },
  muted: { label: 'MIC MUTED', pri: PALETTE.ATTN_CORAL, acc: PALETTE.INDIGO_VIOLET, avState: 'LISTENING' },
  thinking: { label: 'THINKING...', pri: PALETTE.CERULEAN_BLUE, acc: PALETTE.INDIGO_VIOLET, avState: 'THINKING' },
  working: { label: 'SAVING...', pri: PALETTE.AQUA_TEAL, acc: PALETTE.SLATE_COBALT, avState: 'PROCESSING' },
  speaking: { label: 'HYPING YOU UP', pri: PALETTE.AQUA_TEAL, acc: PALETTE.CERULEAN_BLUE, avState: 'SPEAKING' },
  crisis: { label: 'SAFETY SUPPORT', pri: PALETTE.CRISIS_SOFT, acc: PALETTE.CRISIS_DEEP, avState: 'LISTENING' },
  completed: { label: 'CELEBRATING!', pri: PALETTE.AQUA_TEAL, acc: PALETTE.CERULEAN_BLUE, avState: 'SPEAKING' },
  error: { label: 'READY TO CHAT', pri: PALETTE.ATTN_CORAL, acc: PALETTE.DEEP_PLUM, avState: 'LISTENING' },
};

export function inferEmotion(text: string): AvatarEmotion {
  const t = (text || '').toLowerCase();
  if (!t) return 'happy';
  if (/\b(yes!!|huge|crushed|crush it|victory|side quest|main-character|main character|high-five|celebrate|nailed|boom|proud|hype)\b/.test(t)) {
    return 'excited';
  }
  if (/\b(grateful|relief|relieved|happy|glad|hopeful|joy|wonderful|progress|win|momentum)\b/.test(t)) {
    return 'happy';
  }
  if (/\b(breathe|inhale|exhale|ground|calm|still|quiet|peace|slowly|gentle|mindful)\b/.test(t)) {
    return 'calm';
  }
  if (/\b(sorry|heavy|hard|tired|overwhelmed|anxious|sad|lonely|hurt|compassion|kind to yourself|take care|hear you|not alone)\b/.test(t)) {
    return 'caring';
  }
  if (/\b(let's explore|curious|notice|reflect|wonder|question)\b/.test(t)) {
    return 'thinking';
  }
  return 'happy';
}

function hexToRgba(hex: string, alpha01: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const a = Math.max(0, Math.min(1, alpha01));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

function rate(dt: number, tau: number): number {
  return 1 - Math.exp(-Math.max(0, dt) / Math.max(1e-4, tau));
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
) {
  const r = Math.min(radius, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draw Qt-style arc mapped onto HTML5 Canvas (Qt angles: 0=3o'clock, CCW positive; Canvas: 0=3o'clock, CW positive) */
function strokeQtArc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  startDeg: number,
  spanDeg: number
) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = Math.max(0.5, w / 2);
  const ry = Math.max(0.5, h / 2);
  const startRad = (-startDeg * Math.PI) / 180;
  const endRad = (-(startDeg + spanDeg) * Math.PI) / 180;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, startRad, endRad, spanDeg > 0);
  ctx.stroke();
  ctx.restore();
}

function fillStrokeQtChord(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  startDeg: number,
  spanDeg: number,
  fill: boolean,
  stroke: boolean
) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = Math.max(0.5, w / 2);
  const ry = Math.max(0.5, h / 2);
  const startRad = (-startDeg * Math.PI) / 180;
  const endRad = (-(startDeg + spanDeg) * Math.PI) / 180;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, startRad, endRad, spanDeg > 0);
  ctx.closePath();
  if (fill) ctx.fill();
  if (stroke) ctx.stroke();
}

export const SivamBrandMark: React.FC<{ size?: number; className?: string }> = ({
  size = 34,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="84 84 344 344"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <circle cx="256" cy="182" r="72" fill="#F7F3E7" />
    <path
      d="M138 290 C198 281 294 273 366 272 C384 272 392 282 392 304 C392 326 384 336 366 336 C294 336 198 326 138 318 C124 316 120 310 120 304 C120 298 124 292 138 290 Z"
      fill="#F7F3E7"
    />
    <path
      d="M146 338 C218 338 314 348 374 356 C388 358 392 364 392 370 C392 376 388 382 374 384 C314 393 218 401 146 402 C128 402 120 392 120 370 C120 348 128 338 146 338 Z"
      fill="#F7F3E7"
    />
  </svg>
);

export const HerbaBrandMark = SivamBrandMark;

export interface HerbaAvatarProps {
  state: HerbaState;
  animationState?: AvatarAnimationState;
  statusDetail?: string;
  style?: AvatarStyle;
  emotion?: AvatarEmotion;
  moodMode?: SivamMoodMode | null;
  micMuted?: boolean;
  voiceMuted?: boolean;
  reducedMotion?: boolean;
  rivUrl?: string;
  glbUrl?: string;
  audioLevelRef?: React.MutableRefObject<number>;
  previewTalkNonce?: number;
  activeEmote?: AvatarEmoteEvent | null;
  size?: number;
  responsive?: boolean;
  uiTheme?: UiThemeId;
  className?: string;
}

interface SimState {
  t: number;
  glow: number;
  mouth: number;
  wide: number;
  blink: number;
  blinkCd: number;
  gazeX: number;
  gazeY: number;
  bob: number;
  danceX: number;
  danceY: number;
  earCover: number;
}

const HerbaAvatar2D: React.FC<HerbaAvatarProps> = ({
  state,
  statusDetail = '',
  style = 'minimal_boy',
  emotion = 'neutral',
  micMuted = false,
  voiceMuted = false,
  audioLevelRef,
  activeEmote = null,
  size = 300,
  responsive = false,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const initialSize = responsive ? Math.min(size, 180) : size;
  const [fittedSize, setFittedSize] = useState<number>(initialSize);
  const renderSizeRef = useRef<number>(initialSize);
  const propsRef = useRef({ state, statusDetail, style, emotion, micMuted, voiceMuted });
  propsRef.current = { state, statusDetail, style, emotion, micMuted, voiceMuted };
  const emotePlaybackRef = useRef<{
    type: AvatarEmoteEvent['type'];
    startedAt: number;
    durationMs: number;
  } | null>(null);
  const lastEmoteNonceRef = useRef<number>(0);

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

  useEffect(() => {
    if (!responsive) {
      renderSizeRef.current = size;
      setFittedSize(size);
      return;
    }
    const el = containerRef.current;
    if (!el) return;
    const compute = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const badgeBand = 32;
      const next = Math.max(
        112,
        Math.min(size, Math.floor(Math.min(rect.width, rect.height - badgeBand)))
      );
      if (next !== renderSizeRef.current) {
        renderSizeRef.current = next;
        setFittedSize(next);
      }
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [responsive, size]);

  const simRef = useRef<SimState>({
    t: 0,
    glow: 0.1,
    mouth: 0,
    wide: 0,
    blink: 0,
    blinkCd: 3.1,
    gazeX: 0,
    gazeY: 0,
    bob: 0,
    danceX: 0,
    danceY: 0,
    earCover: 0,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTs = performance.now();

    const drawEmotionAccents = (
      c: CanvasRenderingContext2D,
      cx: number,
      hy: number,
      r: number,
      priHex: string,
      amp: number,
      emo: AvatarEmotion,
      t: number
    ) => {
      if (emo === 'dance' || emo === 'happy') {
        c.font = `700 ${Math.max(11, Math.round(r * 0.16))}px "Plus Jakarta Sans", sans-serif`;
        c.textAlign = 'center';
        const items: Array<[number, number, string]> = [
          [-0.72, -0.35, '♪'],
          [0.7, -0.44, '♫'],
          [0.66, 0.22, '✦'],
        ];
        items.forEach(([ox, oy, ch], idx) => {
          const dy = Math.sin(t * 5.0 + idx * 1.7) * r * 0.05;
          c.fillStyle = hexToRgba(priHex, (195 + 55 * amp) / 255);
          c.fillText(ch, cx + r * ox, hy + r * oy + dy);
        });
      } else if (emo === 'caring') {
        c.font = `700 ${Math.max(11, Math.round(r * 0.16))}px "Plus Jakarta Sans", sans-serif`;
        c.textAlign = 'center';
        const pulse = 0.6 + 0.4 * Math.sin(t * 3.0);
        c.fillStyle = `rgba(255, 115, 155, ${(180 + 70 * pulse) / 255})`;
        c.fillText('♥', cx + r * 0.64, hy - r * 0.36);
      } else {
        const sparkles: Array<[number, number, number]> = [
          [-0.68, -0.18, 0.09],
          [0.68, -0.34, 0.1],
          [0.62, 0.3, 0.065],
        ];
        sparkles.forEach(([sx, sy, sr], idx) => {
          const tw = 0.55 + 0.45 * Math.sin(t * (emo === 'thinking' ? 3.2 : 1.8) + idx * 2.1);
          const scx = cx + r * sx;
          const scy = hy + r * sy;
          const ss = r * sr * (0.85 + 0.35 * amp);
          c.beginPath();
          c.moveTo(scx, scy - ss);
          c.lineTo(scx + ss * 0.28, scy - ss * 0.28);
          c.lineTo(scx + ss, scy);
          c.lineTo(scx + ss * 0.28, scy + ss * 0.28);
          c.lineTo(scx, scy + ss);
          c.lineTo(scx - ss * 0.28, scy + ss * 0.28);
          c.lineTo(scx - ss, scy);
          c.lineTo(scx - ss * 0.28, scy - ss * 0.28);
          c.closePath();
          c.fillStyle = hexToRgba(priHex, (130 + 120 * tw) / 255);
          c.fill();
        });
      }
    };

    const drawClosedEarsHeadphones = (
      c: CanvasRenderingContext2D,
      cx: number,
      hy: number,
      r: number,
      sw: number,
      cover: number,
      earOffsetX = 0.48,
      earY = 0.06,
      bandTopY = -0.78
    ) => {
      if (cover <= 0.02) return;
      c.save();
      c.globalAlpha = Math.min(1, cover * 1.15);
      const slide = (1 - cover) * r * 0.16;

      // Over-head curved headband
      c.beginPath();
      c.moveTo(cx - r * earOffsetX - slide, hy + r * earY);
      c.quadraticCurveTo(cx - r * (earOffsetX + 0.08), hy + r * bandTopY, cx, hy + r * bandTopY);
      c.quadraticCurveTo(cx + r * (earOffsetX + 0.08), hy + r * bandTopY, cx + r * earOffsetX + slide, hy + r * earY);
      c.strokeStyle = '#0E1218';
      c.lineWidth = sw * 2.3;
      c.lineCap = 'round';
      c.stroke();
      c.strokeStyle = PALETTE.ATTN_CORAL;
      c.lineWidth = sw * 0.85;
      c.stroke();

      // Padded over-ear cups closing both ears
      for (const side of [-1, 1]) {
        const cupCx = cx + side * (r * earOffsetX + slide);
        const cupCy = hy + r * earY;
        const cupW = r * 0.2;
        const cupH = r * 0.34;

        // Soft inner ear cushion pressed tight against ear
        drawRoundedRectPath(
          c,
          cupCx - side * r * 0.04 - cupW * 0.45,
          cupCy - cupH * 0.46,
          cupW * 0.9,
          cupH * 0.92,
          r * 0.08
        );
        c.fillStyle = '#1E2733';
        c.fill();

        // Outer earcup shell
        drawRoundedRectPath(c, cupCx - cupW * 0.5, cupCy - cupH * 0.5, cupW, cupH, r * 0.09);
        c.fillStyle = '#0E1218';
        c.fill();
        c.strokeStyle = PALETTE.ATTN_CORAL;
        c.lineWidth = sw * 0.85;
        c.stroke();

        // Crisp muted-ear slash / X icon on each cup
        const mx = cupCx;
        const my = cupCy;
        const ms = r * 0.042;
        c.strokeStyle = PALETTE.ATTN_CORAL;
        c.lineWidth = sw * 0.72;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(mx - ms, my - ms);
        c.lineTo(mx + ms, my + ms);
        c.moveTo(mx + ms, my - ms);
        c.lineTo(mx - ms, my + ms);
        c.stroke();
      }
      c.restore();
    };

    const paintMinimalBoy = (
      c: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      r: number,
      priHex: string,
      accHex: string,
      sim: SimState,
      emo: AvatarEmotion,
      speaking: boolean,
      earCover: number,
      voiceMuted: boolean
    ) => {
      const amp = sim.glow;
      const thinking = emo === 'thinking';
      const hy = cy - r * 0.1 + sim.bob * r;

      // Subtle inner audio ring
      const ringR = r * (1.06 + 0.09 * amp);
      c.beginPath();
      c.arc(cx, hy + r * 0.12, ringR, 0, Math.PI * 2);
      c.strokeStyle = hexToRgba(priHex, (55 + 115 * amp) / 255);
      c.lineWidth = 1.6;
      c.stroke();

      const ink = '#0E1218';
      const hairCol = '#12161E';
      const skin = '#EEF4F8';
      const skinShadow = '#CEDCE8';
      const rim = hexToRgba(priHex, (185 + 65 * amp) / 255);
      const sw = Math.max(2.0, r * 0.032);

      // Hoodie shoulders
      const neckY = hy + r * 0.56;
      const shY = hy + r * 0.86;
      const botY = hy + r * 1.24;
      c.beginPath();
      c.moveTo(cx - r * 0.78, botY);
      c.quadraticCurveTo(cx - r * 0.76, shY, cx - r * 0.34, neckY + r * 0.06);
      c.lineTo(cx + r * 0.34, neckY + r * 0.06);
      c.quadraticCurveTo(cx + r * 0.76, shY, cx + r * 0.78, botY);
      c.closePath();
      c.fillStyle = '#161C26';
      c.fill();
      c.strokeStyle = rim;
      c.lineWidth = sw * 0.9;
      c.stroke();

      // Neck
      drawRoundedRectPath(c, cx - r * 0.15, hy + r * 0.38, r * 0.3, r * 0.3, r * 0.08);
      c.fillStyle = skinShadow;
      c.fill();
      c.strokeStyle = ink;
      c.lineWidth = sw * 0.85;
      c.stroke();

      // Neck-resting headphones (fade out as Herba puts them over his ears when mic is muted)
      if (earCover < 0.85) {
        c.save();
        c.globalAlpha = Math.max(0, 1 - earCover * 1.35);
        c.lineCap = 'round';
        c.strokeStyle = ink;
        c.lineWidth = sw * 2.1;
        strokeQtArc(c, cx - r * 0.34, neckY + r * 0.02, r * 0.68, r * 0.36, 195, 150);
        c.strokeStyle = rim;
        c.lineWidth = sw * 0.7;
        strokeQtArc(c, cx - r * 0.34, neckY + r * 0.02, r * 0.68, r * 0.36, 195, 150);

        for (const side of [-1, 1]) {
          const cupCx = cx + side * r * 0.3;
          const cupCy = neckY + r * 0.24;
          drawRoundedRectPath(c, cupCx - r * 0.1, cupCy - r * 0.14, r * 0.2, r * 0.28, r * 0.08);
          c.fillStyle = ink;
          c.fill();
          c.strokeStyle = rim;
          c.lineWidth = sw * 0.75;
          c.stroke();

          const ledHex = speaking ? accHex : priHex;
          c.beginPath();
          c.moveTo(cupCx, cupCy - r * 0.07);
          c.lineTo(cupCx, cupCy + r * 0.07);
          c.strokeStyle = hexToRgba(ledHex, (160 + 95 * amp) / 255);
          c.lineWidth = sw * 0.65;
          c.stroke();
        }
        c.restore();
      }

      // Ears
      for (const side of [-1, 1]) {
        c.beginPath();
        c.ellipse(cx + side * r * 0.45, hy + r * 0.07, r * 0.085, r * 0.125, 0, 0, Math.PI * 2);
        c.fillStyle = skin;
        c.fill();
        c.strokeStyle = ink;
        c.lineWidth = sw * 0.9;
        c.stroke();
      }

      // Smooth rounded face
      c.beginPath();
      c.moveTo(cx - r * 0.44, hy - r * 0.06);
      c.quadraticCurveTo(cx - r * 0.45, hy - r * 0.56, cx, hy - r * 0.56);
      c.quadraticCurveTo(cx + r * 0.45, hy - r * 0.56, cx + r * 0.44, hy - r * 0.06);
      c.quadraticCurveTo(cx + r * 0.42, hy + r * 0.46, cx, hy + r * 0.52);
      c.quadraticCurveTo(cx - r * 0.42, hy + r * 0.46, cx - r * 0.44, hy - r * 0.06);
      c.closePath();
      c.fillStyle = skin;
      c.fill();
      c.strokeStyle = ink;
      c.lineWidth = sw;
      c.stroke();

      // Spiky dark hair
      c.beginPath();
      c.moveTo(cx - r * 0.46, hy - r * 0.04);
      c.lineTo(cx - r * 0.54, hy - r * 0.24);
      c.lineTo(cx - r * 0.45, hy - r * 0.34);
      c.lineTo(cx - r * 0.52, hy - r * 0.5);
      c.lineTo(cx - r * 0.3, hy - r * 0.54);
      c.lineTo(cx - r * 0.22, hy - r * 0.72);
      c.lineTo(cx - r * 0.02, hy - r * 0.62);
      c.lineTo(cx + r * 0.14, hy - r * 0.74);
      c.lineTo(cx + r * 0.28, hy - r * 0.58);
      c.lineTo(cx + r * 0.5, hy - r * 0.54);
      c.lineTo(cx + r * 0.44, hy - r * 0.35);
      c.lineTo(cx + r * 0.54, hy - r * 0.24);
      c.lineTo(cx + r * 0.45, hy - r * 0.04);
      c.quadraticCurveTo(cx + r * 0.32, hy - r * 0.24, cx + r * 0.18, hy - r * 0.14);
      c.quadraticCurveTo(cx + r * 0.08, hy - r * 0.28, cx, hy - r * 0.12);
      c.quadraticCurveTo(cx - r * 0.12, hy - r * 0.28, cx - r * 0.24, hy - r * 0.14);
      c.quadraticCurveTo(cx - r * 0.36, hy - r * 0.24, cx - r * 0.46, hy - r * 0.04);
      c.closePath();
      c.fillStyle = hairCol;
      c.fill();
      c.strokeStyle = rim;
      c.lineWidth = sw * 0.7;
      c.stroke();

      // Hair specular highlight arcs
      c.strokeStyle = 'rgba(230, 245, 255, 0.74)';
      c.lineWidth = sw * 0.55;
      strokeQtArc(c, cx - r * 0.26, hy - r * 0.5, r * 0.18, r * 0.1, 20, 120);
      strokeQtArc(c, cx + r * 0.08, hy - r * 0.5, r * 0.18, r * 0.1, 40, 120);

      // Expressive eyebrows
      const browL = thinking ? -r * 0.03 : 0;
      const browR = thinking ? -r * 0.06 : speaking ? -r * 0.02 : 0;
      c.strokeStyle = ink;
      c.lineWidth = sw * 1.45;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(cx - r * 0.28, hy - r * 0.08 + browL);
      c.lineTo(cx - r * 0.1, hy - r * 0.09 + browL);
      c.moveTo(cx + r * 0.1, hy - r * 0.09 + browR);
      c.lineTo(cx + r * 0.28, hy - r * 0.07 + browR);
      c.stroke();

      // Eyes
      const eyeY = hy + r * 0.05;
      const eyeVis = Math.max(0.05, 1.0 - sim.blink);
      for (const side of [-1, 1]) {
        const ex = cx + side * r * 0.185;
        if (emo === 'happy' || emo === 'dance') {
          c.strokeStyle = ink;
          c.lineWidth = sw * 1.15;
          strokeQtArc(c, ex - r * 0.085, eyeY - r * 0.04, r * 0.17, r * 0.12, 20, 140);
        } else if (eyeVis < 0.22) {
          c.strokeStyle = ink;
          c.lineWidth = sw * 1.15;
          strokeQtArc(c, ex - r * 0.09, eyeY - r * 0.04, r * 0.18, r * 0.1, 195, 150);
        } else {
          const gx = ex + sim.gazeX * r * 0.035;
          const gy = eyeY + sim.gazeY * r * 0.025;
          const er = r * (emo === 'excited' ? 0.085 : 0.075);
          c.beginPath();
          c.ellipse(gx, gy, er, er * 1.12 * eyeVis, 0, 0, Math.PI * 2);
          c.fillStyle = ink;
          c.fill();
          c.beginPath();
          c.ellipse(gx - er * 0.3, gy - er * 0.32 * eyeVis, er * 0.28, er * 0.28 * eyeVis, 0, 0, Math.PI * 2);
          c.fillStyle = '#FFFFFF';
          c.fill();
        }
      }

      // Round tinted glasses
      const lensR = r * 0.145;
      c.fillStyle = 'rgba(180, 240, 255, 0.08)';
      c.strokeStyle = ink;
      c.lineWidth = sw * 0.88;
      for (const side of [-1, 1]) {
        c.beginPath();
        c.ellipse(cx + side * r * 0.19, eyeY, lensR, lensR * 0.94, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
      c.beginPath();
      c.moveTo(cx - r * 0.045, eyeY - r * 0.01);
      c.lineTo(cx + r * 0.045, eyeY - r * 0.01);
      c.moveTo(cx - r * 0.335, eyeY - r * 0.02);
      c.lineTo(cx - r * 0.43, eyeY - r * 0.03);
      c.moveTo(cx + r * 0.335, eyeY - r * 0.02);
      c.lineTo(cx + r * 0.43, eyeY - r * 0.03);
      c.stroke();

      // Nose
      c.beginPath();
      c.moveTo(cx, hy + r * 0.17);
      c.lineTo(cx - r * 0.02, hy + r * 0.23);
      c.strokeStyle = ink;
      c.lineWidth = sw * 0.78;
      c.stroke();

      // Mouth / Lip-Sync (X on mouth strictly when Herba voice replies are Off)
      const my = hy + r * 0.34;
      if (voiceMuted) {
        c.strokeStyle = PALETTE.INDIGO_VIOLET;
        c.lineWidth = sw * 0.95;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(cx - r * 0.055, my - r * 0.032);
        c.lineTo(cx + r * 0.055, my + r * 0.032);
        c.moveTo(cx + r * 0.055, my - r * 0.032);
        c.lineTo(cx - r * 0.055, my + r * 0.032);
        c.stroke();
      } else if (sim.mouth > 0.06) {
        const mw = r * (0.11 + 0.07 * Math.max(0, sim.wide));
        const mh = r * (0.04 + 0.11 * sim.mouth);
        drawRoundedRectPath(c, cx - mw, my - mh * 0.5, mw * 2, mh, mh * 0.45);
        c.fillStyle = '#2A161E';
        c.fill();
        c.strokeStyle = ink;
        c.lineWidth = sw * 0.85;
        c.stroke();
      } else if (emo === 'happy' || emo === 'dance' || emo === 'excited') {
        c.fillStyle = '#F5FAFF';
        c.strokeStyle = ink;
        c.lineWidth = sw * 0.85;
        fillStrokeQtChord(c, cx - r * 0.12, my - r * 0.05, r * 0.24, r * 0.13, 180, 180, true, true);
      } else if (thinking) {
        c.beginPath();
        c.moveTo(cx - r * 0.07, my + r * 0.01);
        c.lineTo(cx + r * 0.07, my - r * 0.015);
        c.strokeStyle = ink;
        c.lineWidth = sw * 0.9;
        c.stroke();
      } else {
        c.strokeStyle = ink;
        c.lineWidth = sw * 0.9;
        strokeQtArc(c, cx - r * 0.1, my - r * 0.06, r * 0.2, r * 0.1, 200, 140);
      }

      // Close ears with headphones when mic is muted
      drawClosedEarsHeadphones(c, cx, hy, r, sw, earCover, 0.49, 0.06, -0.82);

      drawEmotionAccents(c, cx, hy, r, priHex, amp, emo, sim.t);
    };

    const paintHandsomeBoy = (
      c: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      r: number,
      priHex: string,
      _accHex: string,
      sim: SimState,
      emo: AvatarEmotion,
      speaking: boolean,
      earCover: number,
      voiceMuted: boolean
    ) => {
      const amp = sim.glow;
      const thinking = emo === 'thinking';
      const hy = cy - r * 0.08 + sim.bob * r;
      const ink = '#121012';
      const hairCol = '#181618';
      const skin = '#9C5C3C';
      const skinSh = '#7C442A';
      const skinHi = '#B4724E';
      const tee = '#121418';
      const sw = Math.max(2.2, r * 0.032);

      // Shoulders
      const neckY = hy + r * 0.52;
      const shY = hy + r * 0.84;
      const botY = hy + r * 1.24;
      c.beginPath();
      c.moveTo(cx - r * 0.82, botY);
      c.quadraticCurveTo(cx - r * 0.78, shY, cx - r * 0.28, neckY + r * 0.08);
      c.lineTo(cx + r * 0.28, neckY + r * 0.08);
      c.quadraticCurveTo(cx + r * 0.78, shY, cx + r * 0.82, botY);
      c.closePath();
      c.fillStyle = tee;
      c.fill();
      c.strokeStyle = hexToRgba(priHex, (150 + 70 * amp) / 255);
      c.lineWidth = sw * 0.85;
      c.stroke();

      // Neck & chin shadow
      drawRoundedRectPath(c, cx - r * 0.15, hy + r * 0.36, r * 0.3, r * 0.3, r * 0.08);
      c.fillStyle = skin;
      c.fill();
      c.strokeStyle = ink;
      c.stroke();
      c.beginPath();
      c.ellipse(cx, hy + r * 0.48, r * 0.15, r * 0.07, 0, 0, Math.PI * 2);
      c.fillStyle = skinSh;
      c.fill();

      // Silver chain necklace
      c.strokeStyle = '#D7E1EB';
      c.lineWidth = Math.max(1.8, r * 0.024);
      c.lineCap = 'round';
      strokeQtArc(c, cx - r * 0.22, neckY + r * 0.02, r * 0.44, r * 0.42, 195, 150);

      // Ears
      for (const side of [-1, 1]) {
        c.beginPath();
        c.ellipse(cx + side * r * 0.44, hy + r * 0.08, r * 0.09, r * 0.13, 0, 0, Math.PI * 2);
        c.fillStyle = side < 0 ? skin : skinHi;
        c.fill();
        c.strokeStyle = ink;
        c.lineWidth = sw * 0.9;
        c.stroke();
      }

      // Face
      c.beginPath();
      c.moveTo(cx - r * 0.43, hy - r * 0.06);
      c.quadraticCurveTo(cx - r * 0.44, hy - r * 0.54, cx, hy - r * 0.54);
      c.quadraticCurveTo(cx + r * 0.44, hy - r * 0.54, cx + r * 0.43, hy - r * 0.06);
      c.quadraticCurveTo(cx + r * 0.4, hy + r * 0.46, cx, hy + r * 0.51);
      c.quadraticCurveTo(cx - r * 0.4, hy + r * 0.46, cx - r * 0.43, hy - r * 0.06);
      c.closePath();
      c.fillStyle = skin;
      c.fill();
      c.strokeStyle = ink;
      c.lineWidth = sw;
      c.stroke();

      // Fluffy wavy hair
      c.beginPath();
      c.moveTo(cx - r * 0.44, hy - r * 0.02);
      c.quadraticCurveTo(cx - r * 0.56, hy - r * 0.18, cx - r * 0.5, hy - r * 0.34);
      c.quadraticCurveTo(cx - r * 0.58, hy - r * 0.48, cx - r * 0.36, hy - r * 0.54);
      c.quadraticCurveTo(cx - r * 0.32, hy - r * 0.72, cx - r * 0.08, hy - r * 0.66);
      c.quadraticCurveTo(cx + r * 0.06, hy - r * 0.8, cx + r * 0.22, hy - r * 0.66);
      c.quadraticCurveTo(cx + r * 0.46, hy - r * 0.7, cx + r * 0.48, hy - r * 0.46);
      c.quadraticCurveTo(cx + r * 0.6, hy - r * 0.34, cx + r * 0.48, hy - r * 0.18);
      c.quadraticCurveTo(cx + r * 0.5, hy - r * 0.04, cx + r * 0.42, hy - r * 0.02);
      c.quadraticCurveTo(cx + r * 0.3, hy - r * 0.24, cx + r * 0.14, hy - r * 0.12);
      c.quadraticCurveTo(cx + r * 0.02, hy - r * 0.26, cx - r * 0.1, hy - r * 0.1);
      c.quadraticCurveTo(cx - r * 0.26, hy - r * 0.28, cx - r * 0.44, hy - r * 0.02);
      c.closePath();
      c.fillStyle = hairCol;
      c.fill();
      c.strokeStyle = ink;
      c.lineWidth = sw * 0.85;
      c.stroke();

      // Thick brows
      const bL = thinking ? -r * 0.03 : 0;
      const bR = thinking ? -r * 0.06 : speaking ? -r * 0.02 : 0;
      c.strokeStyle = ink;
      c.lineWidth = sw * 1.9;
      c.beginPath();
      c.moveTo(cx - r * 0.28, hy - r * 0.09 + bL);
      c.lineTo(cx - r * 0.1, hy - r * 0.11 + bL);
      c.moveTo(cx + r * 0.1, hy - r * 0.11 + bR);
      c.lineTo(cx + r * 0.28, hy - r * 0.08 + bR);
      c.stroke();

      // Eyes
      const eyeY = hy + r * 0.05;
      const eyeVis = Math.max(0.06, 1 - sim.blink);
      for (const side of [-1, 1]) {
        const ex = cx + side * r * 0.185;
        if (emo === 'happy' || emo === 'dance') {
          c.strokeStyle = ink;
          c.lineWidth = sw * 1.25;
          strokeQtArc(c, ex - r * 0.09, eyeY - r * 0.04, r * 0.18, r * 0.12, 20, 140);
        } else if (eyeVis < 0.24) {
          c.strokeStyle = ink;
          c.lineWidth = sw * 1.15;
          strokeQtArc(c, ex - r * 0.09, eyeY - r * 0.04, r * 0.18, r * 0.1, 195, 150);
        } else {
          const ew = r * 0.09;
          const eh = r * 0.08 * eyeVis;
          c.beginPath();
          c.ellipse(ex, eyeY, ew, eh, 0, 0, Math.PI * 2);
          c.fillStyle = '#F7F3EF';
          c.fill();
          const gx = ex + sim.gazeX * r * 0.035;
          const gy = eyeY + sim.gazeY * r * 0.02;
          c.beginPath();
          c.ellipse(gx, gy, r * 0.058, r * 0.065 * eyeVis, 0, 0, Math.PI * 2);
          c.fillStyle = ink;
          c.fill();
          c.beginPath();
          c.moveTo(ex - ew, eyeY - eh * 0.85);
          c.lineTo(ex + ew, eyeY - eh * 0.85);
          c.strokeStyle = ink;
          c.lineWidth = sw * 1.2;
          c.stroke();
        }
      }

      // Nose & Mouth
      c.strokeStyle = ink;
      c.lineWidth = sw * 0.8;
      strokeQtArc(c, cx - r * 0.02, hy + r * 0.14, r * 0.06, r * 0.08, -70, 150);
      const my = hy + r * 0.32;
      if (voiceMuted) {
        c.strokeStyle = '#F5F9EF';
        c.lineWidth = sw * 0.95;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(cx - r * 0.055, my - r * 0.032);
        c.lineTo(cx + r * 0.055, my + r * 0.032);
        c.moveTo(cx + r * 0.055, my - r * 0.032);
        c.lineTo(cx - r * 0.055, my + r * 0.032);
        c.stroke();
      } else if (sim.mouth > 0.06) {
        const mw = r * (0.11 + 0.07 * Math.max(0, sim.wide));
        const mh = r * (0.04 + 0.11 * sim.mouth);
        drawRoundedRectPath(c, cx - mw, my - mh * 0.5, mw * 2, mh, mh * 0.45);
        c.fillStyle = '#361818';
        c.fill();
        c.strokeStyle = ink;
        c.lineWidth = sw * 0.85;
        c.stroke();
      } else if (emo === 'happy' || emo === 'dance' || emo === 'excited') {
        c.fillStyle = '#F6F2EC';
        c.strokeStyle = ink;
        c.lineWidth = sw * 0.85;
        fillStrokeQtChord(c, cx - r * 0.12, my - r * 0.05, r * 0.24, r * 0.13, 180, 180, true, true);
      } else {
        c.strokeStyle = ink;
        c.lineWidth = sw * 0.9;
        strokeQtArc(c, cx - r * 0.11, my - r * 0.06, r * 0.22, r * 0.11, 200, 140);
      }

      // Close ears with headphones when mic is muted
      drawClosedEarsHeadphones(c, cx, hy, r, sw, earCover, 0.49, 0.07, -0.84);

      drawEmotionAccents(c, cx, hy, r, priHex, amp, emo, sim.t);
    };

    const paintCuteRobot = (
      c: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      r: number,
      priHex: string,
      _accHex: string,
      sim: SimState,
      emo: AvatarEmotion,
      speaking: boolean,
      earCover: number,
      voiceMuted: boolean
    ) => {
      const amp = sim.glow;
      const dancing = emo === 'dance' || emo === 'happy' || emo === 'excited';
      const hy = cy - r * 0.14 + sim.bob * r * 1.4;
      const shellHi = '#8EB2C6';
      const shellLo = '#48667A';
      const shellRim = '#324A5A';
      const glowCyan = emo === 'caring' ? '#FFA5C8' : '#91F2FF';

      // Ground shadow
      c.beginPath();
      c.ellipse(cx, hy + r * 1.18, r * 0.42, r * 0.08, 0, 0, Math.PI * 2);
      c.fillStyle = hexToRgba(priHex, (32 + 20 * amp) / 255);
      c.fill();

      // Paddle arms
      const armSpd = dancing ? 8.5 : speaking ? 4.5 : 1.6;
      const armAmp = r * (dancing ? 0.2 : speaking ? 0.09 : 0.03);
      for (const side of [-1, 1]) {
        const ax = cx + side * r * 0.42;
        const ay = hy + r * 0.68 + Math.sin(sim.t * armSpd + (side > 0 ? 0 : Math.PI)) * armAmp;
        c.save();
        c.translate(ax, ay);
        c.rotate((side * (dancing || speaking ? -26 : 12) * Math.PI) / 180);
        const ag = c.createLinearGradient(-r * 0.1, -r * 0.18, r * 0.1, r * 0.18);
        ag.addColorStop(0, shellHi);
        ag.addColorStop(1, shellLo);
        c.beginPath();
        c.ellipse(0, 0, r * 0.11, r * 0.22, 0, 0, Math.PI * 2);
        c.fillStyle = ag;
        c.fill();
        c.strokeStyle = shellRim;
        c.lineWidth = 1.3;
        c.stroke();
        c.restore();
      }

      // Teardrop torso
      const tg = c.createLinearGradient(cx - r * 0.34, hy + r * 0.4, cx + r * 0.34, hy + r * 1.02);
      tg.addColorStop(0, shellHi);
      tg.addColorStop(1, shellLo);
      c.beginPath();
      c.moveTo(cx - r * 0.34, hy + r * 0.42);
      c.quadraticCurveTo(cx, hy + r * 0.36, cx + r * 0.34, hy + r * 0.42);
      c.quadraticCurveTo(cx + r * 0.36, hy + r * 0.98, cx, hy + r * 1.04);
      c.quadraticCurveTo(cx - r * 0.36, hy + r * 0.98, cx - r * 0.34, hy + r * 0.42);
      c.closePath();
      c.fillStyle = tg;
      c.fill();
      c.strokeStyle = shellRim;
      c.lineWidth = 1.5;
      c.stroke();

      // Antenna
      const antBaseY = hy - r * 0.56;
      const antTopY = hy - r * 0.86;
      drawRoundedRectPath(c, cx - r * 0.13, antBaseY - r * 0.04, r * 0.26, r * 0.08, 4);
      c.fillStyle = shellLo;
      c.fill();
      c.strokeStyle = shellRim;
      c.lineWidth = 1.2;
      c.stroke();
      c.beginPath();
      c.moveTo(cx, antBaseY - r * 0.04);
      c.lineTo(cx, antTopY);
      c.strokeStyle = shellHi;
      c.lineWidth = Math.max(3, r * 0.05);
      c.stroke();
      c.beginPath();
      c.arc(cx, antTopY, r * 0.085, 0, Math.PI * 2);
      c.fillStyle = speaking || dancing ? glowCyan : shellHi;
      c.fill();
      c.strokeStyle = shellRim;
      c.lineWidth = 1.2;
      c.stroke();

      // Dome head
      const hg = c.createLinearGradient(cx - r * 0.62, hy - r * 0.56, cx + r * 0.62, hy + r * 0.38);
      hg.addColorStop(0, shellHi);
      hg.addColorStop(1, shellLo);
      drawRoundedRectPath(c, cx - r * 0.62, hy - r * 0.56, r * 1.24, r * 0.94, r * 0.44);
      c.fillStyle = hg;
      c.fill();
      c.strokeStyle = shellRim;
      c.lineWidth = 1.6;
      c.stroke();

      // Glossy dark visor
      const vg = c.createLinearGradient(cx - r * 0.46, hy - r * 0.34, cx + r * 0.46, hy + r * 0.24);
      vg.addColorStop(0, '#0C121C');
      vg.addColorStop(1, '#05080E');
      drawRoundedRectPath(c, cx - r * 0.46, hy - r * 0.34, r * 0.92, r * 0.58, r * 0.22);
      c.fillStyle = vg;
      c.fill();
      c.strokeStyle = 'rgba(180, 225, 245, 0.38)';
      c.lineWidth = 1.4;
      c.stroke();

      // Glowing visor eyes
      const eyeY = hy - r * 0.1;
      const eyeVis = Math.max(0.1, 1 - sim.blink);
      for (const side of [-1, 1]) {
        const ex = cx + side * r * 0.19 + sim.gazeX * r * 0.04;
        const ey = eyeY + sim.gazeY * r * 0.03;
        if (eyeVis < 0.24) {
          c.strokeStyle = glowCyan;
          c.lineWidth = Math.max(2.6, r * 0.038);
          strokeQtArc(c, ex - r * 0.1, ey - r * 0.04, r * 0.2, r * 0.12, 195, 150);
        } else {
          const ew = r * 0.125;
          const eh = r * 0.115 * eyeVis;
          const bloom = c.createRadialGradient(ex, ey, 0, ex, ey, ew * 1.7);
          bloom.addColorStop(0, hexToRgba(glowCyan, (160 + 80 * amp) / 255));
          bloom.addColorStop(1, hexToRgba(glowCyan, 0));
          c.fillStyle = bloom;
          c.beginPath();
          c.ellipse(ex, ey, ew * 1.5, eh * 1.5, 0, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = glowCyan;
          fillStrokeQtChord(c, ex - ew, ey - eh, ew * 2, eh * 2, 0, 180, true, false);
        }
      }

      // Visor mouth (X strictly when Herba voice replies are Off)
      const my = hy + r * 0.06;
      if (voiceMuted) {
        c.strokeStyle = PALETTE.ATTN_CORAL;
        c.lineWidth = Math.max(2.6, r * 0.035);
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(cx - r * 0.065, my - r * 0.04);
        c.lineTo(cx + r * 0.065, my + r * 0.04);
        c.moveTo(cx + r * 0.065, my - r * 0.04);
        c.lineTo(cx - r * 0.065, my + r * 0.04);
        c.stroke();
      } else if (speaking && sim.mouth > 0.08) {
        c.fillStyle = glowCyan;
        const mw = r * (0.11 + 0.05 * Math.max(0, sim.wide));
        const mh = r * (0.05 + 0.09 * sim.mouth);
        drawRoundedRectPath(c, cx - mw, my - mh * 0.3, mw * 2, mh, mh * 0.45);
        c.fill();
      } else {
        c.fillStyle = glowCyan;
        fillStrokeQtChord(c, cx - r * 0.11, my - r * 0.04, r * 0.22, r * 0.14, 180, 180, true, false);
      }

      // Close robot ear-pods when mic is muted
      if (earCover > 0.02) {
        const sw = Math.max(2.0, r * 0.032);
        drawClosedEarsHeadphones(c, cx, hy, r, sw, earCover, 0.65, -0.06, -0.7);
      }

      drawEmotionAccents(c, cx, hy, r, priHex, amp, emo, sim.t);
    };

    const paintHoloBlob = (
      c: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      r: number,
      priHex: string,
      _accHex: string,
      sim: SimState,
      emo: AvatarEmotion,
      earCover: number,
      voiceMuted: boolean
    ) => {
      const amp = sim.glow;
      const dancing = emo === 'dance' || emo === 'happy' || emo === 'excited';
      const st = Math.floor(sim.t * 12) / 12;
      const hy = cy - r * 0.08 + sim.bob * r * 1.2;
      const cyan = '#00F0FF';
      const magenta = '#FF1E6E';
      const coreW = '#E4FCFF';

      // Pedestal rings
      const baseY = hy + r * 1.12;
      for (const [rw, alpha] of [
        [0.56, 70],
        [0.34, 150],
      ]) {
        c.beginPath();
        c.ellipse(cx, baseY, r * rw, r * rw * 0.22, 0, 0, Math.PI * 2);
        c.fillStyle = hexToRgba(cyan, (alpha * 0.35) / 255);
        c.fill();
        c.strokeStyle = hexToRgba(cyan, (alpha + 50 * amp) / 255);
        c.lineWidth = 1.6;
        c.stroke();
      }

      // Organic contour points
      const nPts = 36;
      const wobble = 0.085 + 0.055 * amp + (dancing ? 0.04 : 0);
      const pts: Array<[number, number]> = [];
      for (let i = 0; i < nPts; i++) {
        const ang = (i / nPts) * Math.PI * 2;
        const rad =
          r *
          (0.76 +
            wobble *
              (0.55 * Math.sin(ang * 3 + st * 2.8) +
                0.35 * Math.cos(ang * 5 - st * 3.6) +
                0.25 * Math.sin(ang * 2 + st * 1.7)));
        pts.push([cx + Math.cos(ang) * rad * 0.96, hy + Math.sin(ang) * rad * 1.04]);
      }

      const traceBlob = (dx = 0, dy = 0) => {
        const shifted = pts.map(([px, py]) => [px + dx, py + dy] as [number, number]);
        const last = shifted[shifted.length - 1];
        const first = shifted[0];
        c.beginPath();
        c.moveTo((last[0] + first[0]) * 0.5, (last[1] + first[1]) * 0.5);
        for (let i = 0; i < nPts; i++) {
          const cur = shifted[i];
          const nxt = shifted[(i + 1) % nPts];
          c.quadraticCurveTo(cur[0], cur[1], (cur[0] + nxt[0]) * 0.5, (cur[1] + nxt[1]) * 0.5);
        }
        c.closePath();
      };

      const split = 2.6 + 3.0 * amp;
      traceBlob(-split, 0.8);
      c.strokeStyle = hexToRgba(magenta, (155 + 80 * amp) / 255);
      c.lineWidth = 2.4;
      c.stroke();
      traceBlob(split, -0.8);
      c.strokeStyle = hexToRgba(cyan, (165 + 80 * amp) / 255);
      c.stroke();

      const bgGrad = c.createRadialGradient(cx - r * 0.18, hy - r * 0.22, 0, cx, hy, r * 1.05);
      bgGrad.addColorStop(0, 'rgba(28, 44, 72, 0.85)');
      bgGrad.addColorStop(0.7, 'rgba(12, 18, 34, 0.92)');
      bgGrad.addColorStop(1, 'rgba(6, 8, 16, 0.96)');
      traceBlob(0, 0);
      c.fillStyle = bgGrad;
      c.fill();
      c.strokeStyle = hexToRgba(coreW, 0.86);
      c.lineWidth = 2.2;
      c.stroke();

      // Orbiting droplets
      const drops: Array<[number, number, number]> = [
        [0.5, 0.96, 0.08],
        [2.4, 0.98, 0.065],
        [4.1, 0.94, 0.075],
        [5.5, 1.02, 0.055],
      ];
      drops.forEach(([ang0, distF, drF], di) => {
        const a = ang0 + st * (di % 2 === 0 ? 0.45 : -0.35);
        c.beginPath();
        c.ellipse(cx + Math.cos(a) * r * distF, hy + Math.sin(a) * r * distF, r * drF, r * drF * 1.35, 0, 0, Math.PI * 2);
        c.fillStyle = hexToRgba(magenta, 0.36);
        c.fill();
        c.strokeStyle = hexToRgba(cyan, 0.75);
        c.lineWidth = 1.3;
        c.stroke();
      });

      // Glowing eyes & mouth
      const eyeY = hy - r * 0.04;
      const eyeVis = Math.max(0.08, 1 - sim.blink);
      for (const side of [-1, 1]) {
        const ex = cx + side * r * 0.2 + sim.gazeX * r * 0.04;
        const ew = r * 0.12;
        const eh = r * 0.095 * eyeVis;
        drawRoundedRectPath(c, ex - ew, eyeY - eh, ew * 2, eh * 2, eh * 0.7);
        c.fillStyle = coreW;
        c.fill();
        c.strokeStyle = cyan;
        c.lineWidth = 1.8;
        c.stroke();
        c.beginPath();
        c.ellipse(ex + sim.gazeX * r * 0.03, eyeY, r * 0.055, r * 0.065 * eyeVis, 0, 0, Math.PI * 2);
        c.fillStyle = '#12203C';
        c.fill();
      }

      const my = hy + r * 0.24;
      if (voiceMuted) {
        c.strokeStyle = magenta;
        c.lineWidth = 2.8;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(cx - r * 0.065, my - r * 0.042);
        c.lineTo(cx + r * 0.065, my + r * 0.042);
        c.moveTo(cx + r * 0.065, my - r * 0.042);
        c.lineTo(cx - r * 0.065, my + r * 0.042);
        c.stroke();
      } else if (sim.mouth > 0.06) {
        const mw = r * (0.16 + 0.06 * Math.max(0, sim.wide));
        const mh = r * (0.06 + 0.13 * sim.mouth);
        drawRoundedRectPath(c, cx - mw, my - mh * 0.45, mw * 2, mh, mh * 0.48);
        c.fillStyle = hexToRgba(cyan, 0.45);
        c.fill();
        c.strokeStyle = coreW;
        c.lineWidth = 2.2;
        c.stroke();
      } else {
        c.fillStyle = hexToRgba(cyan, 0.35);
        c.strokeStyle = coreW;
        c.lineWidth = 2.2;
        fillStrokeQtChord(c, cx - r * 0.18, my - r * 0.06, r * 0.36, r * 0.18, 180, 180, true, true);
      }

      if (earCover > 0.02) {
        const sw = Math.max(2.0, r * 0.032);
        drawClosedEarsHeadphones(c, cx, hy, r, sw, earCover, 0.78, -0.02, -0.96);
      }

      drawEmotionAccents(c, cx, hy, r, priHex, amp, emo, sim.t);
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const {
        state: st,
        statusDetail: detail,
        style: avStyle,
        emotion: baseEmo,
        micMuted: isMicMutedProp,
        voiceMuted: isVoiceMutedProp,
      } = propsRef.current;
      const meta = STATE_META[st] || STATE_META.idle;
      const sim = simRef.current;
      const effectiveMicMuted = Boolean(isMicMutedProp || st === 'muted');
      const effectiveVoiceMuted = Boolean(isVoiceMutedProp);
      const speaking = st === 'speaking' && !effectiveVoiceMuted;
      const rawLevel =
        effectiveMicMuted && !speaking
          ? 0
          : speaking
          ? Math.max(0, Math.min(1, audioLevelRef?.current ?? 0))
          : st === 'listening'
          ? Math.max(0, Math.min(1, audioLevelRef?.current ?? 0.12))
          : 0.08;

      const activeEmo: AvatarEmotion =
        st === 'thinking' || st === 'working'
          ? 'thinking'
          : st === 'crisis'
          ? 'caring'
          : st === 'completed'
          ? 'happy'
          : baseEmo;

      // Step dt-smoothed physics
      if (!prefersReduced) {
        sim.t += dt;
      }
      sim.glow += (rawLevel - sim.glow) * rate(dt, 0.08);
      sim.earCover += ((effectiveMicMuted ? 1 : 0) - sim.earCover) * rate(dt, 0.075);

      if (speaking) {
        const targetOpen = rawLevel > 0.015 ? Math.min(1.0, Math.pow(rawLevel, 0.82) * 1.12) : 0;
        const targetWide = Math.sin(sim.t * 11.5) * 0.42 * targetOpen;
        const tau = targetOpen > sim.mouth ? 0.012 : 0.015;
        sim.mouth += (targetOpen - sim.mouth) * rate(dt, tau);
        if (targetOpen === 0 && sim.mouth < 0.012) sim.mouth = 0;
        sim.wide += (targetWide - sim.wide) * rate(dt, 0.025);
      } else {
        sim.mouth += (0 - sim.mouth) * rate(dt, 0.035);
        sim.wide += (0 - sim.wide) * rate(dt, 0.045);
      }

      // Natural blinking every 2.6 - 5.2s
      sim.blinkCd -= dt;
      if (sim.blinkCd <= 0) {
        sim.blinkCd = 2.6 + Math.random() * 2.6;
        sim.blink = 1.0;
      }
      sim.blink += (0 - sim.blink) * rate(dt, 0.055);

      // Smooth eye-gaze tracking
      let gtx = 0;
      let gty = 0;
      if (activeEmo === 'thinking') {
        gtx = 0.48;
        gty = -0.42;
      } else if (speaking) {
        gtx = Math.sin(sim.t * 1.1) * 0.14;
        gty = Math.cos(sim.t * 0.8) * 0.08;
      }
      const gRate = rate(dt, 0.07);
      sim.gazeX += (gtx - sim.gazeX) * gRate;
      sim.gazeY += (gty - sim.gazeY) * gRate;

      // Breathing & speaking bob / dance bounce
      if (activeEmo === 'dance' || activeEmo === 'happy' || activeEmo === 'excited') {
        const spd = activeEmo === 'dance' ? 6.5 : 4.5;
        const sx = activeEmo === 'dance' ? 0.075 : 0.03;
        const sy = activeEmo === 'dance' ? 0.065 : 0.035;
        sim.danceX = Math.sin(sim.t * spd) * sx;
        sim.danceY = -Math.abs(Math.sin(sim.t * spd)) * sy;
        sim.bob = 0;
      } else {
        sim.danceX *= 0.85;
        sim.danceY *= 0.85;
        const bobAmp = speaking ? 0.032 : 0.014;
        const bobSpd = speaking ? 4.2 : 1.5;
        sim.bob = Math.sin(sim.t * bobSpd) * bobAmp;
      }

      // High-DPI canvas sizing (tracks responsive container size seamlessly)
      const activeSize = renderSizeRef.current;
      const badgeBand = 32;
      const dpr = window.devicePixelRatio || 1;
      const cssW = activeSize;
      const cssH = activeSize + badgeBand;
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, cssW, cssH);

      const r = Math.min(cssW, cssH - badgeBand) * 0.37;
      const cx = cssW / 2;
      const cy = (cssH - badgeBand) / 2;

      // 1. Radial Coastal Calm aura halo expanding with audio
      const haloR = r * (1.45 + 0.14 * sim.glow);
      const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, haloR);
      const innerA = st === 'listening' || st === 'speaking' ? 0.24 + sim.glow * 0.16 : 0.14;
      halo.addColorStop(0, `rgba(233, 220, 200, ${innerA.toFixed(3)})`);
      halo.addColorStop(0.5, 'rgba(185, 208, 206, 0.22)');
      halo.addColorStop(1, 'rgba(35, 70, 83, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
      ctx.fill();

      // 2. Gradient rings & rotating arcs
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.15, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(185, 208, 206, 0.34)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const outerR = r * 1.24;
      ctx.beginPath();
      ctx.setLineDash([5, 5]);
      ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(233, 220, 200, 0.38)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.setLineDash([]);

      const spinSpeed = st === 'thinking' || st === 'working' ? 38 : 14;
      const startDeg = (sim.t * spinSpeed) % 360;
      const ringGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      ringGrad.addColorStop(0, '#F8F4EC');
      ringGrad.addColorStop(0.45, '#E9DCC8');
      ringGrad.addColorStop(0.8, '#B9D0CE');
      ringGrad.addColorStop(1, '#477C83');
      ctx.strokeStyle = ringGrad;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      strokeQtArc(ctx, cx - outerR, cy - outerR, outerR * 2, outerR * 2, startDeg, 82);
      strokeQtArc(ctx, cx - outerR, cy - outerR, outerR * 2, outerR * 2, startDeg + 180, 48);

      if (st !== 'idle') {
        const ang = (-startDeg * Math.PI) / 180;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(ang) * outerR, cy + Math.sin(ang) * outerR, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = '#E9DCC8';
        ctx.fill();
      }

      // Floating coastal leaf & dewdrop accents on upper corners
      const lx = cx + r * 1.14;
      const ly = cy - r * 0.56 + Math.cos(sim.t * 1.2) * 2.5;
      ctx.beginPath();
      ctx.moveTo(lx - 5, ly + 5);
      ctx.quadraticCurveTo(lx - 6, ly - 5, lx + 6, ly - 5);
      ctx.quadraticCurveTo(lx + 5, ly + 6, lx - 5, ly + 5);
      ctx.closePath();
      ctx.fillStyle = 'rgba(233, 220, 200, 0.22)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(233, 220, 200, 0.72)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      const dx = cx - r * 1.14;
      const dy = cy - r * 0.54 + Math.sin(sim.t * 1.3) * 2.5;
      ctx.beginPath();
      ctx.moveTo(dx, dy - 6);
      ctx.quadraticCurveTo(dx + 5, dy + 2, dx, dy + 5);
      ctx.quadraticCurveTo(dx - 5, dy + 2, dx, dy - 6);
      ctx.closePath();
      ctx.fillStyle = 'rgba(185, 208, 206, 0.2)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(185, 208, 206, 0.7)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      // 3. Selected Stylized Buddy Avatar (with Expressive Emote Motion & Overlay)
      const curEmote = emotePlaybackRef.current;
      let activeEmoteType: AvatarEmoteEvent['type'] | null = null;
      let emoteProgress = 0;
      if (curEmote) {
        const p = (now - curEmote.startedAt) / curEmote.durationMs;
        if (p >= 0 && p < 1) {
          activeEmoteType = curEmote.type;
          emoteProgress = p;
        } else if (p >= 1) {
          emotePlaybackRef.current = null;
        }
      }
      const motion = computeAvatarEmoteMotion(activeEmoteType, emoteProgress, sim.t, prefersReduced);
      const effectiveEmo: AvatarEmotion =
        activeEmoteType === 'dance'
          ? 'dance'
          : activeEmoteType === 'cheer' || activeEmoteType === 'high_five'
          ? 'excited'
          : activeEmoteType === 'thumbs_up'
          ? 'happy'
          : activeEmoteType === 'heart' || activeEmoteType === 'flying_kiss'
          ? 'caring'
          : activeEmo;

      const dcx = cx + (sim.danceX + motion.dx) * r;
      const dcy = cy + (sim.danceY + motion.dy) * r;
      ctx.save();
      ctx.translate(dcx, dcy);
      if (motion.rotRad !== 0) ctx.rotate(motion.rotRad);
      if (motion.scaleX !== 1 || motion.scaleY !== 1) {
        ctx.scale(motion.scaleX, motion.scaleY);
      }
      if (avStyle === 'handsome_boy') {
        paintHandsomeBoy(
          ctx,
          0,
          0,
          r,
          meta.pri,
          meta.acc,
          sim,
          effectiveEmo,
          speaking,
          sim.earCover,
          effectiveVoiceMuted
        );
      } else if (avStyle === 'cute_robot') {
        paintCuteRobot(
          ctx,
          0,
          0,
          r,
          meta.pri,
          meta.acc,
          sim,
          effectiveEmo,
          speaking,
          sim.earCover,
          effectiveVoiceMuted
        );
      } else if (avStyle === 'holo_blob') {
        paintHoloBlob(
          ctx,
          0,
          0,
          r,
          meta.pri,
          meta.acc,
          sim,
          effectiveEmo,
          sim.earCover,
          effectiveVoiceMuted
        );
      } else {
        paintMinimalBoy(
          ctx,
          0,
          0,
          r,
          meta.pri,
          meta.acc,
          sim,
          effectiveEmo,
          speaking,
          sim.earCover,
          effectiveVoiceMuted
        );
      }
      ctx.restore();

      if (activeEmoteType) {
        paintAvatarEmoteOverlay(
          ctx,
          cx + motion.dx * r * 0.5,
          cy + motion.dy * r * 0.5,
          r,
          activeEmoteType,
          emoteProgress,
          sim.t,
          prefersReduced
        );
      }

      // 4. Status badge pill centered below avatar
      const badgeText =
        effectiveMicMuted && effectiveVoiceMuted
          ? 'MIC & VOICE OFF'
          : effectiveVoiceMuted && !detail && st === 'idle'
          ? 'VOICE OFF'
          : detail
          ? `${meta.label} · ${detail.slice(0, 26)}`
          : meta.label;
      const badgeFontSize = activeSize < 175 ? 10 : 11;
      ctx.font = `700 ${badgeFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
      const tw = ctx.measureText(badgeText).width;
      const pw = Math.min(cssW - 6, tw + 28);
      const ph = 22;
      const px = cx - pw / 2;
      const py = cssH - 26;
      drawRoundedRectPath(ctx, px, py, pw, ph, 11);
      ctx.fillStyle = PALETTE.DARK_SHELL;
      ctx.fill();
      ctx.strokeStyle = hexToRgba(meta.pri, 0.78);
      ctx.lineWidth = 1.3;
      ctx.stroke();

      ctx.fillStyle = meta.pri;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, cx, py + ph / 2 + 0.5);

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [audioLevelRef]);

  if (responsive) {
    return (
      <div
        ref={containerRef}
        className={`w-full h-full min-h-0 min-w-0 flex items-center justify-center overflow-hidden ${className}`}
      >
        <canvas
          ref={canvasRef}
          style={{ width: fittedSize, height: fittedSize + 32 }}
          className="block select-none shrink-0"
          aria-label={`ANBU'DEN companion avatar, status ${state}`}
        />
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size + 32 }}
      className={`block select-none ${className}`}
      aria-label={`ANBU'DEN companion avatar, status ${state}`}
    />
  );
};

export const HerbaAvatar: React.FC<HerbaAvatarProps> = (props) => {
  // Spidey avatar is strictly exclusive to the Spidey Comic UI theme
  if (props.uiTheme === 'spidey_comic') {
    return (
      <SpideyAvatar
        state={props.state}
        animationState={props.animationState}
        statusDetail={props.statusDetail}
        emotion={props.emotion}
        moodMode={props.moodMode ?? null}
        micMuted={props.micMuted}
        voiceMuted={props.voiceMuted}
        reducedMotion={props.reducedMotion}
        audioLevelRef={props.audioLevelRef}
        previewTalkNonce={props.previewTalkNonce}
        activeEmote={props.activeEmote}
        size={props.size}
        responsive={props.responsive}
        className={props.className}
      />
    );
  }
  const activeStyle = props.style ?? 'sivam_rive';
  const isIllustratedCompanion =
    activeStyle === 'sivam_rive' ||
    activeStyle === 'sivam_curly' ||
    activeStyle === 'sivam_anu' ||
    activeStyle === 'sivam_lux' ||
    activeStyle === 'sivam_bob' ||
    activeStyle === 'sivam_3d';
  if (isIllustratedCompanion) {
    const variant =
      activeStyle === 'sivam_curly'
        ? 'curly'
        : activeStyle === 'sivam_anu'
        ? 'anu'
        : activeStyle === 'sivam_lux'
        ? 'lux'
        : activeStyle === 'sivam_bob'
        ? 'bob'
        : 'wavy';
    return (
      <SivamRiveAvatar
        animationState={props.animationState}
        state={props.state}
        statusDetail={props.statusDetail}
        emotion={props.emotion}
        moodMode={props.moodMode ?? null}
        variant={variant}
        micMuted={props.micMuted}
        voiceMuted={props.voiceMuted}
        reducedMotion={props.reducedMotion}
        rivUrl={props.rivUrl || ''}
        audioLevelRef={props.audioLevelRef}
        previewTalkNonce={props.previewTalkNonce}
        activeEmote={props.activeEmote}
        className={props.className}
      />
    );
  }
  return <HerbaAvatar2D {...props} style={activeStyle} />;
};
