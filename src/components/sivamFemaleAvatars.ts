import type { AvatarEmotion, SivamMoodMode } from '../types';
import type { Sivam2DSimState } from './sivam2dCharacter';

/**
 * Helper to draw a crisp 4-point editorial sparkle star.
 */
function drawFourPointSparkle(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string | null,
  stroke: string | null,
  lineWidth = 1.5
) {
  c.beginPath();
  c.moveTo(x, y - ry);
  c.quadraticCurveTo(x + rx * 0.16, y - ry * 0.16, x + rx, y);
  c.quadraticCurveTo(x + rx * 0.16, y + ry * 0.16, x, y + ry);
  c.quadraticCurveTo(x - rx * 0.16, y + ry * 0.16, x - rx, y);
  c.quadraticCurveTo(x - rx * 0.16, y - ry * 0.16, x, y - ry);
  c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lineWidth;
    c.stroke();
  }
}

/**
 * Helper to draw a cute 5-point hand-drawn star (for Anu's starry monochrome sweater).
 */
function drawTinyStar(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  innerR: number,
  rot: number,
  fill: string
) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? outerR : innerR;
    const ang = (i * Math.PI) / 5 - Math.PI / 2;
    const px = Math.cos(ang) * rad;
    const py = Math.sin(ang) * rad;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.restore();
}

/**
 * Variant 3 ("anu"):
 * Monochrome Indian female avatar crafted in crisp black-and-white editorial ink
 * matching Arun's floating-bust proportions:
 * - Voluminous pitch-black wavy hair with delicate white strand lines
 * - Iconic teardrop black forehead bindi
 * - Expressive monochrome winged eyes + cute `//` ink blush hatches
 * - Visible right ear with black stud & swaying white teardrop pearl earring
 * - Bold solid-black chin shadow + delicate collarbones + starry black scoop-neck top
 * - Floating twinkling 4-point sparkles
 */
export function paintSivamAnu2D(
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
  const ink = '#0D0E12';
  const paper = '#FAF9F6';
  const subtleRim = 'rgba(255, 255, 255, 0.22)';
  const mouthDark = '#232428';

  const sw = Math.max(2.0, r * 0.036);
  const breath = reducedMotion ? 0 : Math.sin(sim.t * 1.6) * r * 0.012;
  const hy = cy - r * 0.08 + (reducedMotion ? 0 : sim.bob * r * 0.85) + breath;

  const isMom = moodMode === 1 || emo === 'caring';
  const isHype = moodMode === 2 || emo === 'happy' || emo === 'excited' || emo === 'dance';
  const isWitty = moodMode === 3;
  const isThinking = emo === 'thinking';

  const tiltDeg = reducedMotion
    ? 0
    : isWitty
    ? -2.8 + Math.sin(sim.t * 1.4) * 0.7
    : isMom
    ? 2.6 + Math.sin(sim.t * 1.1) * 0.7
    : isHype
    ? Math.sin(sim.t * 3.1) * 2.3
    : speaking
    ? Math.sin(sim.t * 2.3) * 1.3
    : Math.sin(sim.t * 0.9) * 0.9;
  const tiltRad = (tiltDeg * Math.PI) / 180;
  const hairSway = reducedMotion ? 0 : Math.sin(sim.t * 1.5) * r * 0.015;

  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';

  // Subtle luminous studio mist behind dark ink hair so silhouette pops cleanly on dark stage
  const halo = c.createRadialGradient(cx, hy + r * 0.05, r * 0.25, cx, hy + r * 0.05, r * 1.25);
  halo.addColorStop(0, speaking ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.09)');
  halo.addColorStop(0.65, 'rgba(255,255,255,0.03)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = halo;
  c.beginPath();
  c.arc(cx, hy + r * 0.05, r * 1.25, 0, Math.PI * 2);
  c.fill();

  // ── 1. Voluminous Pitch-Black Flowing Wavy Back Hair ──
  const traceBackHair = () => {
    c.beginPath();
    c.moveTo(cx + r * 0.03, hy - r * 0.84);
    c.bezierCurveTo(cx - r * 0.42, hy - r * 0.86, cx - r * 0.64, hy - r * 0.44, cx - r * 0.72, hy - r * 0.04);
    c.bezierCurveTo(cx - r * 0.78, hy + r * 0.14, cx - r * 0.68, hy + r * 0.24, cx - r * 0.76 + hairSway, hy + r * 0.38);
    c.bezierCurveTo(cx - r * 0.88 + hairSway, hy + r * 0.56, cx - r * 0.78 + hairSway, hy + r * 0.76, cx - r * 0.66 + hairSway, hy + r * 0.88);
    c.quadraticCurveTo(cx, hy + r * 1.02, cx + r * 0.68 + hairSway, hy + r * 0.86);
    c.bezierCurveTo(cx + r * 0.86 + hairSway, hy + r * 0.66, cx + r * 0.84 + hairSway, hy + r * 0.42, cx + r * 0.7 + hairSway, hy + r * 0.22);
    c.bezierCurveTo(cx + r * 0.74, hy - r * 0.02, cx + r * 0.64, hy - r * 0.42, cx + r * 0.5, hy - r * 0.64);
    c.bezierCurveTo(cx + r * 0.36, hy - r * 0.84, cx + r * 0.18, hy - r * 0.86, cx + r * 0.03, hy - r * 0.84);
    c.closePath();
  };
  traceBackHair();
  c.fillStyle = ink;
  c.fill();
  c.strokeStyle = subtleRim;
  c.lineWidth = Math.max(1.2, sw * 0.45);
  c.stroke();

  // Signature cheeky hair curl flick peeking out on the left cheek level
  c.fillStyle = ink;
  c.beginPath();
  c.moveTo(cx - r * 0.71, hy + r * 0.16);
  c.quadraticCurveTo(cx - r * 0.84 + hairSway, hy + r * 0.28, cx - r * 0.89 + hairSway, hy + r * 0.22);
  c.quadraticCurveTo(cx - r * 0.8 + hairSway, hy + r * 0.36, cx - r * 0.68 + hairSway, hy + r * 0.32);
  c.closePath();
  c.fill();

  // ── 2. Starry Black Scoop-Neck Sweater Bust (Floating Cleanly) ──
  const torsoY = hy + r * 0.56;
  const shoulderY = hy + r * 0.72;
  const bottomY = hy + r * 0.96;

  const traceTorso = () => {
    c.beginPath();
    c.moveTo(cx - r * 0.74, bottomY - r * 0.02);
    c.quadraticCurveTo(cx - r * 0.72, shoulderY + r * 0.01, cx - r * 0.46, torsoY + r * 0.09);
    c.lineTo(cx + r * 0.46, torsoY + r * 0.09);
    c.quadraticCurveTo(cx + r * 0.72, shoulderY + r * 0.01, cx + r * 0.74, bottomY - r * 0.02);
    c.quadraticCurveTo(cx + r * 0.44, bottomY + r * 0.11, cx, bottomY + r * 0.12);
    c.quadraticCurveTo(cx - r * 0.44, bottomY + r * 0.11, cx - r * 0.74, bottomY - r * 0.02);
    c.closePath();
  };

  traceTorso();
  c.fillStyle = ink;
  c.fill();
  c.strokeStyle = subtleRim;
  c.lineWidth = Math.max(1.2, sw * 0.42);
  c.stroke();

  // Clip crisp white stars & celestial dots inside the starry black sweater
  c.save();
  traceTorso();
  c.clip();
  const twinkle = reducedMotion ? 1 : 0.78 + 0.22 * Math.sin(sim.t * 3.1);
  // Charming hand-drawn white stars on lower left & center-bottom
  drawTinyStar(c, cx - r * 0.52, bottomY - r * 0.02, r * 0.068, r * 0.036, -0.22, paper);
  drawTinyStar(c, cx - r * 0.06, bottomY + r * 0.02, r * 0.046, r * 0.021, 0.12, paper);
  // Celestial white constellation dots across sweater
  const starDots: Array<[number, number, number]> = [
    [-0.62, 0.84, 0.013],
    [-0.38, 0.98, 0.014],
    [-0.24, 0.92, 0.011],
    [0.14, 0.97, 0.014],
    [0.34, 0.88, 0.012],
    [0.52, 0.82, 0.02],
    [0.58, 0.93, 0.012],
    [0.44, 0.76, 0.011],
    [0.64, 0.86, 0.01],
    [-0.3, 0.84, 0.01],
  ];
  c.fillStyle = `rgba(250, 249, 246, ${twinkle.toFixed(2)})`;
  for (const [dx, dy, dr] of starDots) {
    c.beginPath();
    c.arc(cx + dx * r, hy + dy * r, dr * r, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();

  // Porcelain White Neck & Scoop-Neck Collarbone Cutout
  c.beginPath();
  c.moveTo(cx - r * 0.16, hy + r * 0.34);
  c.quadraticCurveTo(cx - r * 0.16, hy + r * 0.56, cx - r * 0.28, torsoY + r * 0.11);
  c.quadraticCurveTo(cx, torsoY + r * 0.36, cx + r * 0.28, torsoY + r * 0.11);
  c.quadraticCurveTo(cx + r * 0.16, hy + r * 0.56, cx + r * 0.16, hy + r * 0.34);
  c.closePath();
  c.fillStyle = paper;
  c.fill();
  c.strokeStyle = ink;
  c.lineWidth = sw * 0.88;
  c.stroke();

  // Bold iconic solid-black chin cast shadow along upper neck
  c.beginPath();
  c.moveTo(cx - r * 0.165, hy + r * 0.41);
  c.quadraticCurveTo(cx - r * 0.01, hy + r * 0.59, cx + r * 0.165, hy + r * 0.42);
  c.lineTo(cx + r * 0.16, hy + r * 0.34);
  c.lineTo(cx - r * 0.16, hy + r * 0.34);
  c.closePath();
  c.fillStyle = ink;
  c.fill();

  // Delicate monochrome collarbone strokes (`/` and `\`)
  c.strokeStyle = ink;
  c.lineWidth = sw * 0.62;
  c.beginPath();
  c.moveTo(cx - r * 0.21, torsoY + r * 0.13);
  c.quadraticCurveTo(cx - r * 0.11, torsoY + r * 0.145, cx - r * 0.06, torsoY + r * 0.175);
  c.moveTo(cx + r * 0.21, torsoY + r * 0.13);
  c.quadraticCurveTo(cx + r * 0.11, torsoY + r * 0.145, cx + r * 0.06, torsoY + r * 0.175);
  c.stroke();

  // Flowing front black hair waves cascading over the left & right shoulders with white ink strand lines
  const drawShoulderHairWave = (side: -1 | 1) => {
    c.fillStyle = ink;
    c.beginPath();
    c.moveTo(cx + side * r * 0.34, hy + r * 0.24);
    c.bezierCurveTo(
      cx + side * r * 0.52,
      hy + r * 0.44,
      cx + side * r * 0.56 + hairSway,
      hy + r * 0.72,
      cx + side * r * 0.34 + hairSway,
      bottomY + r * 0.04
    );
    c.bezierCurveTo(
      cx + side * r * 0.18 + hairSway,
      hy + r * 0.86,
      cx + side * r * 0.22,
      hy + r * 0.62,
      cx + side * r * 0.26,
      hy + r * 0.42
    );
    c.closePath();
    c.fill();

    // Signature crisp white ink hair contour highlights inside the dark waves
    c.strokeStyle = 'rgba(250, 249, 246, 0.85)';
    c.lineWidth = Math.max(1.2, sw * 0.46);
    c.beginPath();
    c.moveTo(cx + side * r * 0.42, hy + r * 0.48);
    c.bezierCurveTo(
      cx + side * r * 0.5 + hairSway,
      hy + r * 0.64,
      cx + side * r * 0.36 + hairSway,
      hy + r * 0.78,
      cx + side * r * 0.44 + hairSway,
      bottomY - r * 0.02
    );
    c.moveTo(cx + side * r * 0.29, hy + r * 0.56);
    c.quadraticCurveTo(
      cx + side * r * 0.24 + hairSway,
      hy + r * 0.74,
      cx + side * r * 0.32 + hairSway,
      bottomY - r * 0.06
    );
    c.stroke();
  };
  drawShoulderHairWave(-1);
  drawShoulderHairWave(1);

  // ── 3. Animated Head Group ──
  c.save();
  c.translate(cx, hy + r * 0.16);
  c.rotate(tiltRad);
  c.translate(-cx, -(hy + r * 0.16));

  // Left ear subtle porcelain peek + tiny stud hint
  c.fillStyle = paper;
  c.strokeStyle = ink;
  c.lineWidth = sw * 0.78;
  c.beginPath();
  c.ellipse(cx - r * 0.415, hy + r * 0.105, r * 0.045, r * 0.072, -0.15, 0, Math.PI * 2);
  c.fill();
  c.stroke();

  // Right ear clearly visible with delicate inner ear curl + black stud + dangling white teardrop pearl!
  const rEarX = cx + r * 0.41;
  const rEarY = hy + r * 0.085;
  c.fillStyle = paper;
  c.strokeStyle = ink;
  c.lineWidth = sw * 0.82;
  c.beginPath();
  c.ellipse(rEarX, rEarY, r * 0.088, r * 0.125, 0.24, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  // Inner ear curl ink strokes
  c.beginPath();
  c.arc(rEarX - r * 0.01, rEarY + r * 0.004, r * 0.048, -Math.PI * 0.45, Math.PI * 0.45);
  c.stroke();
  // Tiny black stud dot on earlobe
  c.fillStyle = ink;
  c.beginPath();
  c.arc(rEarX - r * 0.01, rEarY + r * 0.082, r * 0.019, 0, Math.PI * 2);
  c.fill();
  // Gently swaying white teardrop pearl earring
  const pearlSwing = reducedMotion ? 0 : Math.sin(sim.t * 2.2) * 0.08 + tiltRad * 0.7;
  c.save();
  c.translate(rEarX - r * 0.01, rEarY + r * 0.105);
  c.rotate(pearlSwing);
  c.fillStyle = paper;
  c.strokeStyle = ink;
  c.lineWidth = sw * 0.65;
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(r * 0.036, r * 0.055, r * 0.034, r * 0.095, 0, r * 0.105);
  c.bezierCurveTo(-r * 0.034, r * 0.095, -r * 0.036, r * 0.055, 0, 0);
  c.closePath();
  c.fill();
  c.stroke();
  c.restore();

  // Smooth Heart-Oval Porcelain Face
  const traceFace = () => {
    c.beginPath();
    c.moveTo(cx - r * 0.415, hy - r * 0.16);
    c.bezierCurveTo(cx - r * 0.425, hy - r * 0.56, cx + r * 0.425, hy - r * 0.56, cx + r * 0.415, hy - r * 0.16);
    c.bezierCurveTo(cx + r * 0.405, hy + r * 0.18, cx + r * 0.255, hy + r * 0.45, cx, hy + r * 0.475);
    c.bezierCurveTo(cx - r * 0.255, hy + r * 0.45, cx - r * 0.405, hy + r * 0.18, cx - r * 0.415, hy - r * 0.16);
    c.closePath();
  };
  traceFace();
  c.fillStyle = paper;
  c.fill();
  c.strokeStyle = ink;
  c.lineWidth = sw * 0.94;
  c.stroke();

  // Signature Vertical Oval Black Bindi Centered on Forehead
  c.fillStyle = ink;
  c.beginPath();
  c.ellipse(cx, hy - r * 0.255, r * 0.026, r * 0.044, 0, 0, Math.PI * 2);
  c.fill();

  // Expressive Curved Ink Eyebrows
  const browBaseY = hy - r * 0.15;
  const leftBrowLift = isHype ? -r * 0.028 : isMom ? -r * 0.015 : isWitty ? r * 0.01 : isThinking ? r * 0.008 : 0;
  const rightBrowLift = isHype ? -r * 0.028 : isMom ? -r * 0.015 : isWitty ? -r * 0.042 : isThinking ? -r * 0.024 : 0;

  c.fillStyle = ink;
  for (const side of [-1, 1] as const) {
    const lift = side < 0 ? leftBrowLift : rightBrowLift;
    const bxInner = cx + side * r * 0.088;
    const bxOuter = cx + side * r * 0.315;
    const byInner = browBaseY + lift;
    const byOuter = browBaseY + r * 0.032 + lift;
    const archY = browBaseY - r * 0.034 + lift;
    c.beginPath();
    c.moveTo(bxOuter, byOuter);
    c.quadraticCurveTo(cx + side * r * 0.2, archY - r * 0.032, bxInner, byInner - r * 0.018);
    c.quadraticCurveTo(bxInner - side * r * 0.012, byInner + r * 0.018, bxInner, byInner + r * 0.022);
    c.quadraticCurveTo(cx + side * r * 0.2, archY + r * 0.018, bxOuter, byOuter + r * 0.012);
    c.closePath();
    c.fill();
  }

  // Expressive Monochrome Winged Eyes
  const eyeY = hy - r * 0.012;
  const eyeVis = Math.max(0.05, 1.0 - sim.blink);
  const happyArcEyes = emo === 'dance';

  for (const side of [-1, 1] as const) {
    const ex = cx + side * r * 0.195;
    const ew = r * 0.106;
    const eh = r * 0.088;

    if (happyArcEyes) {
      c.strokeStyle = ink;
      c.lineWidth = sw * 1.15;
      c.beginPath();
      c.arc(ex, eyeY + r * 0.025, ew * 0.88, Math.PI * 1.12, Math.PI * 1.88);
      c.stroke();
    } else if (eyeVis < 0.22) {
      c.strokeStyle = ink;
      c.lineWidth = sw * 1.08;
      c.beginPath();
      c.arc(ex, eyeY - r * 0.008, ew * 0.9, Math.PI * 0.14, Math.PI * 0.86);
      c.stroke();
      // Wing flick while blinking
      c.beginPath();
      c.moveTo(ex + side * ew * 0.86, eyeY + r * 0.005);
      c.lineTo(ex + side * ew * 1.16, eyeY - r * 0.02);
      c.stroke();
    } else {
      const curH = eh * eyeVis;
      c.save();
      c.beginPath();
      c.ellipse(ex, eyeY, ew, curH, 0, 0, Math.PI * 2);
      c.fillStyle = paper;
      c.fill();
      c.clip();

      const gx = ex + sim.gazeX * r * 0.028;
      const gy = eyeY + sim.gazeY * r * 0.02 + r * 0.006;
      const irisR = r * (isHype ? 0.072 : 0.066);
      c.beginPath();
      c.arc(gx, gy, irisR, 0, Math.PI * 2);
      c.fillStyle = ink;
      c.fill();

      // Crisp white primary & secondary catchlights
      c.beginPath();
      c.arc(gx - irisR * 0.34, gy - irisR * 0.3, irisR * 0.28, 0, Math.PI * 2);
      c.fillStyle = '#FFFFFF';
      c.fill();
      c.beginPath();
      c.arc(gx + irisR * 0.32, gy + irisR * 0.28, irisR * 0.12, 0, Math.PI * 2);
      c.fillStyle = '#FFFFFF';
      c.fill();
      c.restore();

      // Bold winged upper lashline
      c.strokeStyle = ink;
      c.lineWidth = sw * 1.25;
      c.beginPath();
      c.moveTo(ex - side * ew * 0.96, eyeY + r * 0.01);
      c.quadraticCurveTo(ex, eyeY - curH * 1.26, ex + side * ew * 1.02, eyeY - r * 0.006);
      c.quadraticCurveTo(ex + side * ew * 1.2, eyeY - r * 0.024, ex + side * ew * 1.32, eyeY - r * 0.042);
      c.stroke();

      // Delicate lower lid line
      c.lineWidth = sw * 0.45;
      c.beginPath();
      c.moveTo(ex - ew * 0.65, eyeY + curH * 0.88);
      c.quadraticCurveTo(ex, eyeY + curH * 1.12, ex + ew * 0.65, eyeY + curH * 0.88);
      c.stroke();
    }
  }

  // Cute Monochrome Diagonal Cheek Blush Hatches (`//` on each cheek)
  c.strokeStyle = ink;
  c.lineWidth = sw * 0.56;
  const blushOpacity = isMom || isHype ? 0.95 : 0.78;
  c.save();
  c.globalAlpha = blushOpacity;
  for (const side of [-1, 1] as const) {
    const chX = cx + side * r * 0.255;
    const chY = hy + r * 0.145;
    c.beginPath();
    c.moveTo(chX - r * 0.018, chY + r * 0.022);
    c.lineTo(chX + r * 0.004, chY - r * 0.018);
    c.moveTo(chX + r * 0.016, chY + r * 0.026);
    c.lineTo(chX + r * 0.038, chY - r * 0.014);
    c.stroke();
  }
  c.restore();

  // Delicate Ink Nose Bridge & Tip
  const ny = hy + r * 0.125;
  c.strokeStyle = ink;
  c.lineWidth = sw * 0.72;
  c.beginPath();
  c.moveTo(cx - r * 0.055, hy - r * 0.02);
  c.quadraticCurveTo(cx - r * 0.038, hy + r * 0.075, cx - r * 0.072, ny + r * 0.032);
  c.quadraticCurveTo(cx - r * 0.088, ny + r * 0.068, cx - r * 0.025, ny + r * 0.072);
  c.stroke();
  // Subtle right nostril curve
  c.lineWidth = sw * 0.58;
  c.beginPath();
  c.moveTo(cx + r * 0.015, ny + r * 0.068);
  c.quadraticCurveTo(cx + r * 0.042, ny + r * 0.072, cx + r * 0.052, ny + r * 0.056);
  c.stroke();

  // Monochrome Expressive Mouth & Smooth 60fps Audio Lip-Sync
  const my = hy + r * 0.295;
  if (voiceMuted) {
    c.strokeStyle = ink;
    c.lineWidth = sw * 0.8;
    c.beginPath();
    c.moveTo(cx - r * 0.052, my - r * 0.028);
    c.lineTo(cx + r * 0.052, my + r * 0.028);
    c.moveTo(cx + r * 0.052, my - r * 0.028);
    c.lineTo(cx - r * 0.052, my + r * 0.028);
    c.stroke();
  } else if (sim.mouth > 0.06) {
    const open = Math.min(1, sim.mouth);
    const mw = r * (0.11 + 0.05 * Math.max(-0.3, sim.wide));
    const mh = r * (0.038 + 0.11 * open);

    c.save();
    c.beginPath();
    c.moveTo(cx - mw, my - mh * 0.2);
    c.quadraticCurveTo(cx, my - mh * 0.36, cx + mw, my - mh * 0.2);
    c.bezierCurveTo(cx + mw * 0.92, my + mh * 0.88, cx - mw * 0.92, my + mh * 0.88, cx - mw, my - mh * 0.2);
    c.closePath();
    c.fillStyle = mouthDark;
    c.fill();
    c.clip();

    if (open > 0.2) {
      c.fillStyle = paper;
      c.fillRect(cx - mw, my - mh * 0.42, mw * 2, mh * 0.36);
    }
    c.beginPath();
    c.ellipse(cx, my + mh * 0.68, mw * 0.62, mh * 0.38, 0, 0, Math.PI * 2);
    c.fillStyle = '#6A6C72';
    c.fill();
    c.restore();

    c.beginPath();
    c.moveTo(cx - mw, my - mh * 0.2);
    c.quadraticCurveTo(cx, my - mh * 0.36, cx + mw, my - mh * 0.2);
    c.bezierCurveTo(cx + mw * 0.92, my + mh * 0.88, cx - mw * 0.92, my + mh * 0.88, cx - mw, my - mh * 0.2);
    c.closePath();
    c.strokeStyle = ink;
    c.lineWidth = sw * 0.82;
    c.stroke();
  } else if (isHype) {
    const mw = r * 0.15;
    const mh = r * 0.095;
    c.save();
    c.beginPath();
    c.moveTo(cx - mw, my - r * 0.02);
    c.quadraticCurveTo(cx, my - r * 0.005, cx + mw, my - r * 0.02);
    c.quadraticCurveTo(cx + mw * 0.82, my + mh, cx, my + mh);
    c.quadraticCurveTo(cx - mw * 0.82, my + mh, cx - mw, my - r * 0.02);
    c.closePath();
    c.fillStyle = mouthDark;
    c.fill();
    c.clip();
    c.fillStyle = paper;
    c.fillRect(cx - mw, my - r * 0.025, mw * 2, r * 0.044);
    c.restore();
    c.strokeStyle = ink;
    c.lineWidth = sw * 0.82;
    c.stroke();
  } else if (isWitty) {
    c.strokeStyle = ink;
    c.lineWidth = sw * 0.84;
    c.beginPath();
    c.moveTo(cx - r * 0.11, my + r * 0.014);
    c.quadraticCurveTo(cx + r * 0.02, my + r * 0.032, cx + r * 0.14, my - r * 0.03);
    c.stroke();
  } else if (isThinking) {
    c.strokeStyle = ink;
    c.lineWidth = sw * 0.78;
    c.beginPath();
    c.moveTo(cx - r * 0.08, my + r * 0.008);
    c.quadraticCurveTo(cx, my + r * 0.022, cx + r * 0.08, my - r * 0.008);
    c.stroke();
  } else {
    // Serene gentle monochrome smile + subtle lower lip underline
    const smileW = isMom ? r * 0.155 : r * 0.135;
    const smileDrop = isMom ? r * 0.056 : r * 0.046;
    c.strokeStyle = ink;
    c.lineWidth = sw * 0.84;
    c.beginPath();
    c.moveTo(cx - smileW, my - r * 0.016);
    c.quadraticCurveTo(cx, my + smileDrop, cx + smileW, my - r * 0.016);
    c.stroke();
    // Delicate lower lip line
    c.lineWidth = sw * 0.52;
    c.beginPath();
    c.moveTo(cx - smileW * 0.42, my + smileDrop * 0.92 + r * 0.022);
    c.quadraticCurveTo(cx, my + smileDrop * 1.15 + r * 0.032, cx + smileW * 0.42, my + smileDrop * 0.92 + r * 0.022);
    c.stroke();
  }

  // Front Parted Black Hair Bangs Sweeping Gracefully Over Forehead
  c.fillStyle = ink;
  // Left curtain bangs
  c.beginPath();
  c.moveTo(cx + r * 0.07, hy - r * 0.56);
  c.bezierCurveTo(cx - r * 0.12, hy - r * 0.46, cx - r * 0.24, hy - r * 0.24, cx - r * 0.42, hy - r * 0.16);
  c.bezierCurveTo(cx - r * 0.45, hy - r * 0.02, cx - r * 0.43, hy + r * 0.18, cx - r * 0.48, hy + r * 0.34);
  c.bezierCurveTo(cx - r * 0.64, hy + r * 0.12, cx - r * 0.62, hy - r * 0.38, cx - r * 0.42, hy - r * 0.68);
  c.quadraticCurveTo(cx - r * 0.18, hy - r * 0.86, cx + r * 0.08, hy - r * 0.84);
  c.closePath();
  c.fill();

  // Right curtain bangs tucked behind right ear so ear & teardrop pearl shine
  c.beginPath();
  c.moveTo(cx + r * 0.07, hy - r * 0.56);
  c.bezierCurveTo(cx + r * 0.2, hy - r * 0.42, cx + r * 0.34, hy - r * 0.24, cx + r * 0.42, hy - r * 0.06);
  c.bezierCurveTo(cx + r * 0.52, hy - r * 0.02, cx + r * 0.56, hy + r * 0.18, cx + r * 0.54, hy + r * 0.34);
  c.bezierCurveTo(cx + r * 0.64, hy + r * 0.08, cx + r * 0.62, hy - r * 0.4, cx + r * 0.42, hy - r * 0.7);
  c.quadraticCurveTo(cx + r * 0.24, hy - r * 0.86, cx + r * 0.07, hy - r * 0.84);
  c.closePath();
  c.fill();

  // Crisp white hair parting line & delicate forehead fringe highlights
  c.strokeStyle = paper;
  c.lineWidth = Math.max(1.3, sw * 0.48);
  c.beginPath();
  c.moveTo(cx + r * 0.07, hy - r * 0.56);
  c.quadraticCurveTo(cx + r * 0.12, hy - r * 0.68, cx + r * 0.11, hy - r * 0.78);
  c.moveTo(cx - r * 0.08, hy - r * 0.44);
  c.quadraticCurveTo(cx - r * 0.18, hy - r * 0.32, cx - r * 0.28, hy - r * 0.22);
  c.moveTo(cx + r * 0.15, hy - r * 0.44);
  c.quadraticCurveTo(cx + r * 0.24, hy - r * 0.3, cx + r * 0.34, hy - r * 0.18);
  c.stroke();

  c.restore(); // end head tilt transform

  // ── 4. Floating Monochrome 4-Point Sparkles (exact match to reference!) ──
  const spFloat = reducedMotion ? 0 : Math.sin(sim.t * 2.1) * r * 0.026;
  const spPulse = reducedMotion ? 1 : 0.84 + 0.16 * Math.sin(sim.t * 3.0);
  // Top-left hollow 4-point sparkle (crisp white fill + ink outline so it reads on any bg!)
  drawFourPointSparkle(
    c,
    cx - r * 0.72,
    hy - r * 0.52 + spFloat,
    r * 0.105 * spPulse,
    r * 0.145 * spPulse,
    paper,
    ink,
    Math.max(1.6, sw * 0.58)
  );
  // Top-right petite 4-point sparkle
  drawFourPointSparkle(
    c,
    cx + r * 0.72,
    hy - r * 0.54 - spFloat * 0.8,
    r * 0.056 * spPulse,
    r * 0.072 * spPulse,
    isHype ? priHex : paper,
    ink,
    Math.max(1.2, sw * 0.42)
  );

  c.restore();
}

/**
 * Variant 4 ("lux"):
 * Stylish modern painterly female avatar inspired by the user's warm lineless portrait:
 * - Voluminous shoulder-length wavy plum-black bob with velvety violet sheen & flyaway wisps
 * - Luminous peach-tan painterly skin with rosy-coral cheek & nose-tip blush
 * - Big expressive almond eyes with sleek cat-eye winged upper lashlines
 * - Sculpted dark arched brows & plush rose-terracotta lips with 60fps audio lip-sync
 * - Chic square-neck dusty terracotta-taupe floating top
 */
export function paintSivamLux2D(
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
  const hairDeep = '#11060E';
  const hairBase = '#1A0B17';
  const hairPlum = '#321830';
  const skinLight = '#F6BC9B';
  const skinBase = '#EB9F7B';
  const skinShadow = '#C87656';
  const noseCoral = '#DE725C';
  const lipUpper = '#C56B57';
  const lipLower = '#D7806B';
  const lipCrease = '#944335';
  const topBase = '#B9856E';
  const topShadow = '#9E6A54';
  const browInk = '#190B12';

  const sw = Math.max(1.8, r * 0.032);
  const breath = reducedMotion ? 0 : Math.sin(sim.t * 1.55) * r * 0.012;
  const hy = cy - r * 0.08 + (reducedMotion ? 0 : sim.bob * r * 0.85) + breath;

  const isMom = moodMode === 1 || emo === 'caring';
  const isHype = moodMode === 2 || emo === 'happy' || emo === 'excited' || emo === 'dance';
  const isWitty = moodMode === 3;
  const isThinking = emo === 'thinking';

  const tiltDeg = reducedMotion
    ? 0
    : isWitty
    ? -3.0 + Math.sin(sim.t * 1.4) * 0.75
    : isMom
    ? 2.7 + Math.sin(sim.t * 1.1) * 0.65
    : isHype
    ? Math.sin(sim.t * 3.1) * 2.4
    : speaking
    ? Math.sin(sim.t * 2.2) * 1.35
    : Math.sin(sim.t * 0.88) * 0.9;
  const tiltRad = (tiltDeg * Math.PI) / 180;
  const waveSway = reducedMotion ? 0 : Math.sin(sim.t * 1.45) * r * 0.018;

  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';

  // Soft warm peach-rose ambient glow behind Lux
  const aura = c.createRadialGradient(cx, hy + r * 0.06, r * 0.18, cx, hy + r * 0.06, r * 1.32);
  aura.addColorStop(0, `${priHex}${speaking ? '30' : '1c'}`);
  aura.addColorStop(0.6, 'rgba(246, 188, 155, 0.08)');
  aura.addColorStop(1, 'rgba(246, 188, 155, 0)');
  c.fillStyle = aura;
  c.beginPath();
  c.arc(cx, hy + r * 0.06, r * 1.32, 0, Math.PI * 2);
  c.fill();

  // ── 1. Voluminous Shoulder-Length Wavy Plum-Black Bob (Back Layer) ──
  const traceBobBack = () => {
    c.beginPath();
    c.moveTo(cx - r * 0.04, hy - r * 0.72);
    // High voluminous crown right & left
    c.bezierCurveTo(cx - r * 0.34, hy - r * 0.84, cx - r * 0.56, hy - r * 0.44, cx - r * 0.74, hy - r * 0.16);
    c.bezierCurveTo(cx - r * 0.88, hy + r * 0.02, cx - r * 0.72, hy + r * 0.18, cx - r * 0.94 + waveSway, hy + r * 0.42);
    c.bezierCurveTo(cx - r * 1.08 + waveSway, hy + r * 0.64, cx - r * 0.74 + waveSway, hy + r * 0.86, cx - r * 0.46 + waveSway, hy + r * 0.8);
    c.quadraticCurveTo(cx, hy + r * 0.94, cx + r * 0.52 + waveSway, hy + r * 0.82);
    c.bezierCurveTo(cx + r * 0.98 + waveSway, hy + r * 0.78, cx + r * 1.12 + waveSway, hy + r * 0.42, cx + r * 0.88 + waveSway, hy + r * 0.18);
    c.bezierCurveTo(cx + r * 0.72, hy + r * 0.02, cx + r * 0.72, hy - r * 0.36, cx + r * 0.48, hy - r * 0.68);
    c.bezierCurveTo(cx + r * 0.28, hy - r * 0.92, cx + r * 0.04, hy - r * 0.84, cx - r * 0.04, hy - r * 0.72);
    c.closePath();
  };
  traceBobBack();
  const bobGrad = c.createLinearGradient(cx - r * 0.5, hy - r * 0.8, cx + r * 0.5, hy + r * 0.9);
  bobGrad.addColorStop(0, hairBase);
  bobGrad.addColorStop(0.55, hairDeep);
  bobGrad.addColorStop(1, '#090307');
  c.fillStyle = bobGrad;
  c.fill();
  c.strokeStyle = 'rgba(246, 188, 155, 0.14)';
  c.lineWidth = Math.max(1.2, sw * 0.45);
  c.stroke();

  // Wispy flying outer hair strands giving Lux's breezy motion
  c.strokeStyle = hairBase;
  c.lineWidth = sw * 0.55;
  c.beginPath();
  c.moveTo(cx - r * 0.72, hy + r * 0.16);
  c.quadraticCurveTo(cx - r * 1.06 + waveSway, hy + r * 0.36, cx - r * 1.04 + waveSway, hy + r * 0.58);
  c.moveTo(cx + r * 0.72, hy + r * 0.08);
  c.quadraticCurveTo(cx + r * 1.06 + waveSway, hy + r * 0.3, cx + r * 1.02 + waveSway, hy + r * 0.54);
  c.stroke();

  // ── 2. Stylish Square-Neck Dusty Terracotta Top & Soft Neck ──
  const torsoY = hy + r * 0.62;
  const bottomY = hy + r * 0.98;

  // Shoulders & skin beneath square neckline
  c.beginPath();
  c.moveTo(cx - r * 0.68, bottomY);
  c.quadraticCurveTo(cx - r * 0.58, torsoY + r * 0.08, cx - r * 0.38, torsoY + r * 0.04);
  c.quadraticCurveTo(cx - r * 0.16, torsoY - r * 0.02, cx - r * 0.14, hy + r * 0.36);
  c.lineTo(cx + r * 0.14, hy + r * 0.36);
  c.quadraticCurveTo(cx + r * 0.16, torsoY - r * 0.02, cx + r * 0.44, torsoY + r * 0.04);
  c.quadraticCurveTo(cx + r * 0.66, torsoY + r * 0.08, cx + r * 0.72, bottomY);
  c.quadraticCurveTo(cx, bottomY + r * 0.09, cx - r * 0.68, bottomY);
  c.closePath();
  const neckSkinGrad = c.createLinearGradient(cx, hy + r * 0.36, cx, bottomY);
  neckSkinGrad.addColorStop(0, skinShadow);
  neckSkinGrad.addColorStop(0.32, skinBase);
  neckSkinGrad.addColorStop(1, skinLight);
  c.fillStyle = neckSkinGrad;
  c.fill();

  // Soft warm painterly chin shadow on upper neck
  c.fillStyle = 'rgba(168, 86, 62, 0.45)';
  c.beginPath();
  c.moveTo(cx - r * 0.15, hy + r * 0.38);
  c.quadraticCurveTo(cx, hy + r * 0.58, cx + r * 0.15, hy + r * 0.42);
  c.lineTo(cx + r * 0.14, hy + r * 0.34);
  c.lineTo(cx - r * 0.14, hy + r * 0.34);
  c.closePath();
  c.fill();

  // Chic Square-Neck Dusty Terracotta-Taupe Top (floating soft hem)
  c.beginPath();
  c.moveTo(cx - r * 0.68, bottomY);
  c.quadraticCurveTo(cx - r * 0.58, torsoY + r * 0.09, cx - r * 0.44, torsoY + r * 0.05);
  c.lineTo(cx - r * 0.33, torsoY + r * 0.05);
  c.lineTo(cx - r * 0.33, torsoY + r * 0.24);
  c.quadraticCurveTo(cx, torsoY + r * 0.29, cx + r * 0.31, torsoY + r * 0.23);
  c.lineTo(cx + r * 0.36, torsoY + r * 0.04);
  c.lineTo(cx + r * 0.48, torsoY + r * 0.05);
  c.quadraticCurveTo(cx + r * 0.64, torsoY + r * 0.09, cx + r * 0.72, bottomY);
  c.quadraticCurveTo(cx, bottomY + r * 0.09, cx - r * 0.68, bottomY);
  c.closePath();
  const topGrad = c.createLinearGradient(cx, torsoY + r * 0.05, cx, bottomY + r * 0.08);
  topGrad.addColorStop(0, topBase);
  topGrad.addColorStop(1, topShadow);
  c.fillStyle = topGrad;
  c.fill();

  // Soft collarbone subtle shadow line
  c.strokeStyle = 'rgba(184, 102, 76, 0.32)';
  c.lineWidth = sw * 0.55;
  c.beginPath();
  c.moveTo(cx - r * 0.22, torsoY + r * 0.13);
  c.quadraticCurveTo(cx - r * 0.1, torsoY + r * 0.15, cx - r * 0.04, torsoY + r * 0.17);
  c.moveTo(cx + r * 0.22, torsoY + r * 0.13);
  c.quadraticCurveTo(cx + r * 0.1, torsoY + r * 0.15, cx + r * 0.04, torsoY + r * 0.17);
  c.stroke();

  // Front bouncy plum-black curls hugging both sides of her neck/collarbone!
  const drawFrontBobCurl = (side: -1 | 1) => {
    c.fillStyle = hairDeep;
    c.beginPath();
    c.moveTo(cx + side * r * 0.46, hy + r * 0.26);
    c.bezierCurveTo(
      cx + side * r * 0.78 + waveSway,
      hy + r * 0.4,
      cx + side * r * 0.72 + waveSway,
      hy + r * 0.76,
      cx + side * r * 0.22 + waveSway,
      hy + r * 0.78
    );
    c.bezierCurveTo(
      cx + side * r * 0.02 + waveSway,
      hy + r * 0.74,
      cx + side * r * 0.14 + waveSway,
      hy + r * 0.54,
      cx + side * r * 0.34,
      hy + r * 0.44
    );
    c.closePath();
    c.fill();

    // Velvety plum-violet curved hair highlight ribbon
    c.strokeStyle = hairPlum;
    c.lineWidth = sw * 2.1;
    c.beginPath();
    c.moveTo(cx + side * r * 0.62 + waveSway, hy + r * 0.44);
    c.quadraticCurveTo(
      cx + side * r * 0.48 + waveSway,
      hy + r * 0.66,
      cx + side * r * 0.22 + waveSway,
      hy + r * 0.68
    );
    c.stroke();
  };
  drawFrontBobCurl(-1);
  drawFrontBobCurl(1);

  // ── 3. Animated Painterly Head Group ──
  c.save();
  c.translate(cx, hy + r * 0.14);
  c.rotate(tiltRad);
  c.translate(-cx, -(hy + r * 0.14));

  // Soft painterly ears peeking slightly from beneath her wavy bob
  for (const side of [-1, 1] as const) {
    c.fillStyle = skinShadow;
    c.beginPath();
    c.ellipse(cx + side * r * 0.415, hy + r * 0.08, r * 0.068, r * 0.095, side * -0.2, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = skinBase;
    c.beginPath();
    c.ellipse(cx + side * r * 0.405, hy + r * 0.072, r * 0.052, r * 0.075, side * -0.2, 0, Math.PI * 2);
    c.fill();
  }

  // Luminous Heart-Shaped Painterly Face (Lineless Soft Shading!)
  const traceFace = () => {
    c.beginPath();
    c.moveTo(cx, hy - r * 0.54);
    c.bezierCurveTo(cx + r * 0.41, hy - r * 0.52, cx + r * 0.44, hy - r * 0.08, cx + r * 0.39, hy + r * 0.16);
    c.bezierCurveTo(cx + r * 0.32, hy + r * 0.36, cx + r * 0.13, hy + r * 0.47, cx, hy + r * 0.485);
    c.bezierCurveTo(cx - r * 0.13, hy + r * 0.47, cx - r * 0.32, hy + r * 0.36, cx - r * 0.39, hy + r * 0.16);
    c.bezierCurveTo(cx - r * 0.44, hy - r * 0.08, cx - r * 0.41, hy - r * 0.52, cx, hy - r * 0.54);
    c.closePath();
  };

  const faceGrad = c.createRadialGradient(
    cx - r * 0.04,
    hy - r * 0.16,
    r * 0.08,
    cx,
    hy + r * 0.06,
    r * 0.62
  );
  faceGrad.addColorStop(0, skinLight);
  faceGrad.addColorStop(0.62, skinBase);
  faceGrad.addColorStop(1, skinShadow);
  traceFace();
  c.fillStyle = faceGrad;
  c.fill();

  // Warm coral-rose painterly blush swept softly across cheeks & nose bridge
  c.save();
  traceFace();
  c.clip();
  const blushBoost = isHype || isMom ? 0.34 : 0.24;
  for (const side of [-1, 1] as const) {
    const chX = cx + side * r * 0.23;
    const chY = hy + r * 0.135;
    const chGrad = c.createRadialGradient(chX, chY, r * 0.02, chX, chY, r * 0.19);
    chGrad.addColorStop(0, `rgba(222, 110, 89, ${blushBoost.toFixed(2)})`);
    chGrad.addColorStop(1, 'rgba(222, 110, 89, 0)');
    c.fillStyle = chGrad;
    c.beginPath();
    c.ellipse(chX, chY, r * 0.19, r * 0.12, 0, 0, Math.PI * 2);
    c.fill();
  }
  // Subtle forehead hair shadow for depth
  const hairShade = c.createLinearGradient(cx, hy - r * 0.52, cx, hy - r * 0.28);
  hairShade.addColorStop(0, 'rgba(130, 58, 44, 0.24)');
  hairShade.addColorStop(1, 'rgba(130, 58, 44, 0)');
  c.fillStyle = hairShade;
  c.fillRect(cx - r * 0.46, hy - r * 0.54, r * 0.92, r * 0.28);
  c.restore();

  // Thick Sculpted Arched Dark Eyebrows
  const browBaseY = hy - r * 0.165;
  const leftBrowLift = isHype ? -r * 0.03 : isMom ? -r * 0.015 : isWitty ? r * 0.012 : isThinking ? r * 0.008 : 0;
  const rightBrowLift = isHype ? -r * 0.03 : isMom ? -r * 0.015 : isWitty ? -r * 0.044 : isThinking ? -r * 0.024 : 0;

  c.fillStyle = browInk;
  for (const side of [-1, 1] as const) {
    const lift = side < 0 ? leftBrowLift : rightBrowLift;
    const bxInner = cx + side * r * 0.095;
    const bxOuter = cx + side * r * 0.31;
    const byInner = browBaseY + r * 0.014 + lift;
    const byOuter = browBaseY + r * 0.02 + lift;
    const archY = browBaseY - r * 0.042 + lift;
    c.beginPath();
    c.moveTo(bxOuter, byOuter);
    c.quadraticCurveTo(cx + side * r * 0.21, archY - r * 0.026, bxInner, byInner - r * 0.022);
    c.quadraticCurveTo(bxInner - side * r * 0.012, byInner + r * 0.016, bxInner, byInner + r * 0.024);
    c.quadraticCurveTo(cx + side * r * 0.21, archY + r * 0.024, bxOuter, byOuter + r * 0.014);
    c.closePath();
    c.fill();
  }

  // Big Luminous Stylish Almond Eyes with Sleek Cat-Eye Winged Lashes
  const eyeY = hy - r * 0.006;
  const eyeVis = Math.max(0.05, 1.0 - sim.blink);
  const happyArcEyes = emo === 'dance';

  for (const side of [-1, 1] as const) {
    const ex = cx + side * r * 0.205;
    const ew = r * 0.122;
    const eh = r * 0.098;

    if (happyArcEyes) {
      c.strokeStyle = browInk;
      c.lineWidth = sw * 1.25;
      c.beginPath();
      c.arc(ex, eyeY + r * 0.028, ew * 0.86, Math.PI * 1.12, Math.PI * 1.88);
      c.stroke();
    } else if (eyeVis < 0.22) {
      c.strokeStyle = browInk;
      c.lineWidth = sw * 1.15;
      c.beginPath();
      c.arc(ex, eyeY - r * 0.006, ew * 0.9, Math.PI * 0.14, Math.PI * 0.86);
      c.stroke();
      c.beginPath();
      c.moveTo(ex + side * ew * 0.86, eyeY + r * 0.006);
      c.lineTo(ex + side * ew * 1.18, eyeY - r * 0.022);
      c.stroke();
    } else {
      const curH = eh * eyeVis;

      // Soft almond sclera
      c.save();
      c.beginPath();
      c.moveTo(ex - side * ew * 0.94, eyeY + r * 0.018);
      c.quadraticCurveTo(ex, eyeY - curH * 1.22, ex + side * ew * 0.96, eyeY - r * 0.012);
      c.quadraticCurveTo(ex, eyeY + curH * 1.16, ex - side * ew * 0.94, eyeY + r * 0.018);
      c.closePath();
      c.fillStyle = '#FFFDFB';
      c.fill();
      c.clip();

      // Big deep espresso-chocolate iris + dark pupil + luminous catchlight
      const gx = ex + sim.gazeX * r * 0.03;
      const gy = eyeY + sim.gazeY * r * 0.022 + r * 0.004;
      const irisR = r * (isHype ? 0.082 : 0.076);
      const irisGrad = c.createRadialGradient(gx, gy + irisR * 0.2, irisR * 0.1, gx, gy, irisR);
      irisGrad.addColorStop(0, '#4B241E');
      irisGrad.addColorStop(0.65, '#2A110F');
      irisGrad.addColorStop(1, '#150809');
      c.fillStyle = irisGrad;
      c.beginPath();
      c.arc(gx, gy, irisR, 0, Math.PI * 2);
      c.fill();

      // Crisp pupil
      c.fillStyle = '#0D0506';
      c.beginPath();
      c.arc(gx, gy, irisR * 0.48, 0, Math.PI * 2);
      c.fill();

      // Primary bright studio catchlight + tiny lower bounce light
      c.fillStyle = '#FFFFFF';
      c.beginPath();
      c.arc(gx - irisR * 0.36, gy - irisR * 0.34, irisR * 0.28, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.65)';
      c.beginPath();
      c.arc(gx + irisR * 0.34, gy + irisR * 0.3, irisR * 0.12, 0, Math.PI * 2);
      c.fill();
      c.restore();

      // Soft warm eyelid crease
      c.strokeStyle = 'rgba(176, 94, 68, 0.42)';
      c.lineWidth = sw * 0.45;
      c.beginPath();
      c.arc(ex, eyeY - r * 0.012, ew * 0.82, Math.PI * 1.18, Math.PI * 1.82);
      c.stroke();

      // Thick sleek cat-eye tapered upper lashline
      c.fillStyle = browInk;
      c.beginPath();
      c.moveTo(ex - side * ew * 0.96, eyeY + r * 0.018);
      c.quadraticCurveTo(ex, eyeY - curH * 1.38, ex + side * ew * 1.04, eyeY - r * 0.022);
      c.quadraticCurveTo(ex + side * ew * 1.24, eyeY - r * 0.044, ex + side * ew * 1.28, eyeY - r * 0.056);
      c.quadraticCurveTo(ex + side * ew * 1.12, eyeY - r * 0.002, ex + side * ew * 0.94, eyeY + r * 0.008);
      c.quadraticCurveTo(ex, eyeY - curH * 1.0, ex - side * ew * 0.96, eyeY + r * 0.018);
      c.closePath();
      c.fill();

      // Subtle warm brown lower lashline
      c.strokeStyle = 'rgba(72, 32, 24, 0.45)';
      c.lineWidth = sw * 0.46;
      c.beginPath();
      c.moveTo(ex - ew * 0.68, eyeY + curH * 0.84);
      c.quadraticCurveTo(ex, eyeY + curH * 1.08, ex + ew * 0.68, eyeY + curH * 0.84);
      c.stroke();
    }
  }

  // Cute Painterly Shaded Coral-Rose Button Nose
  const ny = hy + r * 0.14;
  const noseGrad = c.createRadialGradient(cx, ny + r * 0.015, r * 0.01, cx, ny + r * 0.015, r * 0.088);
  noseGrad.addColorStop(0, noseCoral);
  noseGrad.addColorStop(0.62, 'rgba(222, 114, 92, 0.55)');
  noseGrad.addColorStop(1, 'rgba(222, 114, 92, 0)');
  c.fillStyle = noseGrad;
  c.beginPath();
  c.ellipse(cx, ny + r * 0.015, r * 0.082, r * 0.068, 0, 0, Math.PI * 2);
  c.fill();

  // Soft nose underside shadow & delicate tiny nostrils
  c.fillStyle = 'rgba(176, 82, 64, 0.48)';
  c.beginPath();
  c.ellipse(cx, ny + r * 0.042, r * 0.046, r * 0.018, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = 'rgba(130, 52, 42, 0.55)';
  c.beginPath();
  c.ellipse(cx - r * 0.032, ny + r * 0.038, r * 0.012, r * 0.007, 0.22, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.ellipse(cx + r * 0.032, ny + r * 0.038, r * 0.012, r * 0.007, -0.22, 0, Math.PI * 2);
  c.fill();
  // Tiny luminous nose-tip highlight
  c.fillStyle = 'rgba(255, 232, 218, 0.38)';
  c.beginPath();
  c.ellipse(cx - r * 0.008, ny + r * 0.005, r * 0.022, r * 0.013, 0, 0, Math.PI * 2);
  c.fill();

  // Plush Rose-Terracotta Lips & Smooth 60fps Audio Lip-Sync
  const my = hy + r * 0.285;
  if (voiceMuted) {
    c.strokeStyle = lipCrease;
    c.lineWidth = sw * 0.85;
    c.beginPath();
    c.moveTo(cx - r * 0.052, my - r * 0.028);
    c.lineTo(cx + r * 0.052, my + r * 0.028);
    c.moveTo(cx + r * 0.052, my - r * 0.028);
    c.lineTo(cx - r * 0.052, my + r * 0.028);
    c.stroke();
  } else if (sim.mouth > 0.06) {
    const open = Math.min(1, sim.mouth);
    const mw = r * (0.125 + 0.045 * Math.max(-0.3, sim.wide));
    const mh = r * (0.04 + 0.112 * open);

    // Full rosy outer lips
    c.fillStyle = lipUpper;
    c.beginPath();
    c.moveTo(cx - mw * 1.06, my - r * 0.006);
    c.quadraticCurveTo(cx - mw * 0.36, my - r * 0.058, cx, my - r * 0.032);
    c.quadraticCurveTo(cx + mw * 0.36, my - r * 0.058, cx + mw * 1.06, my - r * 0.006);
    c.quadraticCurveTo(cx, my + mh * 1.38 + r * 0.036, cx - mw * 1.06, my - r * 0.006);
    c.closePath();
    c.fill();

    // Inner mouth cavity
    c.save();
    c.beginPath();
    c.moveTo(cx - mw * 0.84, my);
    c.quadraticCurveTo(cx, my - mh * 0.22, cx + mw * 0.84, my);
    c.quadraticCurveTo(cx, my + mh * 1.2, cx - mw * 0.84, my);
    c.closePath();
    c.fillStyle = '#5B1F24';
    c.fill();
    c.clip();
    if (open > 0.2) {
      c.fillStyle = '#FFFDF9';
      c.fillRect(cx - mw * 0.72, my - mh * 0.24, mw * 1.44, mh * 0.38);
    }
    c.fillStyle = '#DF7A78';
    c.beginPath();
    c.ellipse(cx, my + mh * 0.9, mw * 0.56, mh * 0.4, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  } else {
    // Plush Cupid's bow smile (matches Lux's warm soft lips!)
    const mw = r * (isHype ? 0.155 : isMom ? 0.148 : 0.136);
    const smileLift = isHype ? r * 0.034 : isMom ? r * 0.022 : isWitty ? r * 0.02 : r * 0.016;

    // Upper lip with Cupid's bow
    c.fillStyle = lipUpper;
    c.beginPath();
    c.moveTo(cx - mw, my - smileLift * 0.4);
    c.quadraticCurveTo(cx - mw * 0.38, my - r * 0.052, cx, my - r * 0.024);
    c.quadraticCurveTo(cx + mw * 0.38, my - r * 0.052, cx + mw, my - smileLift * 0.4);
    c.quadraticCurveTo(cx, my + r * 0.016, cx - mw, my - smileLift * 0.4);
    c.closePath();
    c.fill();

    // Plump lower lip
    c.fillStyle = lipLower;
    c.beginPath();
    c.moveTo(cx - mw * 0.88, my - smileLift * 0.28);
    c.quadraticCurveTo(cx, my + r * 0.072 + smileLift * 0.35, cx + mw * 0.88, my - smileLift * 0.28);
    c.quadraticCurveTo(cx, my + r * 0.012, cx - mw * 0.88, my - smileLift * 0.28);
    c.closePath();
    c.fill();

    // Soft rose lip sheen
    c.fillStyle = 'rgba(255, 224, 212, 0.36)';
    c.beginPath();
    c.ellipse(cx, my + r * 0.032, mw * 0.32, r * 0.014, 0, 0, Math.PI * 2);
    c.fill();

    // Subtle soft smile crease
    c.strokeStyle = lipCrease;
    c.lineWidth = sw * 0.56;
    c.beginPath();
    c.moveTo(cx - mw * 1.04, my - smileLift * 0.48);
    c.quadraticCurveTo(cx, my + r * 0.024 + smileLift * 0.42, cx + mw * 1.04, my - smileLift * 0.48);
    c.stroke();
  }

  // Front Sculpted Plum-Black Hair Curtain Framing High Forehead & Sweeping Outward
  c.fillStyle = hairBase;
  // Left curtain wave
  c.beginPath();
  c.moveTo(cx - r * 0.04, hy - r * 0.46);
  c.bezierCurveTo(cx - r * 0.18, hy - r * 0.5, cx - r * 0.28, hy - r * 0.44, cx - r * 0.32, hy - r * 0.28);
  c.bezierCurveTo(cx - r * 0.38, hy - r * 0.04, cx - r * 0.44, hy + r * 0.08, cx - r * 0.62, hy + r * 0.22);
  c.bezierCurveTo(cx - r * 0.78, hy + r * 0.08, cx - r * 0.76, hy - r * 0.24, cx - r * 0.56, hy - r * 0.54);
  c.bezierCurveTo(cx - r * 0.4, hy - r * 0.78, cx - r * 0.18, hy - r * 0.82, cx - r * 0.04, hy - r * 0.7);
  c.closePath();
  c.fill();

  // Right curtain wave sweeping smoothly along right temple
  c.beginPath();
  c.moveTo(cx - r * 0.04, hy - r * 0.46);
  c.bezierCurveTo(cx + r * 0.12, hy - r * 0.52, cx + r * 0.2, hy - r * 0.34, cx + r * 0.32, hy - r * 0.14);
  c.bezierCurveTo(cx + r * 0.44, hy + r * 0.06, cx + r * 0.52, hy + r * 0.24, cx + r * 0.66, hy + r * 0.34);
  c.bezierCurveTo(cx + r * 0.78, hy + r * 0.12, cx + r * 0.72, hy - r * 0.32, cx + r * 0.48, hy - r * 0.66);
  c.bezierCurveTo(cx + r * 0.3, hy - r * 0.88, cx + r * 0.06, hy - r * 0.84, cx - r * 0.04, hy - r * 0.7);
  c.closePath();
  c.fill();

  // Velvety plum-violet hair sheen arcs on top waves
  c.strokeStyle = hairPlum;
  c.lineWidth = sw * 1.4;
  c.beginPath();
  c.moveTo(cx - r * 0.26, hy - r * 0.62);
  c.quadraticCurveTo(cx - r * 0.52, hy - r * 0.42, cx - r * 0.62, hy - r * 0.12);
  c.moveTo(cx + r * 0.22, hy - r * 0.64);
  c.quadraticCurveTo(cx + r * 0.48, hy - r * 0.44, cx + r * 0.58, hy - r * 0.08);
  c.stroke();

  c.restore(); // end head tilt transform

  // Subtle persona micro-accent for Mom / Hype modes
  if (!reducedMotion) {
    if (isMom) {
      const pulse = 0.65 + 0.35 * Math.sin(sim.t * 2.6);
      c.font = `700 ${Math.max(12, Math.round(r * 0.17))}px "Plus Jakarta Sans", sans-serif`;
      c.textAlign = 'center';
      c.fillStyle = `rgba(242, 163, 148, ${(0.55 + 0.4 * pulse).toFixed(3)})`;
      c.fillText('♥', cx + r * 0.86, hy - r * 0.46 + Math.sin(sim.t * 2.0) * r * 0.03);
    } else if (isHype) {
      c.font = `700 ${Math.max(12, Math.round(r * 0.17))}px "Plus Jakarta Sans", sans-serif`;
      c.textAlign = 'center';
      c.fillStyle = priHex;
      c.fillText('✦', cx + r * 0.86, hy - r * 0.48 + Math.sin(sim.t * 4.2) * r * 0.04);
      c.fillText('✦', cx - r * 0.86, hy - r * 0.36 + Math.cos(sim.t * 3.8) * r * 0.035);
    }
  }

  c.restore();
}

/**
 * Variant 5 ("bob"):
 * Clean minimalist monochrome short-bob female avatar inspired by the user's crisp ink line-art portrait:
 * - Pure porcelain-white face, slender neck & rounded shoulders with bold jet-black ink outlines
 * - Sleek chin-length parted black bob with inward-curving tapered face-framing tips & peeking rounded ears
 * - Minimalist expressive oval black eyes with crisp curved upper lashlines, delicate angled nose, & animated mouth
 * - Solid jet-black sweetheart-neckline tank top with clean shoulder straps
 */
export function paintSivamBob2D(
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
  const ink = '#0B0C10';
  const paper = '#FFFFFF';
  const subtleRim = 'rgba(255, 255, 255, 0.24)';

  const sw = Math.max(2.1, r * 0.042);
  const breath = reducedMotion ? 0 : Math.sin(sim.t * 1.6) * r * 0.011;
  const hy = cy - r * 0.08 + (reducedMotion ? 0 : sim.bob * r * 0.85) + breath;

  const isMom = moodMode === 1 || emo === 'caring';
  const isHype = moodMode === 2 || emo === 'happy' || emo === 'excited' || emo === 'dance';
  const isWitty = moodMode === 3;
  const isThinking = emo === 'thinking';

  const tiltDeg = reducedMotion
    ? 0
    : isWitty
    ? -2.8 + Math.sin(sim.t * 1.4) * 0.7
    : isMom
    ? 2.6 + Math.sin(sim.t * 1.1) * 0.7
    : isHype
    ? Math.sin(sim.t * 3.1) * 2.2
    : speaking
    ? Math.sin(sim.t * 2.2) * 1.25
    : Math.sin(sim.t * 0.9) * 0.85;
  const tiltRad = (tiltDeg * Math.PI) / 180;
  const tipSway = reducedMotion ? 0 : Math.sin(sim.t * 1.55) * r * 0.012;

  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';

  // Soft studio halo so dark ink hair & top separate cleanly on dark themes
  const halo = c.createRadialGradient(cx, hy + r * 0.06, r * 0.22, cx, hy + r * 0.06, r * 1.22);
  halo.addColorStop(0, speaking ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.09)');
  halo.addColorStop(0.65, 'rgba(255,255,255,0.025)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = halo;
  c.beginPath();
  c.arc(cx, hy + r * 0.06, r * 1.22, 0, Math.PI * 2);
  c.fill();

  // ── 1. Slender White Neck, Rounded Shoulders & Black Sweetheart Tank Top ──
  const neckTopY = hy + r * 0.36;
  const shoulderY = hy + r * 0.64;
  const bottomY = hy + r * 0.96;

  // Full white neck + shoulder silhouette with clean floating bottom hem
  const traceTorsoSkin = () => {
    c.beginPath();
    c.moveTo(cx - r * 0.145, neckTopY);
    c.quadraticCurveTo(cx - r * 0.14, hy + r * 0.56, cx - r * 0.25, shoulderY);
    c.lineTo(cx - r * 0.44, shoulderY);
    c.bezierCurveTo(
      cx - r * 0.66,
      shoulderY + r * 0.02,
      cx - r * 0.72,
      shoulderY + r * 0.18,
      cx - r * 0.71,
      bottomY - r * 0.02
    );
    c.quadraticCurveTo(cx, bottomY + r * 0.11, cx + r * 0.71, bottomY - r * 0.02);
    c.bezierCurveTo(
      cx + r * 0.72,
      shoulderY + r * 0.18,
      cx + r * 0.66,
      shoulderY + r * 0.02,
      cx + r * 0.44,
      shoulderY
    );
    c.lineTo(cx + r * 0.25, shoulderY);
    c.quadraticCurveTo(cx + r * 0.14, hy + r * 0.56, cx + r * 0.145, neckTopY);
    c.closePath();
  };

  traceTorsoSkin();
  c.fillStyle = paper;
  c.fill();

  // Clip solid black sweetheart tank top + straps cleanly inside torso silhouette
  c.save();
  traceTorsoSkin();
  c.clip();

  // Vertical black shoulder straps
  c.fillStyle = ink;
  const strapW = r * 0.075;
  c.fillRect(cx - r * 0.46, shoulderY - r * 0.02, strapW, r * 0.28);
  c.fillRect(cx + r * 0.46 - strapW, shoulderY - r * 0.02, strapW, r * 0.28);

  // Sweetheart-neckline black bodice
  const bodiceTopY = shoulderY + r * 0.145;
  c.beginPath();
  c.moveTo(cx - r * 0.54, bottomY + r * 0.14);
  c.lineTo(cx - r * 0.49, bodiceTopY + r * 0.06);
  c.quadraticCurveTo(cx - r * 0.26, bodiceTopY - r * 0.04, cx, bodiceTopY + r * 0.075);
  c.quadraticCurveTo(cx + r * 0.26, bodiceTopY - r * 0.04, cx + r * 0.49, bodiceTopY + r * 0.06);
  c.lineTo(cx + r * 0.54, bottomY + r * 0.14);
  c.closePath();
  c.fillStyle = ink;
  c.fill();
  c.restore();

  // Crisp outer ink outline on neck & shoulders (exact bold manga linework)
  traceTorsoSkin();
  c.strokeStyle = ink;
  c.lineWidth = sw * 0.96;
  c.stroke();

  // Subtle rim highlight along lower torso hem so black tank separates cleanly on dark stage
  c.strokeStyle = subtleRim;
  c.lineWidth = Math.max(1.1, sw * 0.38);
  c.beginPath();
  c.moveTo(cx - r * 0.52, bottomY + r * 0.03);
  c.quadraticCurveTo(cx, bottomY + r * 0.11, cx + r * 0.52, bottomY + r * 0.03);
  c.stroke();

  // ── 2. Animated Head Group ──
  c.save();
  c.translate(cx, hy + r * 0.14);
  c.rotate(tiltRad);
  c.translate(-cx, -(hy + r * 0.14));

  // Back crown & sleek short-bob hair mass
  const traceBobOuter = () => {
    c.beginPath();
    c.moveTo(cx + r * 0.06, hy - r * 0.78);
    // Rounded crown left with gentle natural top curve
    c.bezierCurveTo(cx - r * 0.24, hy - r * 0.88, cx - r * 0.58, hy - r * 0.56, cx - r * 0.56, hy - r * 0.1);
    c.bezierCurveTo(cx - r * 0.54, hy + r * 0.16, cx - r * 0.46 + tipSway, hy + r * 0.36, cx - r * 0.27 + tipSway, hy + r * 0.48);
    c.quadraticCurveTo(cx, hy + r * 0.44, cx + r * 0.27 + tipSway, hy + r * 0.48);
    c.bezierCurveTo(cx + r * 0.46 + tipSway, hy + r * 0.36, cx + r * 0.54, hy + r * 0.16, cx + r * 0.56, hy - r * 0.1);
    c.bezierCurveTo(cx + r * 0.58, hy - r * 0.54, cx + r * 0.36, hy - r * 0.82, cx + r * 0.1, hy - r * 0.78);
    c.closePath();
  };
  traceBobOuter();
  c.fillStyle = ink;
  c.fill();
  c.strokeStyle = subtleRim;
  c.lineWidth = Math.max(1.2, sw * 0.44);
  c.stroke();

  // Symmetrical rounded white ears peeking neatly out on both sides (iconic silhouette feature!)
  for (const side of [-1, 1] as const) {
    c.fillStyle = paper;
    c.strokeStyle = ink;
    c.lineWidth = sw * 0.94;
    c.beginPath();
    c.ellipse(
      cx + side * r * 0.515,
      hy - r * 0.02,
      r * 0.072,
      r * 0.145,
      side * 0.14,
      0,
      Math.PI * 2
    );
    c.fill();
    c.stroke();
  }

  // Smooth Crisp White Oval Face with Bold Black Outline
  const traceFace = () => {
    c.beginPath();
    c.moveTo(cx - r * 0.41, hy - r * 0.18);
    c.bezierCurveTo(cx - r * 0.42, hy - r * 0.58, cx + r * 0.42, hy - r * 0.58, cx + r * 0.41, hy - r * 0.18);
    c.bezierCurveTo(cx + r * 0.4, hy + r * 0.18, cx + r * 0.23, hy + r * 0.44, cx, hy + r * 0.465);
    c.bezierCurveTo(cx - r * 0.23, hy + r * 0.44, cx - r * 0.4, hy + r * 0.18, cx - r * 0.41, hy - r * 0.18);
    c.closePath();
  };
  traceFace();
  c.fillStyle = paper;
  c.fill();
  c.strokeStyle = ink;
  c.lineWidth = sw * 0.96;
  c.stroke();

  // Minimalist Gently Curved Dark Eyebrows
  const browBaseY = hy - r * 0.185;
  const leftBrowLift = isHype ? -r * 0.032 : isMom ? -r * 0.016 : isWitty ? r * 0.012 : isThinking ? -r * 0.014 : 0;
  const rightBrowLift = isHype ? -r * 0.032 : isMom ? -r * 0.016 : isWitty ? -r * 0.042 : isThinking ? -r * 0.024 : 0;

  c.strokeStyle = ink;
  c.lineWidth = sw * 0.95;
  for (const side of [-1, 1] as const) {
    const lift = side < 0 ? leftBrowLift : rightBrowLift;
    c.beginPath();
    c.moveTo(cx + side * r * 0.095, browBaseY + r * 0.01 + lift);
    c.quadraticCurveTo(
      cx + side * r * 0.21,
      browBaseY - r * 0.036 + lift,
      cx + side * r * 0.315,
      browBaseY + r * 0.008 + lift
    );
    c.stroke();
  }

  // Expressive Minimalist Solid-Black Oval Eyes with Sleek Upper Lash Curves
  const eyeY = hy - r * 0.032;
  const eyeVis = Math.max(0.05, 1.0 - sim.blink);
  const happyArcEyes = emo === 'dance';

  for (const side of [-1, 1] as const) {
    const ex = cx + side * r * 0.195;
    const ew = r * 0.056;
    const eh = r * 0.088;

    if (happyArcEyes) {
      c.strokeStyle = ink;
      c.lineWidth = sw * 1.05;
      c.beginPath();
      c.arc(ex, eyeY + r * 0.024, r * 0.085, Math.PI * 1.12, Math.PI * 1.88);
      c.stroke();
    } else if (eyeVis < 0.22) {
      c.strokeStyle = ink;
      c.lineWidth = sw * 1.02;
      c.beginPath();
      c.arc(ex, eyeY - r * 0.01, r * 0.09, Math.PI * 0.14, Math.PI * 0.86);
      c.stroke();
    } else {
      const curH = eh * eyeVis;
      const gx = ex + sim.gazeX * r * 0.022;
      const gy = eyeY + sim.gazeY * r * 0.016 + r * 0.012;

      // Solid black vertical oval eye
      c.fillStyle = ink;
      c.beginPath();
      c.ellipse(gx, gy, ew, curH, 0, 0, Math.PI * 2);
      c.fill();

      // Subtle tiny crisp white catchlight so eyes feel alive without cluttering minimalist ink style
      c.fillStyle = 'rgba(255, 255, 255, 0.9)';
      c.beginPath();
      c.arc(gx - ew * 0.34, gy - curH * 0.32, Math.max(1.2, r * 0.014), 0, Math.PI * 2);
      c.fill();

      // Clean sleek curved upper lashline with delicate outward flick (exact reference silhouette)
      c.strokeStyle = ink;
      c.lineWidth = sw * 0.92;
      c.beginPath();
      c.moveTo(ex - side * r * 0.085, eyeY - curH * 0.56);
      c.quadraticCurveTo(ex, eyeY - curH * 1.18, ex + side * r * 0.105, eyeY - curH * 0.62);
      c.quadraticCurveTo(ex + side * r * 0.125, eyeY - curH * 0.7, ex + side * r * 0.135, eyeY - curH * 0.82);
      c.stroke();
    }
  }

  // Minimalist Tiny Delicate Angled Nose Mark (`<`)
  const ny = hy + r * 0.125;
  c.strokeStyle = ink;
  c.lineWidth = sw * 0.68;
  c.beginPath();
  c.moveTo(cx + r * 0.012, ny - r * 0.032);
  c.lineTo(cx - r * 0.024, ny + r * 0.008);
  c.lineTo(cx + r * 0.006, ny + r * 0.034);
  c.stroke();

  // Minimalist Expressive Mouth & Smooth 60fps Audio Lip-Sync
  const my = hy + r * 0.275;
  if (voiceMuted) {
    c.strokeStyle = ink;
    c.lineWidth = sw * 0.82;
    c.beginPath();
    c.moveTo(cx - r * 0.048, my - r * 0.026);
    c.lineTo(cx + r * 0.048, my + r * 0.026);
    c.moveTo(cx + r * 0.048, my - r * 0.026);
    c.lineTo(cx - r * 0.048, my + r * 0.026);
    c.stroke();
  } else if (sim.mouth > 0.06) {
    const open = Math.min(1, sim.mouth);
    const mw = r * (0.042 + 0.065 * open + 0.03 * Math.max(0, sim.wide));
    const mh = r * (0.04 + 0.082 * open);

    c.save();
    c.beginPath();
    c.ellipse(cx, my, mw, mh, 0, 0, Math.PI * 2);
    c.fillStyle = ink;
    c.fill();
    c.clip();
    if (open > 0.35 && mw > r * 0.07) {
      c.fillStyle = paper;
      c.fillRect(cx - mw, my - mh, mw * 2, mh * 0.42);
    }
    c.restore();
  } else if (isHype) {
    // Cheerful crisp open-smile D-shape
    const mw = r * 0.115;
    const mh = r * 0.075;
    c.beginPath();
    c.moveTo(cx - mw, my - r * 0.015);
    c.quadraticCurveTo(cx, my - r * 0.005, cx + mw, my - r * 0.015);
    c.quadraticCurveTo(cx + mw * 0.78, my + mh, cx, my + mh);
    c.quadraticCurveTo(cx - mw * 0.78, my + mh, cx - mw, my - r * 0.015);
    c.closePath();
    c.fillStyle = ink;
    c.fill();
  } else if (isThinking) {
    // Signature cute curious tiny 'o' dot from the reference illustration!
    c.fillStyle = ink;
    c.beginPath();
    c.ellipse(cx, my, r * 0.028, r * 0.044, 0, 0, Math.PI * 2);
    c.fill();
  } else if (isWitty) {
    c.strokeStyle = ink;
    c.lineWidth = sw * 0.82;
    c.beginPath();
    c.moveTo(cx - r * 0.08, my + r * 0.01);
    c.quadraticCurveTo(cx + r * 0.02, my + r * 0.024, cx + r * 0.1, my - r * 0.022);
    c.stroke();
  } else {
    // Clean warm minimalist smile (gently wider in caring mode)
    const smileW = isMom ? r * 0.115 : r * 0.092;
    const smileDrop = isMom ? r * 0.048 : r * 0.036;
    c.strokeStyle = ink;
    c.lineWidth = sw * 0.82;
    c.beginPath();
    c.moveTo(cx - smileW, my - r * 0.012);
    c.quadraticCurveTo(cx, my + smileDrop, cx + smileW, my - r * 0.012);
    c.stroke();
  }

  // Front Parted Sleek Short-Bob Curtain Bangs Curving Inward to Chin-Level Tapered Tips!
  c.fillStyle = ink;
  // Left face-framing bob lock
  c.beginPath();
  c.moveTo(cx + r * 0.02, hy - r * 0.56);
  c.bezierCurveTo(cx - r * 0.18, hy - r * 0.52, cx - r * 0.34, hy - r * 0.28, cx - r * 0.39, hy - r * 0.04);
  c.bezierCurveTo(cx - r * 0.42, hy + r * 0.18, cx - r * 0.36 + tipSway, hy + r * 0.36, cx - r * 0.22 + tipSway, hy + r * 0.52);
  c.bezierCurveTo(cx - r * 0.44 + tipSway, hy + r * 0.46, cx - r * 0.55, hy + r * 0.24, cx - r * 0.54, hy - r * 0.06);
  c.bezierCurveTo(cx - r * 0.55, hy - r * 0.46, cx - r * 0.32, hy - r * 0.84, cx + r * 0.04, hy - r * 0.78);
  c.closePath();
  c.fill();

  // Right face-framing bob lock
  c.beginPath();
  c.moveTo(cx + r * 0.02, hy - r * 0.56);
  c.bezierCurveTo(cx + r * 0.2, hy - r * 0.5, cx + r * 0.34, hy - r * 0.26, cx + r * 0.39, hy - r * 0.04);
  c.bezierCurveTo(cx + r * 0.42, hy + r * 0.18, cx + r * 0.36 + tipSway, hy + r * 0.36, cx + r * 0.22 + tipSway, hy + r * 0.52);
  c.bezierCurveTo(cx + r * 0.44 + tipSway, hy + r * 0.46, cx + r * 0.55, hy + r * 0.24, cx + r * 0.54, hy - r * 0.06);
  c.bezierCurveTo(cx + r * 0.55, hy - r * 0.46, cx + r * 0.34, hy - r * 0.82, cx + r * 0.04, hy - r * 0.78);
  c.closePath();
  c.fill();

  c.restore(); // end head tilt transform

  // Subtle persona micro-accent for Mom / Hype modes
  if (!reducedMotion) {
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
      c.fillText('✦', cx + r * 0.82, hy - r * 0.48 + Math.sin(sim.t * 4.2) * r * 0.04);
      c.fillText('✦', cx - r * 0.82, hy - r * 0.36 + Math.cos(sim.t * 3.8) * r * 0.035);
    }
  }

  c.restore();
}

