import type { AvatarEmotion, SivamMoodMode } from '../types';
import { paintSivamAnu2D, paintSivamBob2D, paintSivamLux2D } from './sivamFemaleAvatars';

export type Sivam2DVariant = 'wavy' | 'curly' | 'anu' | 'lux' | 'bob';

export interface Sivam2DSimState {
  t: number;
  glow: number;
  mouth: number;
  wide: number;
  blink: number;
  gazeX: number;
  gazeY: number;
  bob: number;
  earCover: number;
}

/**
 * Shared floating-bust HerbaRAJ-style micro-accent rendered softly beside the avatar.
 */
function paintPersonaMicroAccent(
  c: CanvasRenderingContext2D,
  cx: number,
  hy: number,
  r: number,
  priHex: string,
  sim: Sivam2DSimState,
  isMom: boolean,
  isHype: boolean,
  reducedMotion: boolean
) {
  if (reducedMotion) return;
  if (isMom) {
    const pulse = 0.65 + 0.35 * Math.sin(sim.t * 2.6);
    c.font = `700 ${Math.max(12, Math.round(r * 0.17))}px "Plus Jakarta Sans", sans-serif`;
    c.textAlign = 'center';
    c.fillStyle = `rgba(242, 163, 148, ${(0.55 + 0.4 * pulse).toFixed(3)})`;
    c.fillText('♥', cx + r * 0.82, hy - r * 0.46 + Math.sin(sim.t * 2.0) * r * 0.03);
  } else if (isHype) {
    c.font = `700 ${Math.max(12, Math.round(r * 0.17))}px "Plus Jakarta Sans", sans-serif`;
    c.textAlign = 'center';
    c.fillStyle = priHex;
    c.fillText('✦', cx + r * 0.84, hy - r * 0.48 + Math.sin(sim.t * 4.2) * r * 0.04);
    c.fillText('✦', cx - r * 0.84, hy - r * 0.36 + Math.cos(sim.t * 3.8) * r * 0.035);
  }
}

/**
 * Variant 1 ("wavy"):
 * Transparent background-free floating 2D character inspired by the bold-line
 * wavy-hair portrait (terracotta crewneck, swept dark wavy hair, warm peach skin,
 * expressive eyes, hook nose, smooth 2D lip-sync) styled cleanly like HerbaRAJ.
 */
export function paintSivam2D(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  priHex: string,
  sim: Sivam2DSimState,
  emo: AvatarEmotion,
  moodMode: SivamMoodMode | null,
  speaking: boolean,
  voiceMuted: boolean,
  reducedMotion: boolean
) {
  const ink = '#1E1612';
  const skin = '#F6CBA7';
  const skinShadow = '#E69F78';
  const noseShadow = '#DC8A67';
  const hairDark = '#342E2E';
  const hairMid = '#4F4948';
  const hairHi = '#67605F';
  const shirt = '#B45A46';
  const shirtCollar = '#8B3B2B';

  const sw = Math.max(2.1, r * 0.043);
  const breath = reducedMotion ? 0 : Math.sin(sim.t * 1.6) * r * 0.012;
  const hy = cy - r * 0.08 + (reducedMotion ? 0 : sim.bob * r * 0.85) + breath;

  const isMom = moodMode === 1 || emo === 'caring';
  const isHype = moodMode === 2 || emo === 'happy' || emo === 'excited' || emo === 'dance';
  const isWitty = moodMode === 3;
  const isThinking = emo === 'thinking';

  const tiltDeg = reducedMotion
    ? 0
    : isWitty
    ? -3.2 + Math.sin(sim.t * 1.4) * 0.8
    : isMom
    ? 2.8 + Math.sin(sim.t * 1.1) * 0.7
    : isHype
    ? Math.sin(sim.t * 3.2) * 2.4
    : speaking
    ? Math.sin(sim.t * 2.4) * 1.4
    : Math.sin(sim.t * 0.9) * 0.9;
  const tiltRad = (tiltDeg * Math.PI) / 180;

  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';

  // ── 1. Clean Transparent Floating Terracotta Crewneck Bust (No Backdrop Circle!) ──
  const torsoY = hy + r * 0.56;
  const shoulderY = hy + r * 0.72;
  const bottomY = hy + r * 0.94;

  // Main rounded floating torso silhouette (HerbaRAJ-style clean cutout hem)
  c.beginPath();
  c.moveTo(cx - r * 0.68, bottomY - r * 0.04);
  c.quadraticCurveTo(cx - r * 0.67, shoulderY + r * 0.01, cx - r * 0.43, torsoY + r * 0.07);
  c.quadraticCurveTo(cx - r * 0.29, torsoY + r * 0.01, cx - r * 0.21, torsoY);
  c.lineTo(cx + r * 0.21, torsoY);
  c.quadraticCurveTo(cx + r * 0.29, torsoY + r * 0.01, cx + r * 0.43, torsoY + r * 0.07);
  c.quadraticCurveTo(cx + r * 0.67, shoulderY + r * 0.01, cx + r * 0.68, bottomY - r * 0.04);
  c.quadraticCurveTo(cx + r * 0.42, bottomY + r * 0.11, cx, bottomY + r * 0.12);
  c.quadraticCurveTo(cx - r * 0.42, bottomY + r * 0.11, cx - r * 0.68, bottomY - r * 0.04);
  c.closePath();
  c.fillStyle = shirt;
  c.fill();
  c.strokeStyle = ink;
  c.lineWidth = sw;
  c.stroke();

  // Signature sleeve seam & crease lines cleanly clipped inside torso
  c.save();
  c.clip();
  c.strokeStyle = ink;
  c.lineWidth = sw * 0.8;
  c.beginPath();
  c.moveTo(cx - r * 0.57, shoulderY + r * 0.02);
  c.lineTo(cx - r * 0.48, bottomY + r * 0.08);
  c.moveTo(cx - r * 0.48, shoulderY + r * 0.13);
  c.lineTo(cx - r * 0.43, bottomY + r * 0.08);
  c.moveTo(cx + r * 0.57, shoulderY + r * 0.02);
  c.lineTo(cx + r * 0.48, bottomY + r * 0.08);
  c.moveTo(cx + r * 0.48, shoulderY + r * 0.13);
  c.lineTo(cx + r * 0.43, bottomY + r * 0.08);
  c.stroke();
  c.restore();

  // Deeper terracotta ribbed crewneck collar band
  c.beginPath();
  c.moveTo(cx - r * 0.31, torsoY + r * 0.03);
  c.quadraticCurveTo(cx, torsoY + r * 0.32, cx + r * 0.31, torsoY + r * 0.03);
  c.quadraticCurveTo(cx + r * 0.23, torsoY - r * 0.03, cx + r * 0.185, torsoY - r * 0.02);
  c.quadraticCurveTo(cx, torsoY + r * 0.17, cx - r * 0.185, torsoY - r * 0.02);
  c.quadraticCurveTo(cx - r * 0.23, torsoY - r * 0.03, cx - r * 0.31, torsoY + r * 0.03);
  c.closePath();
  c.fillStyle = shirtCollar;
  c.fill();
  c.strokeStyle = ink;
  c.lineWidth = sw * 0.92;
  c.stroke();

  // Neck
  c.beginPath();
  c.moveTo(cx - r * 0.18, hy + r * 0.34);
  c.lineTo(cx - r * 0.2, torsoY + r * 0.03);
  c.quadraticCurveTo(cx, torsoY + r * 0.18, cx + r * 0.2, torsoY + r * 0.03);
  c.lineTo(cx + r * 0.18, hy + r * 0.34);
  c.closePath();
  c.fillStyle = skin;
  c.fill();

  // Warm neck cel shadow + bold chin cast shadow crescent
  c.beginPath();
  c.moveTo(cx - r * 0.19, hy + r * 0.43);
  c.quadraticCurveTo(cx, hy + r * 0.6, cx + r * 0.19, hy + r * 0.43);
  c.lineTo(cx + r * 0.185, hy + r * 0.34);
  c.lineTo(cx - r * 0.185, hy + r * 0.34);
  c.closePath();
  c.fillStyle = skinShadow;
  c.fill();

  c.beginPath();
  c.moveTo(cx - r * 0.18, hy + r * 0.41);
  c.quadraticCurveTo(cx, hy + r * 0.555, cx + r * 0.18, hy + r * 0.41);
  c.lineTo(cx + r * 0.175, hy + r * 0.35);
  c.lineTo(cx - r * 0.175, hy + r * 0.35);
  c.closePath();
  c.fillStyle = ink;
  c.fill();

  // Neck side ink outlines
  c.beginPath();
  c.moveTo(cx - r * 0.18, hy + r * 0.4);
  c.lineTo(cx - r * 0.2, torsoY + r * 0.03);
  c.moveTo(cx + r * 0.18, hy + r * 0.4);
  c.lineTo(cx + r * 0.2, torsoY + r * 0.03);
  c.strokeStyle = ink;
  c.lineWidth = sw * 0.92;
  c.stroke();

  // ── 2. Animated Head Group ──
  c.save();
  c.translate(cx, hy + r * 0.18);
  c.rotate(tiltRad);
  c.translate(-cx, -(hy + r * 0.18));

  // 2a. Rounded Ears
  for (const side of [-1, 1]) {
    const ex = cx + side * r * 0.45;
    const ey = hy + r * 0.06;

    c.beginPath();
    c.ellipse(ex, ey, r * 0.115, r * 0.145, side * -0.14, 0, Math.PI * 2);
    c.fillStyle = skin;
    c.fill();
    c.strokeStyle = ink;
    c.lineWidth = sw;
    c.stroke();

    c.beginPath();
    c.ellipse(ex - side * r * 0.008, ey + r * 0.006, r * 0.07, r * 0.095, side * -0.14, 0, Math.PI * 2);
    c.fillStyle = skinShadow;
    c.fill();

    c.strokeStyle = ink;
    c.lineWidth = sw * 0.72;
    c.beginPath();
    c.arc(
      ex - side * r * 0.01,
      ey + r * 0.005,
      r * 0.056,
      side < 0 ? Math.PI * 0.65 : -Math.PI * 0.45,
      side < 0 ? Math.PI * 1.45 : Math.PI * 0.35
    );
    c.stroke();

    c.beginPath();
    c.moveTo(ex - side * r * 0.01, ey + r * 0.01);
    c.quadraticCurveTo(ex + side * r * 0.025, ey + r * 0.02, ex + side * r * 0.01, ey + r * 0.055);
    c.stroke();
  }

  // 2b. Friendly Rounded-Jaw Face Base
  const traceFace = () => {
    c.beginPath();
    c.moveTo(cx - r * 0.435, hy - r * 0.14);
    c.bezierCurveTo(cx - r * 0.445, hy - r * 0.56, cx + r * 0.445, hy - r * 0.56, cx + r * 0.435, hy - r * 0.14);
    c.bezierCurveTo(cx + r * 0.435, hy + r * 0.22, cx + r * 0.305, hy + r * 0.475, cx, hy + r * 0.485);
    c.bezierCurveTo(cx - r * 0.305, hy + r * 0.475, cx - r * 0.435, hy + r * 0.22, cx - r * 0.435, hy - r * 0.14);
    c.closePath();
  };

  traceFace();
  c.fillStyle = skin;
  c.fill();

  c.save();
  traceFace();
  c.clip();

  // Forehead hairline cel shadow
  c.beginPath();
  c.moveTo(cx - r * 0.46, hy - r * 0.48);
  c.lineTo(cx + r * 0.46, hy - r * 0.48);
  c.lineTo(cx + r * 0.46, hy - r * 0.28);
  c.quadraticCurveTo(cx + r * 0.15, hy - r * 0.35, cx - r * 0.1, hy - r * 0.31);
  c.quadraticCurveTo(cx - r * 0.3, hy - r * 0.22, cx - r * 0.46, hy - r * 0.16);
  c.closePath();
  c.fillStyle = skinShadow;
  c.fill();

  const blushAlpha = isMom ? 0.34 : isHype ? 0.28 : 0.12;
  c.fillStyle = `rgba(226, 128, 102, ${blushAlpha})`;
  for (const side of [-1, 1]) {
    c.beginPath();
    c.ellipse(cx + side * r * 0.265, hy + r * 0.165, r * 0.088, r * 0.046, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();

  traceFace();
  c.strokeStyle = ink;
  c.lineWidth = sw;
  c.stroke();

  // 2c. Swept-Up Wavy Charcoal-Brown Hair
  const hairSway = reducedMotion ? 0 : Math.sin(sim.t * 1.9) * r * 0.012;
  c.save();
  c.translate(hairSway, 0);

  c.beginPath();
  c.moveTo(cx - r * 0.435, hy - r * 0.03);
  c.quadraticCurveTo(cx - r * 0.56, hy - r * 0.22, cx - r * 0.54, hy - r * 0.42);
  c.quadraticCurveTo(cx - r * 0.65, hy - r * 0.56, cx - r * 0.61, hy - r * 0.70);
  c.quadraticCurveTo(cx - r * 0.52, hy - r * 0.65, cx - r * 0.49, hy - r * 0.78);
  c.quadraticCurveTo(cx - r * 0.32, hy - r * 0.76, cx - r * 0.12, hy - r * 0.85);
  c.quadraticCurveTo(cx + r * 0.12, hy - r * 0.89, cx + r * 0.28, hy - r * 0.79);
  c.quadraticCurveTo(cx + r * 0.36, hy - r * 0.84, cx + r * 0.39, hy - r * 0.72);
  c.quadraticCurveTo(cx + r * 0.51, hy - r * 0.72, cx + r * 0.52, hy - r * 0.56);
  c.quadraticCurveTo(cx + r * 0.60, hy - r * 0.48, cx + r * 0.55, hy - r * 0.31);
  c.quadraticCurveTo(cx + r * 0.52, hy - r * 0.16, cx + r * 0.435, hy - r * 0.03);
  c.quadraticCurveTo(cx + r * 0.41, hy - r * 0.22, cx + r * 0.34, hy - r * 0.33);
  c.quadraticCurveTo(cx + r * 0.22, hy - r * 0.41, cx + r * 0.03, hy - r * 0.39);
  c.quadraticCurveTo(cx - r * 0.16, hy - r * 0.40, cx - r * 0.33, hy - r * 0.31);
  c.quadraticCurveTo(cx - r * 0.41, hy - r * 0.20, cx - r * 0.435, hy - r * 0.03);
  c.closePath();

  c.fillStyle = hairDark;
  c.fill();

  c.save();
  c.clip();

  c.beginPath();
  c.moveTo(cx - r * 0.56, hy - r * 0.64);
  c.quadraticCurveTo(cx - r * 0.28, hy - r * 0.74, cx + r * 0.05, hy - r * 0.72);
  c.quadraticCurveTo(cx + r * 0.25, hy - r * 0.70, cx + r * 0.34, hy - r * 0.60);
  c.quadraticCurveTo(cx + r * 0.12, hy - r * 0.56, cx - r * 0.18, hy - r * 0.54);
  c.quadraticCurveTo(cx - r * 0.42, hy - r * 0.52, cx - r * 0.56, hy - r * 0.64);
  c.closePath();
  c.fillStyle = hairMid;
  c.fill();

  c.beginPath();
  c.moveTo(cx - r * 0.42, hy - r * 0.36);
  c.quadraticCurveTo(cx - r * 0.20, hy - r * 0.58, cx + r * 0.06, hy - r * 0.56);
  c.quadraticCurveTo(cx - r * 0.12, hy - r * 0.46, cx - r * 0.34, hy - r * 0.32);
  c.closePath();
  c.fillStyle = hairHi;
  c.fill();

  c.beginPath();
  c.moveTo(cx + r * 0.28, hy - r * 0.58);
  c.quadraticCurveTo(cx + r * 0.48, hy - r * 0.46, cx + r * 0.47, hy - r * 0.22);
  c.quadraticCurveTo(cx + r * 0.40, hy - r * 0.36, cx + r * 0.22, hy - r * 0.46);
  c.closePath();
  c.fillStyle = hairMid;
  c.fill();

  c.strokeStyle = ink;
  c.lineWidth = sw * 0.72;
  c.beginPath();
  c.moveTo(cx - r * 0.47, hy - r * 0.48);
  c.quadraticCurveTo(cx - r * 0.18, hy - r * 0.68, cx + r * 0.14, hy - r * 0.66);
  c.moveTo(cx - r * 0.35, hy - r * 0.34);
  c.quadraticCurveTo(cx - r * 0.14, hy - r * 0.54, cx + r * 0.12, hy - r * 0.50);
  c.moveTo(cx + r * 0.18, hy - r * 0.72);
  c.quadraticCurveTo(cx + r * 0.30, hy - r * 0.60, cx + r * 0.24, hy - r * 0.45);
  c.moveTo(cx + r * 0.34, hy - r * 0.56);
  c.quadraticCurveTo(cx + r * 0.47, hy - r * 0.42, cx + r * 0.45, hy - r * 0.24);
  c.stroke();

  c.restore();

  c.strokeStyle = ink;
  c.lineWidth = sw;
  c.stroke();
  c.restore();

  // 2d. Expressive Eyebrows
  const browBaseY = hy - r * 0.155;
  const leftBrowLift = isHype ? -r * 0.032 : isMom ? -r * 0.016 : isWitty ? r * 0.012 : isThinking ? r * 0.01 : 0;
  const rightBrowLift = isHype ? -r * 0.032 : isMom ? -r * 0.016 : isWitty ? -r * 0.048 : isThinking ? -r * 0.03 : 0;
  const innerMomTilt = isMom ? -r * 0.022 : 0;

  c.fillStyle = ink;
  for (const side of [-1, 1]) {
    const lift = side < 0 ? leftBrowLift : rightBrowLift;
    const bxInner = cx + side * r * 0.088;
    const bxOuter = cx + side * r * 0.315;
    const byInner = browBaseY + lift + innerMomTilt;
    const byOuter = browBaseY + r * 0.028 + lift;
    const archY = browBaseY - r * 0.035 + lift;

    c.beginPath();
    c.moveTo(bxOuter, byOuter);
    c.quadraticCurveTo(cx + side * r * 0.20, archY - r * 0.036, bxInner, byInner - r * 0.022);
    c.quadraticCurveTo(bxInner - side * r * 0.018, byInner + r * 0.01, bxInner, byInner + r * 0.028);
    c.quadraticCurveTo(cx + side * r * 0.20, archY + r * 0.014, bxOuter, byOuter + r * 0.018);
    c.closePath();
    c.fill();
  }

  // 2e. Big Crisp Expressive Eyes
  const eyeY = hy + r * 0.018;
  const eyeVis = Math.max(0.05, 1.0 - sim.blink);
  const happyArcEyes = emo === 'dance';

  for (const side of [-1, 1]) {
    const ex = cx + side * r * 0.195;
    const ew = r * 0.108;
    const eh = r * 0.114;

    if (happyArcEyes) {
      c.strokeStyle = ink;
      c.lineWidth = sw * 1.15;
      c.beginPath();
      c.arc(ex, eyeY + r * 0.03, ew * 0.88, Math.PI * 1.14, Math.PI * 1.86);
      c.stroke();
    } else if (eyeVis < 0.22) {
      c.strokeStyle = ink;
      c.lineWidth = sw * 1.08;
      c.beginPath();
      c.arc(ex, eyeY - r * 0.01, ew * 0.9, Math.PI * 0.14, Math.PI * 0.86);
      c.stroke();
    } else {
      const curH = eh * eyeVis;

      c.save();
      c.beginPath();
      c.ellipse(ex, eyeY, ew, curH, 0, 0, Math.PI * 2);
      c.fillStyle = '#FFFFFF';
      c.fill();
      c.clip();

      const gx = ex + sim.gazeX * r * 0.032;
      const gy = eyeY + sim.gazeY * r * 0.024 + r * 0.008;
      const irisR = r * (isHype ? 0.078 : 0.072);

      c.beginPath();
      c.arc(gx, gy, irisR, 0, Math.PI * 2);
      c.fillStyle = '#211712';
      c.fill();

      c.beginPath();
      c.arc(gx, gy + irisR * 0.24, irisR * 0.56, 0, Math.PI);
      c.fillStyle = 'rgba(92, 54, 34, 0.35)';
      c.fill();

      c.beginPath();
      c.arc(gx + irisR * 0.36, gy - irisR * 0.36, irisR * 0.28, 0, Math.PI * 2);
      c.fillStyle = '#FFFFFF';
      c.fill();

      c.restore();

      c.strokeStyle = ink;
      c.lineWidth = sw * 1.18;
      c.beginPath();
      c.ellipse(ex, eyeY, ew * 1.02, curH * 1.02, 0, Math.PI * 1.04, Math.PI * 1.96);
      c.stroke();

      c.strokeStyle = 'rgba(30, 22, 18, 0.14)';
      c.lineWidth = Math.max(1.1, sw * 0.3);
      c.beginPath();
      c.ellipse(ex, eyeY, ew * 0.92, curH * 0.98, 0, Math.PI * 0.18, Math.PI * 0.82);
      c.stroke();
    }
  }

  // 2f. Cute Hook Nose
  const ny = hy + r * 0.155;
  c.beginPath();
  c.ellipse(cx + r * 0.006, ny + r * 0.036, r * 0.044, r * 0.022, -0.1, 0, Math.PI * 2);
  c.fillStyle = noseShadow;
  c.fill();

  c.strokeStyle = ink;
  c.lineWidth = sw * 0.86;
  c.beginPath();
  c.moveTo(cx - r * 0.028, ny - r * 0.04);
  c.quadraticCurveTo(cx - r * 0.068, ny + r * 0.025, cx - r * 0.008, ny + r * 0.044);
  c.stroke();

  // 2g. Expressive Mouth & Smooth 2D Lip-Sync
  const my = hy + r * 0.298;
  if (voiceMuted) {
    c.strokeStyle = '#8B3B2B';
    c.lineWidth = sw * 0.85;
    c.beginPath();
    c.moveTo(cx - r * 0.055, my - r * 0.032);
    c.lineTo(cx + r * 0.055, my + r * 0.032);
    c.moveTo(cx + r * 0.055, my - r * 0.032);
    c.lineTo(cx - r * 0.055, my + r * 0.032);
    c.stroke();
  } else if (sim.mouth > 0.06) {
    const open = Math.min(1, sim.mouth);
    const mw = r * (0.115 + 0.055 * Math.max(-0.35, sim.wide));
    const mh = r * (0.042 + 0.118 * open);

    c.save();
    c.beginPath();
    c.moveTo(cx - mw, my - mh * 0.25);
    c.quadraticCurveTo(cx, my - mh * 0.42, cx + mw, my - mh * 0.25);
    c.bezierCurveTo(cx + mw * 0.96, my + mh * 0.85, cx - mw * 0.96, my + mh * 0.85, cx - mw, my - mh * 0.25);
    c.closePath();
    c.fillStyle = '#5C2225';
    c.fill();
    c.clip();

    if (open > 0.22) {
      c.fillStyle = '#FFFDF9';
      c.fillRect(cx - mw, my - mh * 0.45, mw * 2, mh * 0.38);
    }
    c.beginPath();
    c.ellipse(cx, my + mh * 0.65, mw * 0.68, mh * 0.42, 0, 0, Math.PI * 2);
    c.fillStyle = '#E07966';
    c.fill();
    c.restore();

    c.beginPath();
    c.moveTo(cx - mw, my - mh * 0.25);
    c.quadraticCurveTo(cx, my - mh * 0.42, cx + mw, my - mh * 0.25);
    c.bezierCurveTo(cx + mw * 0.96, my + mh * 0.85, cx - mw * 0.96, my + mh * 0.85, cx - mw, my - mh * 0.25);
    c.closePath();
    c.strokeStyle = ink;
    c.lineWidth = sw * 0.85;
    c.stroke();
  } else if (isHype) {
    const mw = r * 0.165;
    const mh = r * 0.11;
    c.save();
    c.beginPath();
    c.moveTo(cx - mw, my - r * 0.025);
    c.quadraticCurveTo(cx, my - r * 0.01, cx + mw, my - r * 0.025);
    c.quadraticCurveTo(cx + mw * 0.86, my + mh, cx, my + mh);
    c.quadraticCurveTo(cx - mw * 0.86, my + mh, cx - mw, my - r * 0.025);
    c.closePath();
    c.fillStyle = '#5C2225';
    c.fill();
    c.clip();

    c.fillStyle = '#FFFDF9';
    c.fillRect(cx - mw, my - r * 0.03, mw * 2, r * 0.048);

    c.beginPath();
    c.ellipse(cx, my + mh * 0.82, mw * 0.65, mh * 0.45, 0, 0, Math.PI * 2);
    c.fillStyle = '#E07966';
    c.fill();
    c.restore();

    c.beginPath();
    c.moveTo(cx - mw, my - r * 0.025);
    c.quadraticCurveTo(cx, my - r * 0.01, cx + mw, my - r * 0.025);
    c.quadraticCurveTo(cx + mw * 0.86, my + mh, cx, my + mh);
    c.quadraticCurveTo(cx - mw * 0.86, my + mh, cx - mw, my - r * 0.025);
    c.closePath();
    c.strokeStyle = ink;
    c.lineWidth = sw * 0.88;
    c.stroke();
  } else if (isWitty) {
    c.strokeStyle = ink;
    c.lineWidth = sw * 0.92;
    c.beginPath();
    c.moveTo(cx - r * 0.115, my + r * 0.018);
    c.quadraticCurveTo(cx + r * 0.03, my + r * 0.038, cx + r * 0.145, my - r * 0.038);
    c.stroke();
  } else if (isThinking) {
    c.strokeStyle = ink;
    c.lineWidth = sw * 0.88;
    c.beginPath();
    c.moveTo(cx - r * 0.085, my + r * 0.01);
    c.quadraticCurveTo(cx, my + r * 0.025, cx + r * 0.085, my - r * 0.01);
    c.stroke();
  } else {
    const smileW = isMom ? r * 0.165 : r * 0.15;
    const smileDrop = isMom ? r * 0.072 : r * 0.062;
    c.strokeStyle = ink;
    c.lineWidth = sw * 0.94;
    c.beginPath();
    c.moveTo(cx - smileW, my - r * 0.018);
    c.quadraticCurveTo(cx, my + smileDrop, cx + smileW, my - r * 0.018);
    c.stroke();
  }

  c.restore(); // end head tilt transform

  paintPersonaMicroAccent(c, cx, hy, r, priHex, sim, isMom, isHype, reducedMotion);
  c.restore();
}

/**
 * Variant 2 ("curly"):
 * Transparent background-free floating 2D character inspired by the user's
 * curly-hair portrait: lush dark espresso-brown curly hair, warm rich brown skin
 * with cel shadows, big bright expressive eyes with white catchlights, rounded
 * button nose, joyful broad toothy smile / animated lip-sync, and iconic ivory &
 * dark charcoal raglan baseball tee — floating seamlessly like HerbaRAJ.
 */
export function paintSivamCurly2D(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  priHex: string,
  sim: Sivam2DSimState,
  emo: AvatarEmotion,
  moodMode: SivamMoodMode | null,
  speaking: boolean,
  voiceMuted: boolean,
  reducedMotion: boolean
) {
  const ink = '#19100A';
  const skin = '#A16235';
  const skinShadow = '#824922';
  const hairDark = '#291B12';
  const hairMid = '#3C291C';
  const hairLight = '#4C3525';
  const teeIvory = '#F4EDDA';
  const teeFold = '#DDD3BA';
  const teeSleeve = '#352E2A';

  const sw = Math.max(2.1, r * 0.042);
  const breath = reducedMotion ? 0 : Math.sin(sim.t * 1.6) * r * 0.012;
  const hy = cy - r * 0.08 + (reducedMotion ? 0 : sim.bob * r * 0.85) + breath;

  const isMom = moodMode === 1 || emo === 'caring';
  const isHype = moodMode === 2 || emo === 'happy' || emo === 'excited' || emo === 'dance';
  const isWitty = moodMode === 3;
  const isThinking = emo === 'thinking';

  const tiltDeg = reducedMotion
    ? 0
    : isWitty
    ? -3.0 + Math.sin(sim.t * 1.4) * 0.8
    : isMom
    ? 2.6 + Math.sin(sim.t * 1.1) * 0.7
    : isHype
    ? Math.sin(sim.t * 3.2) * 2.5
    : speaking
    ? Math.sin(sim.t * 2.4) * 1.4
    : Math.sin(sim.t * 0.9) * 0.9;
  const tiltRad = (tiltDeg * Math.PI) / 180;

  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';

  // ── 1. Clean Transparent Floating Raglan Baseball Tee (No Backdrop Circle!) ──
  const torsoY = hy + r * 0.56;
  const shoulderY = hy + r * 0.72;
  const bottomY = hy + r * 0.95;

  const traceTorso = () => {
    c.beginPath();
    c.moveTo(cx - r * 0.69, bottomY - r * 0.04);
    c.quadraticCurveTo(cx - r * 0.68, shoulderY + r * 0.01, cx - r * 0.44, torsoY + r * 0.065);
    c.quadraticCurveTo(cx - r * 0.29, torsoY + r * 0.01, cx - r * 0.21, torsoY);
    c.lineTo(cx + r * 0.21, torsoY);
    c.quadraticCurveTo(cx + r * 0.29, torsoY + r * 0.01, cx + r * 0.44, torsoY + r * 0.065);
    c.quadraticCurveTo(cx + r * 0.68, shoulderY + r * 0.01, cx + r * 0.69, bottomY - r * 0.04);
    c.quadraticCurveTo(cx + r * 0.42, bottomY + r * 0.11, cx, bottomY + r * 0.12);
    c.quadraticCurveTo(cx - r * 0.42, bottomY + r * 0.11, cx - r * 0.69, bottomY - r * 0.04);
    c.closePath();
  };

  traceTorso();
  c.fillStyle = teeIvory;
  c.fill();

  // Clip raglan dark sleeves & subtle shirt fold lines cleanly inside torso
  c.save();
  traceTorso();
  c.clip();

  // Left dark charcoal raglan sleeve
  c.beginPath();
  c.moveTo(cx - r * 0.27, torsoY - r * 0.02);
  c.quadraticCurveTo(cx - r * 0.44, torsoY + r * 0.24, cx - r * 0.53, bottomY + r * 0.14);
  c.lineTo(cx - r * 0.76, bottomY + r * 0.14);
  c.lineTo(cx - r * 0.76, torsoY - r * 0.05);
  c.closePath();
  c.fillStyle = teeSleeve;
  c.fill();
  c.strokeStyle = ink;
  c.lineWidth = sw * 0.85;
  c.stroke();

  // Right dark charcoal raglan sleeve
  c.beginPath();
  c.moveTo(cx + r * 0.27, torsoY - r * 0.02);
  c.quadraticCurveTo(cx + r * 0.44, torsoY + r * 0.24, cx + r * 0.53, bottomY + r * 0.14);
  c.lineTo(cx + r * 0.76, bottomY + r * 0.14);
  c.lineTo(cx + r * 0.76, torsoY - r * 0.05);
  c.closePath();
  c.fillStyle = teeSleeve;
  c.fill();
  c.strokeStyle = ink;
  c.lineWidth = sw * 0.85;
  c.stroke();

  // Subtle fabric fold accents on ivory chest (matching reference artwork)
  c.strokeStyle = teeFold;
  c.lineWidth = Math.max(1.8, sw * 0.65);
  c.beginPath();
  c.moveTo(cx + r * 0.02, torsoY + r * 0.34);
  c.quadraticCurveTo(cx + r * 0.11, torsoY + r * 0.29, cx + r * 0.18, torsoY + r * 0.22);
  c.stroke();

  c.restore();

  // Bold ink outer outline around raglan shirt
  traceTorso();
  c.strokeStyle = ink;
  c.lineWidth = sw;
  c.stroke();

  // Dark charcoal-brown crewneck collar ring
  c.beginPath();
  c.moveTo(cx - r * 0.31, torsoY + r * 0.03);
  c.quadraticCurveTo(cx, torsoY + r * 0.31, cx + r * 0.31, torsoY + r * 0.03);
  c.quadraticCurveTo(cx + r * 0.23, torsoY - r * 0.03, cx + r * 0.185, torsoY - r * 0.02);
  c.quadraticCurveTo(cx, torsoY + r * 0.175, cx - r * 0.185, torsoY - r * 0.02);
  c.quadraticCurveTo(cx - r * 0.23, torsoY - r * 0.03, cx - r * 0.31, torsoY + r * 0.03);
  c.closePath();
  c.fillStyle = teeSleeve;
  c.fill();
  c.strokeStyle = ink;
  c.lineWidth = sw * 0.92;
  c.stroke();

  // Neck
  c.beginPath();
  c.moveTo(cx - r * 0.18, hy + r * 0.34);
  c.lineTo(cx - r * 0.2, torsoY + r * 0.03);
  c.quadraticCurveTo(cx, torsoY + r * 0.18, cx + r * 0.2, torsoY + r * 0.03);
  c.lineTo(cx + r * 0.18, hy + r * 0.34);
  c.closePath();
  c.fillStyle = skin;
  c.fill();

  // Deeper warm neck shadow under chin
  c.beginPath();
  c.moveTo(cx - r * 0.19, hy + r * 0.43);
  c.quadraticCurveTo(cx, hy + r * 0.59, cx + r * 0.19, hy + r * 0.43);
  c.lineTo(cx + r * 0.185, hy + r * 0.34);
  c.lineTo(cx - r * 0.185, hy + r * 0.34);
  c.closePath();
  c.fillStyle = skinShadow;
  c.fill();

  c.beginPath();
  c.moveTo(cx - r * 0.18, hy + r * 0.4);
  c.lineTo(cx - r * 0.2, torsoY + r * 0.03);
  c.moveTo(cx + r * 0.18, hy + r * 0.4);
  c.lineTo(cx + r * 0.2, torsoY + r * 0.03);
  c.strokeStyle = ink;
  c.lineWidth = sw * 0.92;
  c.stroke();

  // ── 2. Animated Head Group ──
  c.save();
  c.translate(cx, hy + r * 0.18);
  c.rotate(tiltRad);
  c.translate(-cx, -(hy + r * 0.18));

  // 2a. Back Curly Afro Hair Silhouette (lush scalloped organic curls!)
  const hairBounce = reducedMotion ? 0 : Math.sin(sim.t * 1.8) * r * 0.008;
  c.save();
  c.translate(0, hairBounce);

  // Scalloped curl puffs forming the rich rounded afro silhouette from the reference
  const curlPuffs: Array<[number, number, number]> = [
    [-0.47, -0.14, 0.11],
    [-0.51, -0.27, 0.12],
    [-0.53, -0.41, 0.135],
    [-0.48, -0.55, 0.145],
    [-0.37, -0.68, 0.155],
    [-0.22, -0.77, 0.16],
    [-0.05, -0.81, 0.165],
    [0.12, -0.79, 0.16],
    [0.28, -0.72, 0.155],
    [0.41, -0.61, 0.145],
    [0.49, -0.47, 0.135],
    [0.51, -0.32, 0.125],
    [0.47, -0.18, 0.11],
  ];

  // Outer bold ink ring for curl puffs (drawn first so interior merges smoothly!)
  c.fillStyle = ink;
  for (const [px, py, pr] of curlPuffs) {
    c.beginPath();
    c.arc(cx + px * r, hy + py * r, pr * r + sw * 0.96, 0, Math.PI * 2);
    c.fill();
  }
  c.beginPath();
  c.ellipse(cx, hy - r * 0.45, r * 0.49 + sw * 0.85, r * 0.38 + sw * 0.85, 0, 0, Math.PI * 2);
  c.fill();

  // Rich dark espresso hair fill
  c.fillStyle = hairDark;
  for (const [px, py, pr] of curlPuffs) {
    c.beginPath();
    c.arc(cx + px * r, hy + py * r, pr * r, 0, Math.PI * 2);
    c.fill();
  }
  c.beginPath();
  c.ellipse(cx, hy - r * 0.45, r * 0.485, r * 0.375, 0, 0, Math.PI * 2);
  c.fill();

  // Warm espresso curl highlight clusters inside the crown (just like reference texture!)
  const innerCurls: Array<[number, number, number, string]> = [
    [-0.34, -0.58, 0.11, hairMid],
    [-0.17, -0.68, 0.12, hairLight],
    [0.02, -0.71, 0.125, hairMid],
    [0.21, -0.66, 0.115, hairLight],
    [0.35, -0.53, 0.105, hairMid],
    [-0.25, -0.48, 0.105, hairMid],
    [-0.06, -0.54, 0.115, hairLight],
    [0.14, -0.52, 0.11, hairMid],
    [0.29, -0.42, 0.095, hairLight],
    [-0.39, -0.41, 0.095, hairMid],
  ];
  for (const [px, py, pr, col] of innerCurls) {
    c.beginPath();
    c.arc(cx + px * r, hy + py * r, pr * r, 0, Math.PI * 2);
    c.fillStyle = col;
    c.fill();
  }

  // Subtle dark curl accent arcs giving cozy hand-drawn curly texture
  c.strokeStyle = 'rgba(25, 16, 10, 0.58)';
  c.lineWidth = sw * 0.52;
  for (const [px, py, pr] of innerCurls.slice(0, 7)) {
    c.beginPath();
    c.arc(cx + px * r, hy + py * r, pr * r * 0.72, Math.PI * 1.1, Math.PI * 1.9);
    c.stroke();
  }

  c.restore();

  // 2b. Rounded Ears with curved inner fold lines
  for (const side of [-1, 1]) {
    const ex = cx + side * r * 0.435;
    const ey = hy + r * 0.065;

    c.beginPath();
    c.ellipse(ex, ey, r * 0.105, r * 0.14, side * -0.16, 0, Math.PI * 2);
    c.fillStyle = skin;
    c.fill();
    c.strokeStyle = ink;
    c.lineWidth = sw;
    c.stroke();

    c.beginPath();
    c.ellipse(ex - side * r * 0.008, ey + r * 0.006, r * 0.062, r * 0.09, side * -0.16, 0, Math.PI * 2);
    c.fillStyle = skinShadow;
    c.fill();

    c.strokeStyle = ink;
    c.lineWidth = sw * 0.7;
    c.beginPath();
    c.arc(
      ex - side * r * 0.008,
      ey + r * 0.004,
      r * 0.052,
      side < 0 ? Math.PI * 0.65 : -Math.PI * 0.45,
      side < 0 ? Math.PI * 1.45 : Math.PI * 0.35
    );
    c.stroke();

    c.beginPath();
    c.moveTo(ex - side * r * 0.01, ey + r * 0.012);
    c.quadraticCurveTo(ex + side * r * 0.022, ey + r * 0.022, ex + side * r * 0.008, ey + r * 0.055);
    c.stroke();
  }

  // 2c. Warm Friendly Oval Face Base
  const traceFace = () => {
    c.beginPath();
    c.moveTo(cx - r * 0.415, hy - r * 0.13);
    c.bezierCurveTo(cx - r * 0.425, hy - r * 0.52, cx + r * 0.425, hy - r * 0.52, cx + r * 0.415, hy - r * 0.13);
    c.bezierCurveTo(cx + r * 0.415, hy + r * 0.22, cx + r * 0.29, hy + r * 0.47, cx, hy + r * 0.485);
    c.bezierCurveTo(cx - r * 0.29, hy + r * 0.47, cx - r * 0.415, hy + r * 0.22, cx - r * 0.415, hy - r * 0.13);
    c.closePath();
  };

  traceFace();
  c.fillStyle = skin;
  c.fill();

  // Forehead hairline cel shadow & subtle warm cheek glow
  c.save();
  traceFace();
  c.clip();

  c.beginPath();
  c.moveTo(cx - r * 0.45, hy - r * 0.48);
  c.lineTo(cx + r * 0.45, hy - r * 0.48);
  c.lineTo(cx + r * 0.45, hy - r * 0.28);
  c.quadraticCurveTo(cx, hy - r * 0.34, cx - r * 0.45, hy - r * 0.28);
  c.closePath();
  c.fillStyle = skinShadow;
  c.fill();

  if (isMom || isHype) {
    c.fillStyle = isMom ? 'rgba(226, 114, 84, 0.24)' : 'rgba(232, 132, 92, 0.18)';
    for (const side of [-1, 1]) {
      c.beginPath();
      c.ellipse(cx + side * r * 0.26, hy + r * 0.16, r * 0.085, r * 0.044, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.restore();

  traceFace();
  c.strokeStyle = ink;
  c.lineWidth = sw;
  c.stroke();

  // 2d. Foreground Scalloped Curly Hairline & Crisp Tapered Sideburns (over top of forehead!)
  c.save();
  c.translate(0, hairBounce * 0.6);

  // Tapered left & right sideburns hugging temples cleanly down to ear top
  c.fillStyle = hairDark;
  c.strokeStyle = ink;
  c.lineWidth = sw * 0.85;
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(cx + side * r * 0.425, hy - r * 0.34);
    c.quadraticCurveTo(cx + side * r * 0.435, hy - r * 0.15, cx + side * r * 0.415, hy - r * 0.03);
    c.quadraticCurveTo(cx + side * r * 0.375, hy - r * 0.12, cx + side * r * 0.355, hy - r * 0.28);
    c.closePath();
    c.fill();
    c.stroke();
  }

  // Soft scalloped curly forehead edge overlapping top of face
  const frontCurls: Array<[number, number, number]> = [
    [-0.35, -0.34, 0.085],
    [-0.22, -0.39, 0.09],
    [-0.07, -0.415, 0.095],
    [0.08, -0.415, 0.095],
    [0.23, -0.39, 0.09],
    [0.35, -0.34, 0.085],
  ];
  c.fillStyle = ink;
  for (const [px, py, pr] of frontCurls) {
    c.beginPath();
    c.arc(cx + px * r, hy + py * r, pr * r + sw * 0.7, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = hairDark;
  for (const [px, py, pr] of frontCurls) {
    c.beginPath();
    c.arc(cx + px * r, hy + py * r, pr * r, 0, Math.PI * 2);
    c.fill();
  }
  // Smooth blend patch over forehead-crown seam so curls merge seamlessly with hair mass
  c.beginPath();
  c.ellipse(cx, hy - r * 0.46, r * 0.42, r * 0.12, 0, 0, Math.PI * 2);
  c.fillStyle = hairDark;
  c.fill();
  c.restore();

  // 2e. Thick Friendly Arched Eyebrows
  const browBaseY = hy - r * 0.165;
  const leftBrowLift = isHype ? -r * 0.032 : isMom ? -r * 0.015 : isWitty ? r * 0.012 : isThinking ? r * 0.01 : 0;
  const rightBrowLift = isHype ? -r * 0.032 : isMom ? -r * 0.015 : isWitty ? -r * 0.05 : isThinking ? -r * 0.03 : 0;
  const innerMomTilt = isMom ? -r * 0.022 : 0;

  c.fillStyle = ink;
  for (const side of [-1, 1]) {
    const lift = side < 0 ? leftBrowLift : rightBrowLift;
    const bxInner = cx + side * r * 0.085;
    const bxOuter = cx + side * r * 0.305;
    const byInner = browBaseY + lift + innerMomTilt;
    const byOuter = browBaseY + r * 0.036 + lift;
    const archY = browBaseY - r * 0.038 + lift;

    c.beginPath();
    c.moveTo(bxOuter, byOuter);
    c.quadraticCurveTo(cx + side * r * 0.195, archY - r * 0.036, bxInner, byInner - r * 0.022);
    c.quadraticCurveTo(bxInner - side * r * 0.016, byInner + r * 0.01, bxInner, byInner + r * 0.026);
    c.quadraticCurveTo(cx + side * r * 0.195, archY + r * 0.012, bxOuter, byOuter + r * 0.02);
    c.closePath();
    c.fill();
  }

  // 2f. Big Expressive Bright Almond-Round Eyes (from reference)
  const eyeY = hy + r * 0.015;
  const eyeVis = Math.max(0.05, 1.0 - sim.blink);
  const happyArcEyes = emo === 'dance';

  for (const side of [-1, 1]) {
    const ex = cx + side * r * 0.188;
    const ew = r * 0.106;
    const eh = r * 0.104;

    if (happyArcEyes) {
      c.strokeStyle = ink;
      c.lineWidth = sw * 1.15;
      c.beginPath();
      c.arc(ex, eyeY + r * 0.028, ew * 0.88, Math.PI * 1.14, Math.PI * 1.86);
      c.stroke();
    } else if (eyeVis < 0.22) {
      c.strokeStyle = ink;
      c.lineWidth = sw * 1.08;
      c.beginPath();
      c.arc(ex, eyeY - r * 0.008, ew * 0.9, Math.PI * 0.14, Math.PI * 0.86);
      c.stroke();
    } else {
      const curH = eh * eyeVis;

      c.save();
      c.beginPath();
      c.ellipse(ex, eyeY, ew, curH, 0, 0, Math.PI * 2);
      c.fillStyle = '#FFFFFF';
      c.fill();
      c.clip();

      const gx = ex + sim.gazeX * r * 0.03;
      const gy = eyeY + sim.gazeY * r * 0.022 + r * 0.008;
      const irisR = r * (isHype ? 0.072 : 0.067);

      c.beginPath();
      c.arc(gx, gy, irisR, 0, Math.PI * 2);
      c.fillStyle = '#21140C';
      c.fill();

      // Subtle warm brown iris glow
      c.beginPath();
      c.arc(gx, gy + irisR * 0.24, irisR * 0.52, 0, Math.PI);
      c.fillStyle = 'rgba(116, 68, 36, 0.42)';
      c.fill();

      // Crisp white specular catchlight
      c.beginPath();
      c.arc(gx + irisR * 0.34, gy - irisR * 0.34, irisR * 0.27, 0, Math.PI * 2);
      c.fillStyle = '#FFFFFF';
      c.fill();

      c.restore();

      // Crisp full upper/outer eye outline matching reference artwork
      c.strokeStyle = ink;
      c.lineWidth = sw * 1.08;
      c.beginPath();
      c.ellipse(ex, eyeY, ew * 1.01, curH * 1.01, 0, Math.PI * 1.0, Math.PI * 2.02);
      c.stroke();

      c.strokeStyle = 'rgba(25, 16, 10, 0.42)';
      c.lineWidth = Math.max(1.3, sw * 0.45);
      c.beginPath();
      c.ellipse(ex, eyeY, ew * 0.98, curH * 0.98, 0, Math.PI * 0.14, Math.PI * 0.86);
      c.stroke();
    }
  }

  // 2g. Friendly Rounded Button Nose (matching reference!)
  const ny = hy + r * 0.15;
  c.beginPath();
  c.ellipse(cx, ny + r * 0.022, r * 0.078, r * 0.044, 0, 0, Math.PI * 2);
  c.fillStyle = skinShadow;
  c.fill();

  c.beginPath();
  c.ellipse(cx, ny + r * 0.008, r * 0.074, r * 0.04, 0, 0, Math.PI * 2);
  c.fillStyle = skin;
  c.fill();

  c.strokeStyle = ink;
  c.lineWidth = sw * 0.82;
  c.beginPath();
  c.arc(cx, ny + r * 0.006, r * 0.072, Math.PI * 1.15, Math.PI * 1.85);
  c.stroke();
  c.beginPath();
  c.moveTo(cx - r * 0.072, ny + r * 0.02);
  c.quadraticCurveTo(cx - r * 0.088, ny + r * 0.048, cx - r * 0.045, ny + r * 0.052);
  c.moveTo(cx + r * 0.072, ny + r * 0.02);
  c.quadraticCurveTo(cx + r * 0.088, ny + r * 0.048, cx + r * 0.045, ny + r * 0.052);
  c.stroke();

  // 2h. Joyful Broad Smile & Smooth Animated 2D Lip-Sync
  const my = hy + r * 0.295;
  if (voiceMuted) {
    c.strokeStyle = '#E9DCC8';
    c.lineWidth = sw * 0.85;
    c.beginPath();
    c.moveTo(cx - r * 0.055, my - r * 0.032);
    c.lineTo(cx + r * 0.055, my + r * 0.032);
    c.moveTo(cx + r * 0.055, my - r * 0.032);
    c.lineTo(cx - r * 0.055, my + r * 0.032);
    c.stroke();
  } else if (sim.mouth > 0.06) {
    const open = Math.min(1, sim.mouth);
    const mw = r * (0.135 + 0.06 * Math.max(-0.35, sim.wide));
    const mh = r * (0.048 + 0.122 * open);

    c.save();
    c.beginPath();
    c.moveTo(cx - mw, my - mh * 0.24);
    c.quadraticCurveTo(cx, my - mh * 0.34, cx + mw, my - mh * 0.24);
    c.bezierCurveTo(cx + mw * 0.94, my + mh * 0.88, cx - mw * 0.94, my + mh * 0.88, cx - mw, my - mh * 0.24);
    c.closePath();
    c.fillStyle = '#4B1D1B';
    c.fill();
    c.clip();

    if (open > 0.2) {
      c.fillStyle = '#FFFDF9';
      c.fillRect(cx - mw, my - mh * 0.42, mw * 2, mh * 0.4);
    }
    c.beginPath();
    c.ellipse(cx, my + mh * 0.68, mw * 0.68, mh * 0.42, 0, 0, Math.PI * 2);
    c.fillStyle = '#DC7460';
    c.fill();
    c.restore();

    c.beginPath();
    c.moveTo(cx - mw, my - mh * 0.24);
    c.quadraticCurveTo(cx, my - mh * 0.34, cx + mw, my - mh * 0.24);
    c.bezierCurveTo(cx + mw * 0.94, my + mh * 0.88, cx - mw * 0.94, my + mh * 0.88, cx - mw, my - mh * 0.24);
    c.closePath();
    c.strokeStyle = ink;
    c.lineWidth = sw * 0.85;
    c.stroke();
  } else if (isWitty) {
    // Charming crooked side-smirk
    c.strokeStyle = ink;
    c.lineWidth = sw * 0.92;
    c.beginPath();
    c.moveTo(cx - r * 0.125, my + r * 0.016);
    c.quadraticCurveTo(cx + r * 0.03, my + r * 0.036, cx + r * 0.155, my - r * 0.038);
    c.stroke();
  } else if (isMom) {
    // Soft gentle closed reassuring smile
    c.strokeStyle = ink;
    c.lineWidth = sw * 0.94;
    c.beginPath();
    c.moveTo(cx - r * 0.165, my - r * 0.014);
    c.quadraticCurveTo(cx, my + r * 0.072, cx + r * 0.165, my - r * 0.014);
    c.stroke();
  } else if (isThinking) {
    c.strokeStyle = ink;
    c.lineWidth = sw * 0.88;
    c.beginPath();
    c.moveTo(cx - r * 0.095, my + r * 0.01);
    c.quadraticCurveTo(cx, my + r * 0.025, cx + r * 0.095, my - r * 0.01);
    c.stroke();
  } else {
    // Signature big warm joyful toothy smile from the reference portrait!
    const mw = r * (isHype ? 0.215 : 0.195);
    const mh = r * (isHype ? 0.115 : 0.096);

    c.save();
    c.beginPath();
    c.moveTo(cx - mw, my - r * 0.024);
    c.quadraticCurveTo(cx, my + r * 0.018, cx + mw, my - r * 0.024);
    c.quadraticCurveTo(cx + mw * 0.78, my + mh, cx, my + mh);
    c.quadraticCurveTo(cx - mw * 0.78, my + mh, cx - mw, my - r * 0.024);
    c.closePath();
    c.fillStyle = '#FFFDF9';
    c.fill();
    c.clip();

    // Subtle crisp tooth-row separation line (just like reference!)
    c.strokeStyle = 'rgba(40, 26, 18, 0.22)';
    c.lineWidth = Math.max(1.1, sw * 0.32);
    c.beginPath();
    c.moveTo(cx - mw * 0.9, my + mh * 0.44);
    c.quadraticCurveTo(cx, my + mh * 0.62, cx + mw * 0.9, my + mh * 0.44);
    c.stroke();
    c.restore();

    // Crisp outer smile border + charming smile dimple corners
    c.beginPath();
    c.moveTo(cx - mw, my - r * 0.024);
    c.quadraticCurveTo(cx, my + r * 0.018, cx + mw, my - r * 0.024);
    c.quadraticCurveTo(cx + mw * 0.78, my + mh, cx, my + mh);
    c.quadraticCurveTo(cx - mw * 0.78, my + mh, cx - mw, my - r * 0.024);
    c.closePath();
    c.strokeStyle = ink;
    c.lineWidth = sw * 0.88;
    c.stroke();

    // Subtle corner cheek-smile creases
    c.strokeStyle = ink;
    c.lineWidth = sw * 0.62;
    c.beginPath();
    c.moveTo(cx - mw - r * 0.018, my - r * 0.036);
    c.quadraticCurveTo(cx - mw + r * 0.008, my - r * 0.018, cx - mw + r * 0.01, my - r * 0.004);
    c.moveTo(cx + mw + r * 0.018, my - r * 0.036);
    c.quadraticCurveTo(cx + mw - r * 0.008, my - r * 0.018, cx + mw - r * 0.01, my - r * 0.004);
    c.stroke();
  }

  c.restore(); // end head tilt transform

  paintPersonaMicroAccent(c, cx, hy, r, priHex, sim, isMom, isHype, reducedMotion);
  c.restore();
}

/**
 * Unified dispatcher painting Anbu's built-in expressive 2D illustrated companion avatars.
 */
export function paintSivamVariant2D(
  variant: Sivam2DVariant,
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  priHex: string,
  sim: Sivam2DSimState,
  emo: AvatarEmotion,
  moodMode: SivamMoodMode | null,
  speaking: boolean,
  voiceMuted: boolean,
  reducedMotion: boolean
) {
  if (variant === 'curly') {
    paintSivamCurly2D(c, cx, cy, r, priHex, sim, emo, moodMode, speaking, voiceMuted, reducedMotion);
  } else if (variant === 'anu') {
    paintSivamAnu2D(c, cx, cy, r, priHex, sim, emo, moodMode, speaking, voiceMuted, reducedMotion);
  } else if (variant === 'lux') {
    paintSivamLux2D(c, cx, cy, r, priHex, sim, emo, moodMode, speaking, voiceMuted, reducedMotion);
  } else if (variant === 'bob') {
    paintSivamBob2D(c, cx, cy, r, priHex, sim, emo, moodMode, speaking, voiceMuted, reducedMotion);
  } else {
    paintSivam2D(c, cx, cy, r, priHex, sim, emo, moodMode, speaking, voiceMuted, reducedMotion);
  }
}
