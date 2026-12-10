import type { SivamRigPose } from './sivamStateMachine';

/**
 * Layered 2.5D Pixar-Shaded Canvas Renderer for Anbe - SIVAM.
 *
 * Explicitly separated layers matching the Rive rig specification:
 *  1. Backdrop_Aura      — Soft coastal studio vignette & vocal-reactive glow
 *  2. Torso_Jacket       — Sandalwood-Ocean Teal zip hoodie + Soft Ivory crewneck + metallic zipper
 *  3. Lotus_Lapel_Pin    — Glowing golden-amber 3-petal lotus accent on left lapel
 *  4. Hair_Back          — Warm chestnut volumetric back hair with inverse 2.5D parallax
 *  5. Head_Base          — Neck + chin occlusion, translucent Pixar ears, volumetric rounded face, blush, button nose
 *  6. Eye_L & Eye_R      — Sclera + eyelid cast shadow, cursor-tracking Iris_Pupil with twin catchlights, Eyelid_Top
 *  7. Eyebrow_L & R      — Plump warm-brown expressive brows (Listening / Mom Comfort / Hype / Witty)
 *  8. Mouth_Group        — 5 smoothly morphed visemes: Rest_Smile, Mom_Comfort_Soft_Smile, Wide_E, Open_A, Round_O
 *  9. Hair_Front         — Multi-layered swept Pixar chestnut hair locks with forehead cast shadow & silky sheen
 */

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function drawBackdropAura(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  pose: SivamRigPose
) {
  const cx = w * 0.5;
  const cy = h * 0.48;
  const r = w * 0.54;

  // Deep Coastal Calm studio base
  const bg = ctx.createRadialGradient(cx, cy * 0.82, r * 0.08, cx, cy, r * 1.15);
  bg.addColorStop(0, '#2B5360');
  bg.addColorStop(0.52, '#1D3944');
  bg.addColorStop(1, '#102128');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Mood-reactive soft studio rim aura behind SIVAM
  const auraR = w * (0.44 + 0.08 * pose.auraEnergy + 0.025 * pose.breath);
  const aura = ctx.createRadialGradient(cx, cy * 0.96, r * 0.06, cx, cy * 0.96, auraR);
  aura.addColorStop(0, hexToRgba(pose.auraAccent, 0.22 + 0.14 * pose.auraEnergy));
  aura.addColorStop(0.45, hexToRgba(pose.auraPrimary, 0.24 + 0.16 * pose.auraEnergy));
  aura.addColorStop(1, hexToRgba(pose.auraPrimary, 0));
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, cy * 0.96, auraR, 0, Math.PI * 2);
  ctx.fill();

  // Warm upper-left key studio light bloom
  const keyBloom = ctx.createRadialGradient(w * 0.24, h * 0.16, 0, w * 0.24, h * 0.16, w * 0.55);
  keyBloom.addColorStop(0, 'rgba(255, 244, 224, 0.16)');
  keyBloom.addColorStop(1, 'rgba(255, 244, 224, 0)');
  ctx.fillStyle = keyBloom;
  ctx.fillRect(0, 0, w, h);
}

function drawTorsoJacketAndLotusPin(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  s: number,
  pose: SivamRigPose
) {
  const floatY = -pose.shoulderFloat * s;
  const breathScaleX = 1 + pose.breath * 0.014;
  const breathScaleY = 1 + pose.breath * 0.01;
  const tx = cx + pose.parallaxX * s * 0.012;
  const ty = baseY + floatY;

  ctx.save();
  ctx.translate(tx, ty);
  ctx.scale(breathScaleX, breathScaleY);

  // 1. Soft hood / collar roll behind neck (signature Pixar rounded hoodie collar)
  const collarGrad = ctx.createLinearGradient(-s * 0.24, -s * 0.08, s * 0.24, s * 0.08);
  collarGrad.addColorStop(0, '#5D989E');
  collarGrad.addColorStop(0.45, '#3F767E');
  collarGrad.addColorStop(1, '#264E56');

  ctx.beginPath();
  ctx.moveTo(-s * 0.23, s * 0.05);
  ctx.bezierCurveTo(-s * 0.28, -s * 0.04, -s * 0.18, -s * 0.11, 0, -s * 0.095);
  ctx.bezierCurveTo(s * 0.18, -s * 0.11, s * 0.28, -s * 0.04, s * 0.23, s * 0.05);
  ctx.bezierCurveTo(s * 0.14, s * 0.08, -s * 0.14, s * 0.08, -s * 0.23, s * 0.05);
  ctx.closePath();
  ctx.fillStyle = collarGrad;
  ctx.fill();

  // Inner hood shadow recess
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.01, s * 0.17, s * 0.068, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#1C3C44';
  ctx.fill();

  // 2. Soft Ivory Crewneck Shirt (center torso)
  const shirtGrad = ctx.createLinearGradient(-s * 0.14, -s * 0.02, s * 0.16, s * 0.34);
  shirtGrad.addColorStop(0, '#FCF9F2');
  shirtGrad.addColorStop(0.55, '#F2EBDD');
  shirtGrad.addColorStop(1, '#DDD2BF');

  ctx.beginPath();
  ctx.moveTo(-s * 0.16, -s * 0.01);
  ctx.quadraticCurveTo(0, s * 0.085, s * 0.16, -s * 0.01);
  ctx.lineTo(s * 0.2, s * 0.36);
  ctx.lineTo(-s * 0.2, s * 0.36);
  ctx.closePath();
  ctx.fillStyle = shirtGrad;
  ctx.fill();

  // Crewneck ribbed trim
  ctx.beginPath();
  ctx.moveTo(-s * 0.145, -s * 0.015);
  ctx.quadraticCurveTo(0, s * 0.095, s * 0.145, -s * 0.015);
  ctx.strokeStyle = '#DFD5C3';
  ctx.lineWidth = s * 0.022;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-s * 0.142, -s * 0.017);
  ctx.quadraticCurveTo(0, s * 0.09, s * 0.142, -s * 0.017);
  ctx.strokeStyle = '#FAF6EE';
  ctx.lineWidth = s * 0.01;
  ctx.stroke();

  // Soft cast shadows from jacket edges onto ivory shirt
  for (const side of [-1, 1]) {
    const shGrad = ctx.createLinearGradient(side * s * 0.1, s * 0.14, side * s * 0.04, s * 0.16);
    shGrad.addColorStop(0, 'rgba(30, 56, 66, 0.22)');
    shGrad.addColorStop(1, 'rgba(30, 56, 66, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.moveTo(side * s * 0.16, s * 0.01);
    ctx.quadraticCurveTo(side * s * 0.1, s * 0.16, side * s * 0.11, s * 0.36);
    ctx.lineTo(side * s * 0.04, s * 0.36);
    ctx.lineTo(side * s * 0.08, s * 0.02);
    ctx.closePath();
    ctx.fill();
  }

  // 3. Ocean-Teal / Sandalwood-Teal Zip Jacket Panels (Left & Right)
  for (const side of [-1, 1]) {
    const isLeftViewer = side < 0;
    const panelGrad = ctx.createRadialGradient(
      side * s * 0.24 - s * 0.06,
      s * 0.03,
      s * 0.03,
      side * s * 0.24,
      s * 0.16,
      s * 0.34
    );
    if (isLeftViewer) {
      panelGrad.addColorStop(0, '#6CA9AE'); // soft warm studio key light on left shoulder
      panelGrad.addColorStop(0.45, '#4A838A');
      panelGrad.addColorStop(0.85, '#33626A');
      panelGrad.addColorStop(1, '#254B52');
    } else {
      panelGrad.addColorStop(0, '#599298');
      panelGrad.addColorStop(0.5, '#3E737A');
      panelGrad.addColorStop(0.88, '#2A555D');
      panelGrad.addColorStop(1, '#1E3F46');
    }

    ctx.beginPath();
    ctx.moveTo(side * s * 0.15, -s * 0.01);
    // Rounded shoulder arc
    ctx.bezierCurveTo(
      side * s * 0.33,
      s * 0.01,
      side * s * 0.44,
      s * 0.12,
      side * s * 0.47,
      s * 0.36
    );
    ctx.lineTo(side * s * 0.095, s * 0.36);
    // Softly curved open zipper edge
    ctx.bezierCurveTo(
      side * s * 0.1,
      s * 0.19,
      side * s * 0.125,
      s * 0.08,
      side * s * 0.15,
      -s * 0.01
    );
    ctx.closePath();
    ctx.fillStyle = panelGrad;
    ctx.fill();

    // Soft shoulder studio rim highlight
    ctx.beginPath();
    ctx.moveTo(side * s * 0.18, s * 0.005);
    ctx.bezierCurveTo(
      side * s * 0.32,
      s * 0.025,
      side * s * 0.41,
      s * 0.11,
      side * s * 0.445,
      s * 0.25
    );
    ctx.strokeStyle = isLeftViewer
      ? 'rgba(220, 245, 244, 0.38)'
      : 'rgba(185, 224, 224, 0.24)';
    ctx.lineWidth = s * 0.012;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Subtle fabric raglan seam line
    ctx.beginPath();
    ctx.moveTo(side * s * 0.22, s * 0.03);
    ctx.quadraticCurveTo(side * s * 0.3, s * 0.16, side * s * 0.31, s * 0.34);
    ctx.strokeStyle = 'rgba(20, 44, 52, 0.2)';
    ctx.lineWidth = s * 0.006;
    ctx.stroke();

    // Brushed metallic zipper track + fine teeth along inner jacket border
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(side * s * 0.145, s * 0.008);
    ctx.bezierCurveTo(
      side * s * 0.122,
      s * 0.09,
      side * s * 0.098,
      s * 0.19,
      side * s * 0.094,
      s * 0.35
    );
    ctx.strokeStyle = '#33535B';
    ctx.lineWidth = s * 0.015;
    ctx.stroke();

    ctx.setLineDash([s * 0.007, s * 0.007]);
    ctx.strokeStyle = '#D9E4E6';
    ctx.lineWidth = s * 0.0075;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 4. Lotus_Lapel_Pin — Glowing Golden-Amber Lotus Emblem on Wearer's Left Lapel
  const pinX = s * 0.205;
  const pinY = s * 0.145;
  const pinR = s * 0.036;

  // Warm ambient golden-amber glow around pin
  const pinHalo = ctx.createRadialGradient(pinX, pinY, 0, pinX, pinY, pinR * 2.5);
  pinHalo.addColorStop(0, `rgba(246, 206, 102, ${(0.48 * pose.lotusGlow).toFixed(3)})`);
  pinHalo.addColorStop(0.55, `rgba(212, 175, 55, ${(0.18 * pose.lotusGlow).toFixed(3)})`);
  pinHalo.addColorStop(1, 'rgba(212, 175, 55, 0)');
  ctx.fillStyle = pinHalo;
  ctx.beginPath();
  ctx.arc(pinX, pinY, pinR * 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Lotus pin metallic base & 3 sculpted petals
  ctx.save();
  ctx.translate(pinX, pinY);
  const goldGrad = ctx.createLinearGradient(-pinR, -pinR, pinR, pinR);
  goldGrad.addColorStop(0, '#FFF1B8');
  goldGrad.addColorStop(0.45, '#E4BA4E');
  goldGrad.addColorStop(1, '#A6781E');

  // Subtle drop shadow on fabric
  ctx.fillStyle = 'rgba(18, 36, 42, 0.36)';
  ctx.beginPath();
  ctx.ellipse(s * 0.003, s * 0.007, pinR * 0.95, pinR * 0.65, 0, 0, Math.PI * 2);
  ctx.fill();

  // Side petals
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, pinR * 0.5);
    ctx.quadraticCurveTo(side * pinR * 1.05, pinR * 0.28, side * pinR * 0.88, -pinR * 0.35);
    ctx.quadraticCurveTo(side * pinR * 0.38, -pinR * 0.12, 0, pinR * 0.5);
    ctx.closePath();
    ctx.fillStyle = goldGrad;
    ctx.fill();
  }
  // Center vertical lotus petal
  ctx.beginPath();
  ctx.moveTo(0, -pinR * 0.95);
  ctx.bezierCurveTo(pinR * 0.55, -pinR * 0.35, pinR * 0.45, pinR * 0.32, 0, pinR * 0.58);
  ctx.bezierCurveTo(-pinR * 0.45, pinR * 0.32, -pinR * 0.55, -pinR * 0.35, 0, -pinR * 0.95);
  ctx.closePath();
  ctx.fillStyle = goldGrad;
  ctx.fill();

  // Tiny luminous jewel dot at lotus heart
  ctx.beginPath();
  ctx.arc(0, pinR * 0.08, pinR * 0.16, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFCE8';
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

function drawNeck(
  ctx: CanvasRenderingContext2D,
  cx: number,
  neckTopY: number,
  s: number,
  pose: SivamRigPose
) {
  const nx = cx + pose.parallaxX * s * 0.015;
  const ny = neckTopY - pose.shoulderFloat * s * 0.4;
  const nw = s * 0.092;
  const nh = s * 0.18;

  ctx.save();
  ctx.translate(nx, ny);

  const neckGrad = ctx.createLinearGradient(-nw, 0, nw, 0);
  neckGrad.addColorStop(0, '#E8B696');
  neckGrad.addColorStop(0.35, '#F8D1B5');
  neckGrad.addColorStop(0.75, '#E4AD8B');
  neckGrad.addColorStop(1, '#CC9272');

  ctx.beginPath();
  ctx.moveTo(-nw * 0.92, -nh * 0.1);
  ctx.quadraticCurveTo(-nw * 0.88, nh * 0.55, -nw * 1.18, nh);
  ctx.quadraticCurveTo(0, nh * 1.16, nw * 1.18, nh);
  ctx.quadraticCurveTo(nw * 0.88, nh * 0.55, nw * 0.92, -nh * 0.1);
  ctx.closePath();
  ctx.fillStyle = neckGrad;
  ctx.fill();

  // Warm soft chin cast shadow on upper neck
  const chinSh = ctx.createRadialGradient(0, nh * 0.04, nw * 0.1, 0, nh * 0.16, nw * 1.25);
  chinSh.addColorStop(0, 'rgba(155, 86, 56, 0.52)');
  chinSh.addColorStop(0.65, 'rgba(155, 86, 56, 0.18)');
  chinSh.addColorStop(1, 'rgba(155, 86, 56, 0)');
  ctx.fillStyle = chinSh;
  ctx.beginPath();
  ctx.ellipse(0, nh * 0.16, nw * 1.05, nh * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawHairBack(
  ctx: CanvasRenderingContext2D,
  s: number,
  pose: SivamRigPose
) {
  // Inverse 2.5D parallax: back hair shifts slightly opposite to gaze
  const bx = -pose.parallaxX * s * 0.018 + pose.hairSway * s * 0.008;
  const by = -pose.parallaxY * s * 0.01;

  ctx.save();
  ctx.translate(bx, by);

  const backGrad = ctx.createRadialGradient(-s * 0.08, -s * 0.22, s * 0.05, 0, -s * 0.06, s * 0.42);
  backGrad.addColorStop(0, '#72462B');
  backGrad.addColorStop(0.55, '#4C2B18');
  backGrad.addColorStop(1, '#2D170C');

  // Soft voluminous chestnut silhouette behind temples & ears
  ctx.beginPath();
  ctx.moveTo(-s * 0.295, s * 0.03);
  ctx.bezierCurveTo(-s * 0.36, -s * 0.14, -s * 0.34, -s * 0.36, -s * 0.16, -s * 0.415);
  ctx.bezierCurveTo(-s * 0.03, -s * 0.45, s * 0.14, -s * 0.43, s * 0.24, -s * 0.36);
  ctx.bezierCurveTo(s * 0.36, -s * 0.27, s * 0.355, -s * 0.08, s * 0.295, s * 0.03);
  ctx.quadraticCurveTo(s * 0.24, s * 0.08, s * 0.2, s * 0.04);
  ctx.lineTo(-s * 0.2, s * 0.04);
  ctx.quadraticCurveTo(-s * 0.24, s * 0.08, -s * 0.295, s * 0.03);
  ctx.closePath();
  ctx.fillStyle = backGrad;
  ctx.fill();

  // Neat tapered sideburns hugging temples
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * s * 0.285, -s * 0.14);
    ctx.quadraticCurveTo(side * s * 0.295, -s * 0.02, side * s * 0.255, s * 0.055);
    ctx.quadraticCurveTo(side * s * 0.23, -s * 0.01, side * s * 0.235, -s * 0.12);
    ctx.closePath();
    ctx.fillStyle = '#4A2B18';
    ctx.fill();
  }

  ctx.restore();
}

function drawEars(ctx: CanvasRenderingContext2D, s: number, pose: SivamRigPose) {
  for (const side of [-1, 1]) {
    // Ears shift subtly behind the face as head turns
    const ex = side * s * 0.282 - pose.parallaxX * s * 0.012;
    const ey = s * 0.048 - pose.parallaxY * s * 0.008;

    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(side * 0.12);

    // Rounded Pixar ear outer lobe with warm subsurface edge
    const earGrad = ctx.createRadialGradient(-side * s * 0.015, -s * 0.015, s * 0.008, 0, 0, s * 0.08);
    earGrad.addColorStop(0, '#FBCFB4');
    earGrad.addColorStop(0.55, '#EAA988');
    earGrad.addColorStop(1, '#D58464'); // warm Pixar subsurface glow at ear rim

    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.056, s * 0.072, 0, 0, Math.PI * 2);
    ctx.fillStyle = earGrad;
    ctx.fill();

    // Inner ear warm shadow bowl
    const innerGrad = ctx.createRadialGradient(0, s * 0.005, s * 0.004, 0, s * 0.005, s * 0.045);
    innerGrad.addColorStop(0, 'rgba(182, 96, 68, 0.56)');
    innerGrad.addColorStop(1, 'rgba(182, 96, 68, 0)');
    ctx.fillStyle = innerGrad;
    ctx.beginPath();
    ctx.ellipse(-side * s * 0.006, s * 0.006, s * 0.034, s * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

function drawHeadBase(ctx: CanvasRenderingContext2D, s: number, pose: SivamRigPose) {
  // Smooth rounded Pixar head silhouette (soft forehead, full friendly cheeks, gentle tapered chin)
  const facePath = () => {
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.325);
    ctx.bezierCurveTo(s * 0.22, -s * 0.325, s * 0.295, -s * 0.17, s * 0.282, s * 0.02);
    ctx.bezierCurveTo(s * 0.272, s * 0.19, s * 0.16, s * 0.295, 0, s * 0.305);
    ctx.bezierCurveTo(-s * 0.16, s * 0.295, -s * 0.272, s * 0.19, -s * 0.282, s * 0.02);
    ctx.bezierCurveTo(-s * 0.295, -s * 0.17, -s * 0.22, -s * 0.325, 0, -s * 0.325);
    ctx.closePath();
  };

  // Volumetric 3D-like studio skin shading (upper-left warm key light -> soft peach midtone -> warm jaw shadow)
  const skinGrad = ctx.createRadialGradient(
    -s * 0.095 + pose.parallaxX * s * 0.015,
    -s * 0.11 + pose.parallaxY * s * 0.01,
    s * 0.03,
    0,
    s * 0.02,
    s * 0.37
  );
  skinGrad.addColorStop(0, '#FFE8D4');
  skinGrad.addColorStop(0.38, '#FCD6BC');
  skinGrad.addColorStop(0.75, '#EBB493');
  skinGrad.addColorStop(0.94, '#D69474');
  skinGrad.addColorStop(1, '#C58062');

  facePath();
  ctx.fillStyle = skinGrad;
  ctx.fill();

  // Clip interior skin shading layers cleanly inside face contour
  ctx.save();
  facePath();
  ctx.clip();

  // Subtle coastal studio bounce rim light on right cheek edge
  const rimGrad = ctx.createRadialGradient(s * 0.29, s * 0.08, s * 0.01, s * 0.29, s * 0.08, s * 0.14);
  rimGrad.addColorStop(0, 'rgba(186, 226, 226, 0.26)');
  rimGrad.addColorStop(1, 'rgba(186, 226, 226, 0)');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(-s * 0.35, -s * 0.35, s * 0.7, s * 0.7);

  // Soft warm ambient shadow along bottom chin curve
  const chinShade = ctx.createRadialGradient(0, s * 0.34, s * 0.02, 0, s * 0.32, s * 0.24);
  chinShade.addColorStop(0, 'rgba(166, 86, 58, 0.24)');
  chinShade.addColorStop(1, 'rgba(166, 86, 58, 0)');
  ctx.fillStyle = chinShade;
  ctx.fillRect(-s * 0.35, -s * 0.35, s * 0.7, s * 0.7);

  // Forehead hair cast shadow (gives instant 2.5D depth under Hair_Front!)
  const fShadowX = pose.parallaxX * s * 0.016 + pose.hairSway * s * 0.01;
  const fShadowY = -s * 0.21 + pose.parallaxY * s * 0.01;
  const foreShadow = ctx.createRadialGradient(fShadowX, fShadowY, s * 0.05, fShadowX, fShadowY + s * 0.04, s * 0.28);
  foreShadow.addColorStop(0, 'rgba(120, 62, 38, 0.34)');
  foreShadow.addColorStop(0.65, 'rgba(145, 76, 48, 0.12)');
  foreShadow.addColorStop(1, 'rgba(145, 76, 48, 0)');
  ctx.fillStyle = foreShadow;
  ctx.fillRect(-s * 0.35, -s * 0.36, s * 0.7, s * 0.35);

  // Soft Pixar Rosy Cheek Blush (moves forward with face features parallax)
  const fx = pose.parallaxX * s * 0.024;
  const fy = pose.parallaxY * s * 0.016;
  const blushAlpha = 0.2 + 0.16 * pose.cheekWarmth;
  for (const side of [-1, 1]) {
    const bx = side * s * 0.155 + fx;
    const by = s * 0.098 + fy - pose.eyeSmile * s * 0.012;
    const blush = ctx.createRadialGradient(bx, by, 0, bx, by, s * 0.095);
    blush.addColorStop(0, `rgba(232, 118, 92, ${blushAlpha.toFixed(3)})`);
    blush.addColorStop(0.58, `rgba(236, 134, 106, ${(blushAlpha * 0.42).toFixed(3)})`);
    blush.addColorStop(1, 'rgba(236, 134, 106, 0)');
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.ellipse(bx, by, s * 0.095, s * 0.064, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawPixarButtonNose(ctx: CanvasRenderingContext2D, s: number, pose: SivamRigPose) {
  // Nose protrudes farthest in Z, so it gets slightly stronger 2.5D parallax!
  const nx = pose.parallaxX * s * 0.032;
  const ny = s * 0.078 + pose.parallaxY * s * 0.02;

  ctx.save();
  ctx.translate(nx, ny);

  // Soft underside shadow beneath button nose
  const underGrad = ctx.createRadialGradient(0, s * 0.014, s * 0.004, 0, s * 0.018, s * 0.056);
  underGrad.addColorStop(0, 'rgba(176, 94, 64, 0.42)');
  underGrad.addColorStop(0.6, 'rgba(176, 94, 64, 0.14)');
  underGrad.addColorStop(1, 'rgba(176, 94, 64, 0)');
  ctx.fillStyle = underGrad;
  ctx.beginPath();
  ctx.ellipse(0, s * 0.016, s * 0.055, s * 0.026, 0, 0, Math.PI * 2);
  ctx.fill();

  // Warm soft rounded nose volume
  const noseGrad = ctx.createRadialGradient(-s * 0.014, -s * 0.014, s * 0.004, 0, 0, s * 0.052);
  noseGrad.addColorStop(0, '#FFECE0');
  noseGrad.addColorStop(0.45, '#FAD0B6');
  noseGrad.addColorStop(0.85, '#E49F7F');
  noseGrad.addColorStop(1, 'rgba(228, 159, 127, 0)');
  ctx.fillStyle = noseGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.048, s * 0.034, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft glossy tip highlight
  ctx.fillStyle = 'rgba(255, 250, 244, 0.58)';
  ctx.beginPath();
  ctx.ellipse(-s * 0.012, -s * 0.011, s * 0.015, s * 0.009, -0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawPixarEyes(ctx: CanvasRenderingContext2D, s: number, pose: SivamRigPose) {
  const fx = pose.parallaxX * s * 0.024;
  const fy = pose.parallaxY * s * 0.016;
  const eyeY = -s * 0.012 + fy;
  const eyeSpacing = s * 0.118;
  const rx = s * 0.072;
  const ry = s * 0.076;
  const openAmt = Math.max(0, 1 - pose.blink);

  for (const side of [-1, 1]) {
    const ex = side * eyeSpacing + fx;

    ctx.save();
    ctx.translate(ex, eyeY);

    // 1. Soft orbital socket occlusion (gentle warm skin shading around eye)
    const sockGrad = ctx.createRadialGradient(0, -s * 0.006, rx * 0.72, 0, 0, rx * 1.48);
    sockGrad.addColorStop(0, 'rgba(175, 102, 74, 0.22)');
    sockGrad.addColorStop(1, 'rgba(175, 102, 74, 0)');
    ctx.fillStyle = sockGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 1.45, ry * 1.42, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eye opening contour (gently lifted at bottom when smiling warmly)
    const smileLift = pose.eyeSmile * ry * 0.24;
    const drawEyeAperture = () => {
      ctx.beginPath();
      ctx.moveTo(-rx, s * 0.004);
      ctx.bezierCurveTo(-rx * 0.92, -ry * 1.12, rx * 0.92, -ry * 1.12, rx, s * 0.004);
      ctx.bezierCurveTo(
        rx * 0.88,
        ry * 1.02 - smileLift,
        -rx * 0.88,
        ry * 1.02 - smileLift,
        -rx,
        s * 0.004
      );
      ctx.closePath();
    };

    if (openAmt > 0.06) {
      // 2. Sclera (bright pearlescent white with subtle 3D spherical shading)
      ctx.save();
      drawEyeAperture();
      ctx.clip();

      const scleraGrad = ctx.createRadialGradient(-rx * 0.18, -ry * 0.15, rx * 0.08, 0, 0, rx * 1.12);
      scleraGrad.addColorStop(0, '#FFFFFF');
      scleraGrad.addColorStop(0.7, '#FBF7F3');
      scleraGrad.addColorStop(1, '#DED5CE');
      ctx.fillStyle = scleraGrad;
      ctx.fillRect(-rx * 1.2, -ry * 1.2, rx * 2.4, ry * 2.4);

      // 3. Iris_Pupil (Cursor-tracking inside clipped sclera!)
      const irisX = pose.gazeX * rx * 0.34 - side * rx * 0.04;
      const irisY = pose.gazeY * ry * 0.26 + ry * 0.04;
      const irisR = rx * 0.61;

      // Outer dark chocolate limbal ring
      ctx.beginPath();
      ctx.arc(irisX, irisY, irisR, 0, Math.PI * 2);
      ctx.fillStyle = '#2B1308';
      ctx.fill();

      // Rich luminous warm-brown Pixar iris gradient
      const irisGrad = ctx.createRadialGradient(
        irisX,
        irisY + irisR * 0.12,
        irisR * 0.12,
        irisX,
        irisY,
        irisR * 0.92
      );
      irisGrad.addColorStop(0, '#4E240E');
      irisGrad.addColorStop(0.45, '#8A481E');
      irisGrad.addColorStop(0.78, '#A95E29');
      irisGrad.addColorStop(0.95, '#3E1C0C');
      ctx.beginPath();
      ctx.arc(irisX, irisY, irisR * 0.91, 0, Math.PI * 2);
      ctx.fillStyle = irisGrad;
      ctx.fill();

      // Warm amber lower crescent internal bounce light (hallmark of animated-film eyes!)
      const bounceGrad = ctx.createRadialGradient(
        irisX,
        irisY + irisR * 0.48,
        0,
        irisX,
        irisY + irisR * 0.42,
        irisR * 0.65
      );
      bounceGrad.addColorStop(0, 'rgba(244, 178, 92, 0.72)');
      bounceGrad.addColorStop(1, 'rgba(244, 178, 92, 0)');
      ctx.fillStyle = bounceGrad;
      ctx.beginPath();
      ctx.arc(irisX, irisY, irisR * 0.88, 0, Math.PI * 2);
      ctx.fill();

      // Velvet deep pupil
      const pupilR = irisR * 0.48;
      ctx.beginPath();
      ctx.arc(irisX, irisY, pupilR, 0, Math.PI * 2);
      ctx.fillStyle = '#140804';
      ctx.fill();

      // Primary glossy studio catchlight (upper-left)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.beginPath();
      ctx.ellipse(
        irisX - irisR * 0.34,
        irisY - irisR * 0.32,
        irisR * 0.24,
        irisR * 0.19,
        -0.45,
        0,
        Math.PI * 2
      );
      ctx.fill();

      // Secondary tiny bounce catchlight (lower-right)
      ctx.fillStyle = 'rgba(255, 246, 232, 0.78)';
      ctx.beginPath();
      ctx.arc(irisX + irisR * 0.32, irisY + irisR * 0.28, irisR * 0.1, 0, Math.PI * 2);
      ctx.fill();

      // Upper eyelid soft cast shadow across top of sclera & iris
      const lidShadow = ctx.createLinearGradient(0, -ry, 0, -ry * 0.12);
      lidShadow.addColorStop(0, 'rgba(42, 22, 16, 0.34)');
      lidShadow.addColorStop(0.55, 'rgba(42, 22, 16, 0.1)');
      lidShadow.addColorStop(1, 'rgba(42, 22, 16, 0)');
      ctx.fillStyle = lidShadow;
      ctx.fillRect(-rx * 1.1, -ry * 1.1, rx * 2.2, ry * 1.1);

      // 4. Eyelid_Top — Smooth descending skin-toned lid during blink
      if (pose.blink > 0.02) {
        const lidBottomY = -ry * 1.1 + pose.blink * (ry * 2.15 - smileLift);
        const lidGrad = ctx.createLinearGradient(0, -ry * 1.2, 0, lidBottomY);
        lidGrad.addColorStop(0, '#E8AD8D');
        lidGrad.addColorStop(0.7, '#F6C8AC');
        lidGrad.addColorStop(1, '#E09F7E');
        ctx.fillStyle = lidGrad;
        ctx.beginPath();
        ctx.rect(-rx * 1.15, -ry * 1.25, rx * 2.3, lidBottomY + ry * 1.25);
        ctx.fill();

        // Lash rim descending with Eyelid_Top
        ctx.beginPath();
        ctx.moveTo(-rx * 1.02, lidBottomY);
        ctx.quadraticCurveTo(0, lidBottomY + ry * 0.18 * pose.blink, rx * 1.02, lidBottomY);
        ctx.strokeStyle = '#331B10';
        ctx.lineWidth = s * 0.011;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      ctx.restore();

      // 5. Lush curved upper lash rim & subtle soft lower lid crease
      ctx.beginPath();
      ctx.moveTo(-rx * 1.03, s * 0.002);
      ctx.bezierCurveTo(-rx * 0.9, -ry * 1.16, rx * 0.9, -ry * 1.16, rx * 1.03, s * 0.002);
      ctx.strokeStyle = '#341B10';
      ctx.lineWidth = s * 0.0145;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Delicate upper eyelid fold crease
      ctx.beginPath();
      ctx.moveTo(-rx * 0.72, -ry * 1.02);
      ctx.quadraticCurveTo(0, -ry * 1.28, rx * 0.72, -ry * 1.02);
      ctx.strokeStyle = 'rgba(176, 102, 74, 0.34)';
      ctx.lineWidth = s * 0.005;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Subtle soft lower eye rim
      ctx.beginPath();
      ctx.moveTo(-rx * 0.78, ry * 0.56 - smileLift * 0.5);
      ctx.quadraticCurveTo(0, ry * 1.08 - smileLift, rx * 0.78, ry * 0.56 - smileLift * 0.5);
      ctx.strokeStyle = 'rgba(164, 98, 72, 0.28)';
      ctx.lineWidth = s * 0.005;
      ctx.lineCap = 'round';
      ctx.stroke();
    } else {
      // Fully blinked peaceful curved lash arc
      ctx.beginPath();
      ctx.moveTo(-rx * 0.96, s * 0.01);
      ctx.quadraticCurveTo(0, ry * 0.44, rx * 0.96, s * 0.01);
      ctx.strokeStyle = '#341B10';
      ctx.lineWidth = s * 0.014;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    ctx.restore();
  }
}

function drawPixarEyebrows(ctx: CanvasRenderingContext2D, s: number, pose: SivamRigPose) {
  const fx = pose.parallaxX * s * 0.025;
  const fy = pose.parallaxY * s * 0.016;

  const brows: Array<{
    side: -1 | 1;
    height: number;
    tilt: number;
    arch: number;
  }> = [
    { side: -1, height: pose.browLHeight, tilt: pose.browLTilt, arch: pose.browLArch },
    { side: 1, height: pose.browRHeight, tilt: pose.browRTilt, arch: pose.browRArch },
  ];

  for (const b of brows) {
    const bx = b.side * s * 0.12 + fx;
    const by = -s * 0.128 + fy - b.height * s * 0.028;
    const halfW = s * 0.068;

    // Inner & outer endpoints with sympathetic/witty tilt
    const innerX = -b.side * halfW;
    const outerX = b.side * halfW;
    const innerY = -b.tilt * s * 0.018;
    const outerY = s * 0.012 + b.tilt * s * 0.008;
    const ctrlY = -s * 0.018 - b.arch * s * 0.026;

    ctx.save();
    ctx.translate(bx, by);

    // Subtle soft brow shadow on skin
    ctx.beginPath();
    ctx.moveTo(innerX, innerY + s * 0.007);
    ctx.quadraticCurveTo(b.side * s * 0.01, ctrlY + s * 0.007, outerX, outerY + s * 0.007);
    ctx.strokeStyle = 'rgba(130, 72, 46, 0.22)';
    ctx.lineWidth = s * 0.028;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Plump sculpted warm-brown Pixar eyebrow body
    const browGrad = ctx.createLinearGradient(0, ctrlY - s * 0.015, 0, outerY + s * 0.015);
    browGrad.addColorStop(0, '#6B4025');
    browGrad.addColorStop(0.55, '#4A2916');
    browGrad.addColorStop(1, '#361C0E');

    ctx.beginPath();
    ctx.moveTo(innerX, innerY - s * 0.013);
    ctx.quadraticCurveTo(b.side * s * 0.008, ctrlY - s * 0.014, outerX, outerY - s * 0.005);
    ctx.quadraticCurveTo(outerX + b.side * s * 0.006, outerY + s * 0.004, outerX - b.side * s * 0.004, outerY + s * 0.009);
    ctx.quadraticCurveTo(b.side * s * 0.006, ctrlY + s * 0.013, innerX, innerY + s * 0.013);
    ctx.quadraticCurveTo(innerX - b.side * s * 0.01, innerY, innerX, innerY - s * 0.013);
    ctx.closePath();
    ctx.fillStyle = browGrad;
    ctx.fill();

    // Soft top hair sheen on brow
    ctx.beginPath();
    ctx.moveTo(innerX * 0.78, innerY - s * 0.006);
    ctx.quadraticCurveTo(b.side * s * 0.006, ctrlY - s * 0.006, outerX * 0.75, outerY - s * 0.001);
    ctx.strokeStyle = 'rgba(196, 138, 96, 0.34)';
    ctx.lineWidth = s * 0.0055;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.restore();
  }
}

function drawPixarMouthGroup(ctx: CanvasRenderingContext2D, s: number, pose: SivamRigPose) {
  const fx = pose.parallaxX * s * 0.026;
  const fy = pose.parallaxY * s * 0.018;
  const mx = fx + pose.smirkSkew * s * 0.01;
  const my = s * 0.168 + fy;

  const { wideE, openA, roundO, momSoftSmile } = pose.visemes;
  const openAmt = pose.mouthOpen01;
  const hypeBoost = pose.moodMode === 2 ? 1 : 0;

  ctx.save();
  ctx.translate(mx, my);

  if (openAmt <= 0.05) {
    // ── Closed Visemes: Rest_Smile, Mom_Comfort_Soft_Smile, Hype Grin, Witty Half-Smirk ──
    const halfW = s * (0.102 + 0.014 * momSoftSmile + 0.018 * hypeBoost - 0.008 * pose.smirkSkew);
    const curveDip = s * (0.032 + 0.008 * momSoftSmile + 0.014 * hypeBoost);
    const leftLift = -s * 0.005 - hypeBoost * s * 0.008 + pose.smirkSkew * s * 0.014;
    const rightLift = -s * 0.005 - hypeBoost * s * 0.008 - pose.smirkSkew * s * 0.022;

    // Subtle soft lower-lip pillow shadow beneath the smile
    const lipSh = ctx.createRadialGradient(0, curveDip * 0.92, s * 0.004, 0, curveDip * 0.92, halfW * 0.75);
    lipSh.addColorStop(0, 'rgba(182, 98, 72, 0.25)');
    lipSh.addColorStop(1, 'rgba(182, 98, 72, 0)');
    ctx.fillStyle = lipSh;
    ctx.beginPath();
    ctx.ellipse(0, curveDip * 0.95, halfW * 0.65, s * 0.02, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft warm lower-lip sheen highlight
    ctx.fillStyle = 'rgba(255, 238, 224, 0.42)';
    ctx.beginPath();
    ctx.ellipse(0, curveDip * 0.72, halfW * 0.36, s * 0.008, 0, 0, Math.PI * 2);
    ctx.fill();

    // Clean sleek Pixar smile line (warm chestnut-rose, tapered ends)
    ctx.beginPath();
    ctx.moveTo(-halfW, leftLift);
    ctx.quadraticCurveTo(0, curveDip, halfW, rightLift);
    ctx.strokeStyle = '#9C513D';
    ctx.lineWidth = s * 0.0095;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Soft corner dimples
    ctx.fillStyle = 'rgba(162, 86, 64, 0.32)';
    ctx.beginPath();
    ctx.arc(-halfW - s * 0.004, leftLift - s * 0.002, s * 0.008, 0, Math.PI * 2);
    ctx.arc(halfW + s * 0.004, rightLift - s * 0.002, s * 0.008, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // ── Open Talking Visemes: Smooth 1D Blend across Wide_E, Open_A, Round_O ──
    const norm = Math.max(0.001, wideE + openA + roundO);
    const wE = wideE / norm;
    const wA = openA / norm;
    const wO = roundO / norm;

    // Shape geometry blends organically across the 3 spoken vowel archetypes
    const halfW =
      s *
      (0.072 +
        0.044 * wE +
        0.018 * wA -
        0.026 * wO +
        0.012 * hypeBoost) *
      (0.78 + 0.22 * openAmt);

    const openH =
      s *
      (0.022 +
        (0.036 * wE + 0.076 * wA + 0.072 * wO) * Math.pow(openAmt, 0.85));

    const topSmileArc = -openH * (0.28 + 0.25 * wO) + s * 0.004 * wE;
    const botCurve = openH * (1.05 + 0.22 * wO);
    const cornerY = -openH * (0.14 - 0.16 * wO);

    const traceMouthOpening = () => {
      ctx.beginPath();
      ctx.moveTo(-halfW, cornerY);
      ctx.bezierCurveTo(-halfW * 0.45, topSmileArc, halfW * 0.45, topSmileArc, halfW, cornerY);
      ctx.bezierCurveTo(halfW * 0.72, botCurve, -halfW * 0.72, botCurve, -halfW, cornerY);
      ctx.closePath();
    };

    // Deep velvet oral cavity
    const cavGrad = ctx.createLinearGradient(0, -openH * 0.4, 0, botCurve);
    cavGrad.addColorStop(0, '#4A1816');
    cavGrad.addColorStop(0.65, '#6C2220');
    cavGrad.addColorStop(1, '#8C302B');

    traceMouthOpening();
    ctx.fillStyle = cavGrad;
    ctx.fill();

    ctx.save();
    traceMouthOpening();
    ctx.clip();

    // Soft upper teeth arch (brighter on Wide_E & Open_A, subtle on Round_O)
    const teethVis = Math.max(0.2, 1 - wO * 0.65);
    const teethH = Math.min(openH * 0.42, s * 0.026 * teethVis);
    if (teethH > s * 0.005) {
      const teethGrad = ctx.createLinearGradient(0, topSmileArc, 0, topSmileArc + teethH * 1.4);
      teethGrad.addColorStop(0, '#FFFFFF');
      teethGrad.addColorStop(1, '#EFE7DF');
      ctx.fillStyle = teethGrad;
      ctx.beginPath();
      ctx.moveTo(-halfW * 0.86, topSmileArc - s * 0.006);
      ctx.lineTo(halfW * 0.86, topSmileArc - s * 0.006);
      ctx.quadraticCurveTo(0, topSmileArc + teethH * 1.45, -halfW * 0.86, topSmileArc - s * 0.006);
      ctx.closePath();
      ctx.fill();
    }

    // Warm soft coral tongue pillow at bottom of open mouth
    if (openH > s * 0.03) {
      const tongueGrad = ctx.createRadialGradient(0, botCurve * 0.82, s * 0.004, 0, botCurve * 0.85, halfW * 0.78);
      tongueGrad.addColorStop(0, '#E8857A');
      tongueGrad.addColorStop(0.75, '#C45A52');
      tongueGrad.addColorStop(1, '#983A36');
      ctx.fillStyle = tongueGrad;
      ctx.beginPath();
      ctx.ellipse(0, botCurve * 0.92, halfW * 0.68, openH * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Warm sculpted lip rim contour
    traceMouthOpening();
    ctx.strokeStyle = '#AC5D48';
    ctx.lineWidth = s * 0.008;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Soft lower-lip pillow reflection beneath open mouth
    ctx.fillStyle = 'rgba(255, 236, 222, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, botCurve + s * 0.011, halfW * 0.45, s * 0.007, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawHairFront(ctx: CanvasRenderingContext2D, s: number, pose: SivamRigPose) {
  // Hair_Front sits forward of the face so it gets +1.35x 2.5D parallax + spring sway!
  const hx = pose.parallaxX * s * 0.034 + pose.hairSway * s * 0.018;
  const hy = pose.parallaxY * s * 0.018 - Math.abs(pose.breath) * s * 0.004;

  ctx.save();
  ctx.translate(hx, hy);

  const drawLock = (
    pathFn: () => void,
    gradStops: [number, number, number, number, string, string, string],
    strandHighlights?: Array<[number, number, number, number, number, number]>
  ) => {
    const [x0, y0, x1, y1, c0, c1, c2] = gradStops;
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, c0);
    g.addColorStop(0.52, c1);
    g.addColorStop(1, c2);
    pathFn();
    ctx.fillStyle = g;
    ctx.fill();

    // Subtle feathered depth outline
    ctx.strokeStyle = 'rgba(54, 28, 14, 0.28)';
    ctx.lineWidth = s * 0.0045;
    ctx.stroke();

    // Silky Pixar painted hair strand lines clipped inside lock
    if (strandHighlights && strandHighlights.length > 0) {
      ctx.save();
      pathFn();
      ctx.clip();
      for (const [sx, sy, cx1, cy1, ex, ey] of strandHighlights) {
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(cx1, cy1, ex, ey);
        ctx.strokeStyle = 'rgba(242, 198, 152, 0.32)';
        ctx.lineWidth = s * 0.006;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.restore();
    }
  };

  // 1. Right-side swept hair mass (viewer's right, parting naturally from upper-right crown)
  drawLock(
    () => {
      ctx.beginPath();
      ctx.moveTo(s * 0.075, -s * 0.28);
      ctx.bezierCurveTo(s * 0.19, -s * 0.43, s * 0.36, -s * 0.34, s * 0.375, -s * 0.14);
      ctx.bezierCurveTo(s * 0.365, -s * 0.1, s * 0.32, -s * 0.11, s * 0.275, -s * 0.14);
      ctx.bezierCurveTo(s * 0.22, -s * 0.21, s * 0.14, -s * 0.24, s * 0.075, -s * 0.28);
      ctx.closePath();
    },
    [s * 0.1, -s * 0.4, s * 0.34, -s * 0.14, '#A4714A', '#6D4226', '#462614'],
    [
      [s * 0.12, -s * 0.33, s * 0.26, -s * 0.33, s * 0.34, -s * 0.17],
      [s * 0.11, -s * 0.29, s * 0.24, -s * 0.27, s * 0.31, -s * 0.15],
    ]
  );

  // 2. Right outer accent flip lock
  drawLock(
    () => {
      ctx.beginPath();
      ctx.moveTo(s * 0.14, -s * 0.24);
      ctx.bezierCurveTo(s * 0.28, -s * 0.26, s * 0.38, -s * 0.17, s * 0.405, -s * 0.115);
      ctx.bezierCurveTo(s * 0.33, -s * 0.1, s * 0.24, -s * 0.14, s * 0.14, -s * 0.24);
      ctx.closePath();
    },
    [s * 0.16, -s * 0.24, s * 0.38, -s * 0.12, '#8F5D3A', '#633A21', '#3E2111'],
    [[s * 0.19, -s * 0.21, s * 0.29, -s * 0.19, s * 0.37, -s * 0.13]]
  );

  // 3. Upper-left crown crest wave (matches the signature lifted Pixar wave in image_626e58fd.png!)
  drawLock(
    () => {
      ctx.beginPath();
      ctx.moveTo(s * 0.11, -s * 0.29);
      ctx.bezierCurveTo(s * 0.14, -s * 0.45, -s * 0.05, -s * 0.5, -s * 0.21, -s * 0.43);
      ctx.bezierCurveTo(-s * 0.15, -s * 0.39, -s * 0.27, -s * 0.38, -s * 0.35, -s * 0.32);
      ctx.bezierCurveTo(-s * 0.2, -s * 0.29, -s * 0.02, -s * 0.32, s * 0.11, -s * 0.29);
      ctx.closePath();
    },
    [-s * 0.12, -s * 0.48, s * 0.06, -s * 0.28, '#C89467', '#8D5B39', '#56321C'],
    [
      [s * 0.06, -s * 0.38, -s * 0.06, -s * 0.44, -s * 0.22, -s * 0.39],
      [s * 0.03, -s * 0.34, -s * 0.12, -s * 0.38, -s * 0.28, -s * 0.33],
    ]
  );

  // 4. Main sweeping front fringe wave (sweeps left cleanly above brows — zero forehead clipping!)
  drawLock(
    () => {
      ctx.beginPath();
      ctx.moveTo(s * 0.09, -s * 0.285);
      ctx.bezierCurveTo(-s * 0.02, -s * 0.38, -s * 0.24, -s * 0.35, -s * 0.385, -s * 0.23);
      ctx.bezierCurveTo(-s * 0.31, -s * 0.2, -s * 0.21, -s * 0.21, -s * 0.11, -s * 0.23);
      ctx.bezierCurveTo(-s * 0.02, -s * 0.245, s * 0.05, -s * 0.255, s * 0.09, -s * 0.285);
      ctx.closePath();
    },
    [-s * 0.2, -s * 0.36, s * 0.05, -s * 0.22, '#BD875B', '#805031', '#4E2C18'],
    [
      [s * 0.04, -s * 0.29, -s * 0.12, -s * 0.33, -s * 0.31, -s * 0.25],
      [s * 0.02, -s * 0.265, -s * 0.13, -s * 0.28, -s * 0.29, -s * 0.225],
    ]
  );

  // 5. Lower-left feathered side lock framing left temple
  drawLock(
    () => {
      ctx.beginPath();
      ctx.moveTo(-s * 0.12, -s * 0.235);
      ctx.bezierCurveTo(-s * 0.24, -s * 0.235, -s * 0.35, -s * 0.2, -s * 0.4, -s * 0.14);
      ctx.bezierCurveTo(-s * 0.32, -s * 0.12, -s * 0.24, -s * 0.145, -s * 0.18, -s * 0.185);
      ctx.quadraticCurveTo(-s * 0.14, -s * 0.21, -s * 0.12, -s * 0.235);
      ctx.closePath();
    },
    [-s * 0.34, -s * 0.21, -s * 0.14, -s * 0.15, '#9F6D48', '#6B3F24', '#422312'],
    [[-s * 0.16, -s * 0.21, -s * 0.27, -s * 0.19, -s * 0.36, -s * 0.145]]
  );

  // 6. Soft center-left wispy forelock curling gently above the left brow
  drawLock(
    () => {
      ctx.beginPath();
      ctx.moveTo(s * 0.06, -s * 0.26);
      ctx.bezierCurveTo(-s * 0.03, -s * 0.26, -s * 0.14, -s * 0.22, -s * 0.22, -s * 0.16);
      ctx.bezierCurveTo(-s * 0.14, -s * 0.17, -s * 0.05, -s * 0.195, s * 0.04, -s * 0.225);
      ctx.closePath();
    },
    [-s * 0.12, -s * 0.25, s * 0.04, -s * 0.2, '#A7744D', '#704427', '#492816'],
    [[s * 0.02, -s * 0.24, -s * 0.08, -s * 0.225, -s * 0.18, -s * 0.175]]
  );

  // 7. Warm studio specular ribbon across top crown hair
  ctx.beginPath();
  ctx.moveTo(-s * 0.19, -s * 0.38);
  ctx.quadraticCurveTo(-s * 0.02, -s * 0.445, s * 0.14, -s * 0.34);
  ctx.strokeStyle = 'rgba(255, 232, 200, 0.36)';
  ctx.lineWidth = s * 0.015;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.restore();
}

function drawMicMutedHeadphones(ctx: CanvasRenderingContext2D, s: number, cover: number) {
  if (cover <= 0.03) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, cover * 1.1);
  const slide = (1 - cover) * s * 0.08;

  // Sleek headband over hair crest
  ctx.beginPath();
  ctx.moveTo(-s * 0.32 - slide, s * 0.02);
  ctx.bezierCurveTo(-s * 0.36, -s * 0.48, s * 0.36, -s * 0.48, s * 0.32 + slide, s * 0.02);
  ctx.strokeStyle = '#182D35';
  ctx.lineWidth = s * 0.032;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#C9826B';
  ctx.lineWidth = s * 0.01;
  ctx.stroke();

  for (const side of [-1, 1]) {
    const cx = side * (s * 0.325 + slide);
    const cy = s * 0.045;
    ctx.beginPath();
    ctx.roundRect(cx - s * 0.048, cy - s * 0.095, s * 0.096, s * 0.19, s * 0.042);
    ctx.fillStyle = '#1A2E36';
    ctx.fill();
    ctx.strokeStyle = '#C9826B';
    ctx.lineWidth = s * 0.01;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Render one crisp 60fps frame of SIVAM's layered 2.5D Pixar companion.
 */
export function renderPixarSivamFrame(
  ctx: CanvasRenderingContext2D,
  cssW: number,
  cssH: number,
  pose: SivamRigPose
): void {
  const s = Math.min(cssW, cssH);
  const cx = cssW * 0.5;
  const headCy = cssH * 0.465 - pose.shoulderFloat * s * 0.55;
  const torsoY = cssH * 0.725;

  ctx.clearRect(0, 0, cssW, cssH);

  // Layer 0: Coastal Calm studio backdrop & mood-reactive glow
  drawBackdropAura(ctx, cssW, cssH, pose);

  // Layer 1: Torso_Jacket + Lotus_Lapel_Pin
  drawTorsoJacketAndLotusPin(ctx, cx, torsoY, s, pose);

  // Layer 2: Neck with chin cast occlusion
  drawNeck(ctx, cx, headCy + s * 0.215, s, pose);

  // Layer 3..9: Articulated Head Group (tilts gently with gaze & mood)
  ctx.save();
  ctx.translate(cx + pose.parallaxX * s * 0.014, headCy + pose.parallaxY * s * 0.008);
  ctx.rotate(pose.headTiltRad);

  drawHairBack(ctx, s, pose);
  drawEars(ctx, s, pose);
  drawHeadBase(ctx, s, pose);
  drawPixarEyes(ctx, s, pose);
  drawPixarEyebrows(ctx, s, pose);
  drawPixarButtonNose(ctx, s, pose);
  drawPixarMouthGroup(ctx, s, pose);
  drawHairFront(ctx, s, pose);
  drawMicMutedHeadphones(ctx, s, pose.micMutedCover);

  ctx.restore();
}
