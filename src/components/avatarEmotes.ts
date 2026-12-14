import type { AvatarEmoteType } from '../types';

export const AVATAR_EMOTE_DURATIONS_MS: Record<AvatarEmoteType, number> = {
  thumbs_up: 3200,
  high_five: 3000,
  cheer: 3600,
  dance: 4500,
  flying_kiss: 3600,
  heart: 3500,
  thinking: 2200,
  laugh: 2800,
  camera: 2800,
  rps_countdown: 2100,
  rps_stone: 2600,
  rps_paper: 2600,
  rps_scissors: 2600,
};

export interface AvatarEmoteMotion {
  dx: number; // normalized units of avatar radius r
  dy: number;
  rotRad: number;
  scaleX: number;
  scaleY: number;
}

const VALID_EMOTES = new Set<AvatarEmoteType>([
  'thumbs_up',
  'high_five',
  'cheer',
  'dance',
  'flying_kiss',
  'heart',
  'thinking',
  'laugh',
  'camera',
  'rps_countdown',
  'rps_stone',
  'rps_paper',
  'rps_scissors',
]);

export function normalizeAvatarEmote(raw: unknown): AvatarEmoteType | null {
  if (typeof raw !== 'string') return null;
  const key = raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

  if (VALID_EMOTES.has(key as AvatarEmoteType)) {
    return key as AvatarEmoteType;
  }

  const aliases: Record<string, AvatarEmoteType> = {
    thumb_up: 'thumbs_up',
    thumbsup: 'thumbs_up',
    thumbup: 'thumbs_up',
    approve: 'thumbs_up',
    ok: 'thumbs_up',
    hi_fi: 'high_five',
    hifi: 'high_five',
    hi5: 'high_five',
    high5: 'high_five',
    highfive: 'high_five',
    clap: 'cheer',
    celebrate: 'cheer',
    celebration: 'cheer',
    hype: 'cheer',
    woohoo: 'cheer',
    party: 'dance',
    groove: 'dance',
    boogie: 'dance',
    vibe: 'dance',
    kiss: 'flying_kiss',
    blow_kiss: 'flying_kiss',
    flyingkiss: 'flying_kiss',
    mwah: 'flying_kiss',
    muah: 'flying_kiss',
    love: 'heart',
    hug: 'heart',
    hearts: 'heart',
    care: 'heart',
    think: 'thinking',
    ponder: 'thinking',
    hmm: 'thinking',
    giggle: 'laugh',
    haha: 'laugh',
    hehe: 'laugh',
    chuckle: 'laugh',
    photo: 'camera',
    snap: 'camera',
    selfie: 'camera',
    pic: 'camera',
    picture: 'camera',
    vision: 'camera',
    shutter: 'camera',
    rock: 'rps_stone',
    stone: 'rps_stone',
    paper: 'rps_paper',
    scissors: 'rps_scissors',
  };

  return aliases[key] ?? null;
}

const DISTRESS_GUARD_RE =
  /\b(heartbreak|heart\s*break|heart\s*attack|heart\s*pain|chest\s*pain|broken\s*heart|crying|depressed|hopeless|suicid|panic|anxious|stressed|hurt|doctor|hospital|bleed|sick)\b/i;

/**
 * Naturally infers an avatar emote from user or Anbu conversation text
 * across English, Tamil, and Tanglish — with safety guards so serious/sad
 * moments never accidentally fire celebratory or playful gestures.
 */
export function inferAvatarEmote(
  text: string,
  options?: { fromUser?: boolean }
): AvatarEmoteType | null {
  const raw = (text || '').trim();
  if (!raw) return null;
  if (DISTRESS_GUARD_RE.test(raw)) return null;

  const t = raw.toLowerCase();
  const fromUser = Boolean(options?.fromUser);

  // 1. Flying kiss
  if (
    /😘|💋/.test(raw) ||
    /\b(flying\s*kiss|blow\s*(me\s*)?a?\s*kiss|blowing\s*a?\s*kiss|muah|mwah|umma+|mutham|kiss\s*me|send\s*(me\s*)?(a\s*)?kiss)\b/i.test(
      t
    ) ||
    /முத்தம்/.test(raw)
  ) {
    return 'flying_kiss';
  }

  // 2. High-five / Hi-fi
  if (
    /🙌|🙏/.test(raw) && /\b(high|hi|five|yes|yay|did it|awesome|team|boom)\b/i.test(t) ||
    /\b(high\s*-?\s*five|hi\s*-?\s*fi|hifi|hi\s*5|high\s*5|give\s*me\s*(a\s*)?five|slap\s*it|up\s*top)\b/i.test(
      t
    )
  ) {
    return 'high_five';
  }

  // 3. Dance
  if (
    /💃|🕺/.test(raw) ||
    /\b(happy\s*dance|do\s*a\s*(little\s*)?dance|dance\s*(for\s*me|with\s*me|podu|pannu|time|party)?|boogie|groove|kuththu|kuthu|vibe\s*check|let'?s\s*dance|lets\s*dance|aadu)\b/i.test(
      t
    ) ||
    /டான்ஸ்|ஆடு/.test(raw)
  ) {
    return 'dance';
  }

  // 4. Heart / affection / hug
  if (
    /❤️|💖|💕|💗|🫶|♥️/.test(raw) ||
    /\b(love\s*(you|u|ya)|i\s*love\s*you|luv\s*u|send\s*(me\s*)?(a\s*)?heart|heart\s*for\s*you|big\s*hug|hug\s*me|virtual\s*hug|sending\s*(you\s*)?(love|hugs|a\s*heart)|miss\s*you|you'?re\s*the\s*best|best\s*friend\s*ever|katti\s*pudi|romba\s*pidikkum)\b/i.test(
      t
    ) ||
    /காதல்|அன்பு|கட்டிப்பிடி/.test(raw)
  ) {
    return 'heart';
  }

  // 5. Cheer / celebration
  if (
    /🎉|🥳|🎊|🔥/.test(raw) ||
    /\b(cheer\s*(me\s*)?(up|on)?|woohoo+|yay+!|let'?s\s*go+!|lets\s*go+!|we\s*did\s*it|i\s*did\s*it|nailed\s*it|crushed\s*it|hype\s*me\s*up|celebrate|victory|boom!|semma+|mass\s*da|kalakkal|verithanam)\b/i.test(
      t
    ) ||
    /செம்ம|கலக்கல்|சூப்பர்/.test(raw)
  ) {
    return 'cheer';
  }

  // 6. Thumbs up
  if (
    /👍|👌/.test(raw) ||
    /\b(thumbs?\s*up|good\s*job|well\s*done|great\s*job|nice\s*one|proud\s*of\s*you|you\s*got\s*this|nailed\s*that|superb|awesome\s*job|spot\s*on|solid\s*move)\b/i.test(
      t
    ) ||
    (fromUser && /\b(deal|done!|all\s*set|got\s*it!|roger\s*that|cool\s*thanks)\b/i.test(t))
  ) {
    return 'thumbs_up';
  }

  return null;
}

function easeOutBack(x: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const clamped = Math.max(0, Math.min(1, x));
  return 1 + c3 * Math.pow(clamped - 1, 3) + c1 * Math.pow(clamped - 1, 2);
}

function easeInOutQuad(x: number): number {
  const clamped = Math.max(0, Math.min(1, x));
  return clamped < 0.5 ? 2 * clamped * clamped : 1 - Math.pow(-2 * clamped + 2, 2) / 2;
}

function envelope(progress: number, fadeIn = 0.14, fadeOut = 0.2): number {
  if (progress <= 0 || progress >= 1) return 0;
  const inEnv = Math.min(1, progress / fadeIn);
  const outEnv = Math.min(1, (1 - progress) / fadeOut);
  return easeInOutQuad(Math.min(inEnv, outEnv));
}

/**
 * Computes full-body expressive transform offsets so Anbu actually dances,
 * bounces, nods, leans into a high-five, or pulses warmly during emotes.
 */
export function computeAvatarEmoteMotion(
  emote: AvatarEmoteType | null,
  progress: number,
  tSec: number,
  reducedMotion: boolean
): AvatarEmoteMotion {
  const neutral: AvatarEmoteMotion = { dx: 0, dy: 0, rotRad: 0, scaleX: 1, scaleY: 1 };
  if (!emote || progress <= 0 || progress >= 1 || reducedMotion) {
    return neutral;
  }

  const env = envelope(progress, 0.12, 0.22);

  switch (emote) {
    case 'dance': {
      const beat = tSec * 7.8;
      const sway = Math.sin(beat) * 0.085 * env;
      const bounce = -Math.abs(Math.sin(beat)) * 0.095 * env;
      const tilt = Math.sin(beat) * 0.115 * env;
      const squash = Math.sin(beat * 2) * 0.04 * env;
      return {
        dx: sway,
        dy: bounce,
        rotRad: tilt,
        scaleX: 1 - squash * 0.65,
        scaleY: 1 + squash,
      };
    }
    case 'cheer': {
      const hop = Math.abs(Math.sin(tSec * 9.5)) * env;
      const wiggle = Math.sin(tSec * 11) * 0.055 * env;
      return {
        dx: 0,
        dy: -hop * 0.11,
        rotRad: wiggle,
        scaleX: 1 - hop * 0.03,
        scaleY: 1 + hop * 0.055,
      };
    }
    case 'high_five': {
      // Quick lean in + slap recoil around progress 0.24
      const slapPeak = Math.exp(-Math.pow((progress - 0.24) / 0.085, 2));
      return {
        dx: 0.06 * slapPeak - 0.015 * env,
        dy: -0.065 * slapPeak - 0.02 * Math.sin(tSec * 5) * env,
        rotRad: -0.075 * slapPeak + 0.02 * env,
        scaleX: 1 + 0.045 * slapPeak,
        scaleY: 1 + 0.045 * slapPeak,
      };
    }
    case 'thumbs_up': {
      // Confident double-nod approval
      const nod = Math.sin(progress * Math.PI * 4) * env;
      return {
        dx: -0.02 * env,
        dy: -Math.max(0, nod) * 0.045,
        rotRad: -0.04 * env + nod * 0.025,
        scaleX: 1 + 0.02 * env,
        scaleY: 1 + 0.02 * env,
      };
    }
    case 'flying_kiss': {
      // Cute head tilt & gentle lean forward as kiss launches
      const launch = Math.exp(-Math.pow((progress - 0.28) / 0.16, 2));
      return {
        dx: 0.03 * launch,
        dy: -0.035 * launch - Math.sin(tSec * 3.5) * 0.015 * env,
        rotRad: 0.085 * env - 0.04 * launch,
        scaleX: 1 + 0.03 * launch,
        scaleY: 1 + 0.03 * launch,
      };
    }
    case 'heart': {
      // Warm rhythmic heartbeat double-pulse
      const cycle = (tSec * 2.1) % 1;
      const beat1 = Math.exp(-Math.pow((cycle - 0.18) / 0.07, 2));
      const beat2 = 0.65 * Math.exp(-Math.pow((cycle - 0.36) / 0.08, 2));
      const pulse = (beat1 + beat2) * 0.045 * env;
      return {
        dx: Math.sin(tSec * 2.2) * 0.02 * env,
        dy: -0.025 * env - pulse * 0.4,
        rotRad: Math.sin(tSec * 2.2) * 0.035 * env,
        scaleX: 1 + pulse,
        scaleY: 1 + pulse,
      };
    }
    case 'thinking': {
      // Curious side head-tilt & slow pondering bob
      const sway = Math.sin(tSec * 2.4) * 0.03 * env;
      return {
        dx: -0.025 * env + sway * 0.5,
        dy: -0.02 * env + Math.sin(tSec * 3.1) * 0.015 * env,
        rotRad: 0.115 * env + sway,
        scaleX: 1,
        scaleY: 1,
      };
    }
    case 'laugh': {
      // Playful chuckling shoulder-shakes and joyous tilt back
      const giggle = Math.sin(tSec * 15.5) * env;
      const bounce = -Math.abs(Math.sin(tSec * 12.5)) * 0.075 * env;
      return {
        dx: giggle * 0.028,
        dy: bounce - 0.02 * env,
        rotRad: -0.06 * env + giggle * 0.065,
        scaleX: 1 + Math.abs(giggle) * 0.03,
        scaleY: 1 - Math.abs(giggle) * 0.025,
      };
    }
    case 'camera': {
      // Playful lean-in to frame the shot + crisp shutter-click recoil at progress 0.34
      const click = Math.exp(-Math.pow((progress - 0.34) / 0.065, 2));
      return {
        dx: 0.03 * env - 0.025 * click,
        dy: -0.025 * env - 0.04 * click,
        rotRad: -0.055 * env + 0.07 * click,
        scaleX: 1 + 0.035 * click,
        scaleY: 1 - 0.025 * click,
      };
    }
    case 'rps_countdown': {
      // 3 crisp rhythmic fist-pump beats ("3... 2... 1...")
      const pump = Math.sin(progress * Math.PI * 6);
      const downBeat = Math.max(0, -pump);
      return {
        dx: 0.02 * downBeat * env,
        dy: -pump * 0.065 * env,
        rotRad: -0.055 * downBeat * env,
        scaleX: 1 + downBeat * 0.035 * env,
        scaleY: 1 - downBeat * 0.03 * env,
      };
    }
    case 'rps_stone':
    case 'rps_paper':
    case 'rps_scissors': {
      // Punchy forward reveal thrust right at progress ~ 0.16, then confident hold
      const thrust = Math.exp(-Math.pow((progress - 0.16) / 0.08, 2));
      return {
        dx: 0.075 * thrust + 0.015 * env,
        dy: -0.055 * thrust - Math.sin(tSec * 4.5) * 0.015 * env,
        rotRad: -0.07 * thrust,
        scaleX: 1 + 0.05 * thrust,
        scaleY: 1 + 0.05 * thrust,
      };
    }
    default:
      return neutral;
  }
}

// ── Vector Illustration Primitives (Matching Anbu's Warm Bold-Line Style) ──

const INK = '#1E1612';
const SKIN = '#F6CBA7';
const SKIN_SHADE = '#E59F77';
const CREAM = '#F8F4EC';
const GOLD = '#F2C96B';
const CORAL = '#EE6C73';
const CORAL_DEEP = '#D84E5A';
const MINT = '#8AD6CE';

function drawHeartShape(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  fill: string,
  stroke?: string,
  lineWidth = 2,
  gloss = true
) {
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.moveTo(0, size * 0.36);
  c.bezierCurveTo(-size * 0.05, size * 0.05, -size * 0.58, -size * 0.05, -size * 0.58, -size * 0.34);
  c.bezierCurveTo(-size * 0.58, -size * 0.66, -size * 0.14, -size * 0.72, 0, -size * 0.36);
  c.bezierCurveTo(size * 0.14, -size * 0.72, size * 0.58, -size * 0.66, size * 0.58, -size * 0.34);
  c.bezierCurveTo(size * 0.58, -size * 0.05, size * 0.05, size * 0.05, 0, size * 0.36);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lineWidth;
    c.lineJoin = 'round';
    c.stroke();
  }
  if (gloss) {
    c.beginPath();
    c.ellipse(-size * 0.24, -size * 0.35, size * 0.12, size * 0.065, -0.55, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255, 255, 255, 0.55)';
    c.fill();
  }
  c.restore();
}

function drawSparkleStar(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  fill: string,
  rotRad = 0
) {
  c.save();
  c.translate(x, y);
  c.rotate(rotRad);
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    const rr = i % 2 === 0 ? radius : radius * 0.32;
    const px = Math.cos(ang) * rr;
    const py = Math.sin(ang) * rr;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.restore();
}

function drawMusicNote(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  fill: string,
  beamed: boolean
) {
  c.save();
  c.translate(x, y);
  c.fillStyle = fill;
  c.strokeStyle = INK;
  c.lineWidth = Math.max(1.4, size * 0.12);
  c.lineCap = 'round';
  c.lineJoin = 'round';

  if (beamed) {
    // Double beamed eighth note
    c.beginPath();
    c.moveTo(-size * 0.26, size * 0.22);
    c.lineTo(-size * 0.26, -size * 0.42);
    c.lineTo(size * 0.42, -size * 0.54);
    c.lineTo(size * 0.42, size * 0.1);
    c.strokeStyle = fill;
    c.lineWidth = Math.max(2.2, size * 0.16);
    c.stroke();

    c.beginPath();
    c.ellipse(-size * 0.36, size * 0.25, size * 0.2, size * 0.14, -0.35, 0, Math.PI * 2);
    c.ellipse(size * 0.32, size * 0.13, size * 0.2, size * 0.14, -0.35, 0, Math.PI * 2);
    c.fill();
  } else {
    // Single eighth note
    c.beginPath();
    c.moveTo(0, size * 0.22);
    c.lineTo(0, -size * 0.46);
    c.quadraticCurveTo(size * 0.42, -size * 0.38, size * 0.36, -size * 0.04);
    c.strokeStyle = fill;
    c.lineWidth = Math.max(2.2, size * 0.17);
    c.stroke();

    c.beginPath();
    c.ellipse(-size * 0.12, size * 0.24, size * 0.22, size * 0.15, -0.35, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

/**
 * Illustrated bold-line Cartoon Thumbs-Up Hand
 */
function drawThumbsUpHand(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  rotRad: number,
  sw: number
) {
  c.save();
  c.translate(x, y);
  c.rotate(rotRad);
  c.scale(scale, scale);
  c.lineCap = 'round';
  c.lineJoin = 'round';

  // Soft warm terracotta cuff on left/wrist
  c.beginPath();
  c.roundRect(-34, -10, 16, 26, 6);
  c.fillStyle = '#B45A46';
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = sw;
  c.stroke();

  // Palm + upright thumb silhouette
  c.beginPath();
  c.moveTo(-20, -8);
  c.quadraticCurveTo(-16, -24, -7, -34);
  c.quadraticCurveTo(-2, -40, 4, -36);
  c.quadraticCurveTo(9, -31, 5, -16);
  c.lineTo(21, -16);
  c.quadraticCurveTo(28, -16, 28, -8);
  c.quadraticCurveTo(28, -2, 24, -1);
  c.quadraticCurveTo(27, 2, 26, 7);
  c.quadraticCurveTo(25, 12, 21, 13);
  c.quadraticCurveTo(23, 18, 18, 21);
  c.lineTo(-14, 21);
  c.quadraticCurveTo(-21, 21, -21, 13);
  c.closePath();
  c.fillStyle = SKIN;
  c.fill();

  // Subtle lower palm shade
  c.beginPath();
  c.moveTo(-18, 12);
  c.quadraticCurveTo(2, 18, 20, 14);
  c.lineTo(17, 20);
  c.lineTo(-15, 20);
  c.closePath();
  c.fillStyle = SKIN_SHADE;
  c.fill();

  // Crisp outline around palm + thumb
  c.beginPath();
  c.moveTo(-20, -8);
  c.quadraticCurveTo(-16, -24, -7, -34);
  c.quadraticCurveTo(-2, -40, 4, -36);
  c.quadraticCurveTo(9, -31, 5, -16);
  c.lineTo(21, -16);
  c.quadraticCurveTo(28, -16, 28, -8);
  c.quadraticCurveTo(28, -2, 24, -1);
  c.quadraticCurveTo(27, 2, 26, 7);
  c.quadraticCurveTo(25, 12, 21, 13);
  c.quadraticCurveTo(23, 18, 18, 21);
  c.lineTo(-14, 21);
  c.quadraticCurveTo(-21, 21, -21, 13);
  c.closePath();
  c.strokeStyle = INK;
  c.lineWidth = sw;
  c.stroke();

  // Curled finger crease lines
  c.beginPath();
  c.moveTo(9, -7);
  c.lineTo(24, -7);
  c.moveTo(9, 2);
  c.lineTo(23, 2);
  c.moveTo(8, 11);
  c.lineTo(20, 11);
  c.strokeStyle = INK;
  c.lineWidth = Math.max(1.5, sw * 0.72);
  c.stroke();

  c.restore();
}

/**
 * Illustrated bold-line Open High-Five Palm
 */
function drawOpenPalmHand(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  rotRad: number,
  sw: number,
  mirrorX = false
) {
  c.save();
  c.translate(x, y);
  c.rotate(rotRad);
  c.scale(mirrorX ? -scale : scale, scale);
  c.lineCap = 'round';
  c.lineJoin = 'round';

  // Five-finger open palm path
  c.beginPath();
  // Wrist left -> thumb
  c.moveTo(-12, 22);
  c.quadraticCurveTo(-22, 16, -27, 4);
  c.quadraticCurveTo(-31, -4, -24, -7);
  c.quadraticCurveTo(-18, -9, -14, 1);
  // Index finger
  c.lineTo(-15, -24);
  c.quadraticCurveTo(-15, -31, -9, -31);
  c.quadraticCurveTo(-4, -31, -4, -23);
  // Middle finger
  c.lineTo(-4, -29);
  c.quadraticCurveTo(-4, -36, 2, -36);
  c.quadraticCurveTo(7, -36, 7, -28);
  // Ring finger
  c.lineTo(7, -26);
  c.quadraticCurveTo(7, -32, 13, -32);
  c.quadraticCurveTo(18, -32, 18, -24);
  // Pinky
  c.lineTo(18, -16);
  c.quadraticCurveTo(18, -22, 24, -21);
  c.quadraticCurveTo(28, -20, 27, -12);
  // Outer palm down to wrist
  c.quadraticCurveTo(25, 10, 14, 22);
  c.closePath();

  c.fillStyle = SKIN;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = sw;
  c.stroke();

  // Warm palm crease smile
  c.beginPath();
  c.arc(2, 6, 10, 0.25, Math.PI - 0.35);
  c.strokeStyle = SKIN_SHADE;
  c.lineWidth = Math.max(1.6, sw * 0.75);
  c.stroke();

  c.restore();
}

/**
 * Illustrated Cheer Fist / Pumping Hand
 */
function drawCheerFist(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  rotRad: number,
  sw: number,
  mirrorX = false
) {
  c.save();
  c.translate(x, y);
  c.rotate(rotRad);
  c.scale(mirrorX ? -scale : scale, scale);
  c.lineCap = 'round';
  c.lineJoin = 'round';

  // Cuff
  c.beginPath();
  c.roundRect(-11, 12, 22, 14, 6);
  c.fillStyle = '#B45A46';
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = sw;
  c.stroke();

  // Fist body
  c.beginPath();
  c.roundRect(-19, -16, 38, 30, 12);
  c.fillStyle = SKIN;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = sw;
  c.stroke();

  // Knuckle dividers
  c.beginPath();
  c.moveTo(-7, -15);
  c.lineTo(-7, -2);
  c.moveTo(3, -15);
  c.lineTo(3, -2);
  c.moveTo(12, -14);
  c.lineTo(12, -3);
  c.strokeStyle = INK;
  c.lineWidth = Math.max(1.5, sw * 0.68);
  c.stroke();

  // Thumb tucked across front
  c.beginPath();
  c.roundRect(-17, -4, 24, 11, 5.5);
  c.fillStyle = SKIN;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = Math.max(1.6, sw * 0.85);
  c.stroke();

  c.restore();
}

/**
 * Illustrated bold-line Scissors (V-Sign) Hand with subtle snipping finger angle
 */
function drawScissorsHand(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  rotRad: number,
  sw: number,
  snipSpread = 0
) {
  c.save();
  c.translate(x, y);
  c.rotate(rotRad);
  c.scale(scale, scale);
  c.lineCap = 'round';
  c.lineJoin = 'round';

  // Cuff
  c.beginPath();
  c.roundRect(-12, 16, 24, 13, 6);
  c.fillStyle = '#B45A46';
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = sw;
  c.stroke();

  // Index finger (left blade of V)
  c.save();
  c.translate(-7, -2);
  c.rotate(-0.22 - snipSpread);
  c.beginPath();
  c.roundRect(-5.5, -34, 11, 36, 5.5);
  c.fillStyle = SKIN;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = sw;
  c.stroke();
  c.restore();

  // Middle finger (right blade of V)
  c.save();
  c.translate(4, -2);
  c.rotate(0.2 + snipSpread);
  c.beginPath();
  c.roundRect(-5.5, -36, 11, 38, 5.5);
  c.fillStyle = SKIN;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = sw;
  c.stroke();
  c.restore();

  // Palm base
  c.beginPath();
  c.roundRect(-18, -6, 36, 26, 11);
  c.fillStyle = SKIN;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = sw;
  c.stroke();

  // Curled ring & pinky knuckles on right
  c.beginPath();
  c.roundRect(4, -6, 14, 11, 5);
  c.fillStyle = SKIN_SHADE;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = Math.max(1.5, sw * 0.8);
  c.stroke();

  // Thumb tucked snugly across curled fingers
  c.beginPath();
  c.roundRect(-17, 1, 24, 10, 5);
  c.fillStyle = SKIN;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = Math.max(1.6, sw * 0.85);
  c.stroke();

  c.restore();
}

/**
 * Cozy illustrated thought bubble with animated "Mmm..." dots
 */
function drawThoughtCloud(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  tSec: number,
  reducedMotion: boolean
) {
  c.save();
  // Trailing mini bubbles leading from Anbu's head
  c.fillStyle = CREAM;
  c.strokeStyle = INK;
  c.lineWidth = 2;

  c.beginPath();
  c.arc(x - r * 0.25, y + r * 0.28, r * 0.055, 0, Math.PI * 2);
  c.fill();
  c.stroke();

  c.beginPath();
  c.arc(x - r * 0.14, y + r * 0.17, r * 0.085, 0, Math.PI * 2);
  c.fill();
  c.stroke();

  // Fluffy rounded cloud body
  c.beginPath();
  c.arc(x - r * 0.14, y, r * 0.17, Math.PI * 0.5, Math.PI * 1.5);
  c.arc(x + r * 0.02, y - r * 0.11, r * 0.18, Math.PI, Math.PI * 1.95);
  c.arc(x + r * 0.21, y - r * 0.02, r * 0.16, -Math.PI * 0.5, Math.PI * 0.5);
  c.lineTo(x - r * 0.14, y + r * 0.17);
  c.closePath();
  c.fillStyle = CREAM;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 2.2;
  c.stroke();

  // Animated 3 thinking dots ("Mmm...")
  for (let i = 0; i < 3; i++) {
    const phase = reducedMotion ? 0 : Math.sin(tSec * 6.5 - i * 1.1);
    const dy = Math.max(0, phase) * r * 0.055;
    c.beginPath();
    c.arc(x - r * 0.11 + i * r * 0.14, y + r * 0.01 - dy, r * 0.036, 0, Math.PI * 2);
    c.fillStyle = i === 1 ? '#D86A54' : '#264D59';
    c.fill();
  }
  c.restore();
}

/**
 * Renders expressive, hand-crafted 2D vector emote overlays cleanly on top of
 * any Anbu avatar style (SivamRiveAvatar 2D or HerbaAvatar2D).
 */
export function paintAvatarEmoteOverlay(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  emote: AvatarEmoteType | null,
  progress: number,
  tSec: number,
  reducedMotion: boolean
) {
  if (!emote || progress <= 0 || progress >= 1) return;

  const env = envelope(progress, 0.14, 0.22);
  if (env <= 0.005) return;

  const pop = reducedMotion ? env : easeOutBack(Math.min(1, progress / 0.22)) * Math.min(1, (1 - progress) / 0.2);
  const handScale = (r / 92) * Math.max(0.01, pop);
  const sw = 2.6;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, env));

  switch (emote) {
    case 'thumbs_up': {
      const bob = reducedMotion ? 0 : Math.sin(tSec * 7.2) * r * 0.04;
      const hx = cx + r * 0.76;
      const hy = cy + r * 0.26 + bob;
      const rot = reducedMotion ? -0.1 : -0.14 + Math.sin(tSec * 6.5) * 0.11;

      // Soft approval aura glow behind hand
      const glow = ctx.createRadialGradient(hx, hy, 2, hx, hy, r * 0.45);
      glow.addColorStop(0, 'rgba(242, 201, 107, 0.38)');
      glow.addColorStop(1, 'rgba(242, 201, 107, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(hx, hy, r * 0.45, 0, Math.PI * 2);
      ctx.fill();

      drawThumbsUpHand(ctx, hx, hy, handScale * 0.92, rot, sw);

      // Twinkling approval sparkles around the thumb
      const sp = reducedMotion ? 1 : 0.75 + 0.3 * Math.sin(tSec * 9);
      drawSparkleStar(ctx, hx + r * 0.12, hy - r * 0.44, r * 0.1 * sp, GOLD, tSec * 1.4);
      drawSparkleStar(ctx, hx - r * 0.24, hy - r * 0.34, r * 0.068 * sp, CREAM, -tSec * 1.8);
      drawSparkleStar(ctx, hx + r * 0.32, hy - r * 0.18, r * 0.06 * sp, MINT, tSec * 2.1);
      break;
    }

    case 'high_five': {
      // Snappy slap impact moment at progress ~ 0.24
      const slap = Math.exp(-Math.pow((progress - 0.24) / 0.09, 2));
      const hx = cx + r * 0.74;
      const hy = cy - r * 0.05 + (reducedMotion ? 0 : Math.sin(tSec * 6) * r * 0.03);
      const impactScale = handScale * (0.94 + (reducedMotion ? 0 : slap * 0.24));
      const rot = 0.16 - (reducedMotion ? 0 : slap * 0.22);

      // Expanding crisp slap shockwave ring
      if (!reducedMotion && progress > 0.16 && progress < 0.65) {
        const ringP = (progress - 0.16) / 0.49;
        ctx.save();
        ctx.globalAlpha = (1 - ringP) * 0.78;
        ctx.beginPath();
        ctx.arc(hx, hy - r * 0.05, r * (0.2 + ringP * 0.46), 0, Math.PI * 2);
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = Math.max(1.5, r * 0.032 * (1 - ringP));
        ctx.stroke();
        ctx.restore();
      }

      // Comic radial impact rays around palm
      const rayPulse = reducedMotion ? 0.6 : 0.5 + slap * 0.7;
      ctx.save();
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = Math.max(2, r * 0.028);
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const ang = -Math.PI * 0.85 + (i * Math.PI * 1.2) / 5;
        const r0 = r * 0.34;
        const r1 = r * (0.44 + 0.14 * rayPulse);
        ctx.beginPath();
        ctx.moveTo(hx + Math.cos(ang) * r0, hy - r * 0.04 + Math.sin(ang) * r0);
        ctx.lineTo(hx + Math.cos(ang) * r1, hy - r * 0.04 + Math.sin(ang) * r1);
        ctx.stroke();
      }
      ctx.restore();

      drawOpenPalmHand(ctx, hx, hy, impactScale, rot, sw, false);

      // Floating celebratory sparkles on opposite upper corner
      drawSparkleStar(ctx, cx - r * 0.78, cy - r * 0.45, r * 0.09, GOLD, tSec * 2.2);
      drawSparkleStar(ctx, cx + r * 0.35, cy - r * 0.74, r * 0.07, CREAM, -tSec * 1.7);
      break;
    }

    case 'cheer': {
      // Both fists pumping joyfully in the air
      const pumpL = reducedMotion ? 0 : Math.sin(tSec * 10.5) * r * 0.09;
      const pumpR = reducedMotion ? 0 : Math.sin(tSec * 10.5 + 0.7) * r * 0.09;

      drawCheerFist(ctx, cx - r * 0.82, cy - r * 0.18 + pumpL, handScale * 0.86, -0.22, sw, true);
      drawCheerFist(ctx, cx + r * 0.82, cy - r * 0.18 + pumpR, handScale * 0.86, 0.22, sw, false);

      // Festive Coastal Calm confetti burst ribbons & sparkles
      const colors = [GOLD, CORAL, MINT, CREAM];
      for (let i = 0; i < 12; i++) {
        const seed = i * 1.37;
        const angle = -Math.PI * 0.92 + (i / 11) * Math.PI * 0.84;
        const dist = reducedMotion
          ? r * (0.95 + (i % 3) * 0.12)
          : r * (0.55 + Math.min(1, progress * 1.35) * (0.55 + (i % 3) * 0.14));
        const gravity = reducedMotion ? 0 : progress * progress * r * 0.36;
        const px = cx + Math.cos(angle) * dist + Math.sin(tSec * 5 + seed) * r * 0.04;
        const py = cy - r * 0.25 + Math.sin(angle) * dist + gravity;
        const col = colors[i % colors.length];

        if (i % 3 === 0) {
          drawSparkleStar(ctx, px, py, r * 0.075, col, tSec * 3 + seed);
        } else {
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(tSec * 4.5 + seed * 2);
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.roundRect(-r * 0.055, -r * 0.024, r * 0.11, r * 0.048, 2);
          ctx.fill();
          ctx.restore();
        }
      }
      break;
    }

    case 'dance': {
      // Rhythmic alternating groove hands + floating music notes
      const beat = tSec * 7.8;
      const liftL = reducedMotion ? 0 : Math.sin(beat) * r * 0.14;
      const liftR = reducedMotion ? 0 : -Math.sin(beat) * r * 0.14;

      drawOpenPalmHand(
        ctx,
        cx - r * 0.84,
        cy + r * 0.06 + liftL,
        handScale * 0.8,
        -0.32 + Math.sin(beat) * 0.24,
        sw,
        true
      );
      drawOpenPalmHand(
        ctx,
        cx + r * 0.84,
        cy + r * 0.06 + liftR,
        handScale * 0.8,
        0.32 - Math.sin(beat) * 0.24,
        sw,
        false
      );

      // Rising rhythmic musical notes on both sides
      const notes = [
        { side: -1, phase: 0.0, col: GOLD, beamed: true, xOff: 0.92 },
        { side: 1, phase: 0.25, col: MINT, beamed: false, xOff: 0.94 },
        { side: -1, phase: 0.55, col: CREAM, beamed: false, xOff: 0.76 },
        { side: 1, phase: 0.78, col: CORAL, beamed: true, xOff: 0.78 },
      ];
      notes.forEach((n, idx) => {
        const cycle = reducedMotion ? 0.45 : (progress * 1.9 + n.phase) % 1;
        const noteAlpha = Math.sin(cycle * Math.PI) * env;
        const nx =
          cx +
          n.side * r * (n.xOff + cycle * 0.18) +
          Math.sin(tSec * 5 + idx * 2) * r * 0.05;
        const ny = cy - r * 0.15 - cycle * r * 0.75;
        ctx.save();
        ctx.globalAlpha = Math.max(0, noteAlpha);
        drawMusicNote(ctx, nx, ny, r * (0.2 + 0.04 * Math.sin(beat + idx)), n.col, n.beamed);
        ctx.restore();
      });

      drawSparkleStar(ctx, cx - r * 0.55, cy - r * 0.84, r * 0.075, GOLD, beat * 0.6);
      drawSparkleStar(ctx, cx + r * 0.58, cy - r * 0.8, r * 0.068, MINT, -beat * 0.7);
      break;
    }

    case 'flying_kiss': {
      // Hand starts near Anbu's cheek/mouth and sweeps playfully outward
      const sweep = reducedMotion ? 0.75 : easeInOutQuad(Math.min(1, progress / 0.36));
      const hx = cx + r * (0.26 + sweep * 0.44);
      const hy = cy + r * (0.24 - sweep * 0.14);
      const hRot = -0.35 + sweep * 0.55;
      drawOpenPalmHand(ctx, hx, hy, handScale * 0.78, hRot, sw, false);

      // Stream of 5 glowing hearts flying out from Anbu's kiss!
      const hearts = [
        { delay: 0.06, size: 0.34, arcX: 0.78, arcY: -0.68, col: CORAL },
        { delay: 0.16, size: 0.22, arcX: 0.98, arcY: -0.44, col: '#F59CA0' },
        { delay: 0.25, size: 0.18, arcX: 0.56, arcY: -0.84, col: CORAL_DEEP },
        { delay: 0.36, size: 0.24, arcX: 0.88, arcY: -0.78, col: CORAL },
        { delay: 0.48, size: 0.16, arcX: 1.06, arcY: -0.58, col: '#F8B4B8' },
      ];

      hearts.forEach((h, idx) => {
        const localP = reducedMotion
          ? 0.65
          : Math.max(0, Math.min(1, (progress - h.delay) / (0.85 - h.delay)));
        if (localP <= 0.01) return;
        const hAlpha = Math.sin(Math.min(1, localP / 0.18) * (Math.PI / 2)) * Math.min(1, (1 - localP) / 0.25) * env;
        const hScale = easeOutBack(Math.min(1, localP / 0.25));
        const fx =
          cx +
          r * (0.22 + localP * h.arcX) +
          Math.sin(localP * Math.PI * 2 + idx) * r * 0.05;
        const fy =
          cy +
          r * (0.14 + localP * h.arcY) -
          Math.sin(localP * Math.PI) * r * 0.12;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, hAlpha));
        drawHeartShape(
          ctx,
          fx,
          fy,
          r * h.size * hScale,
          h.col,
          idx === 0 ? INK : 'rgba(30,22,18,0.55)',
          idx === 0 ? 2.1 : 1.3,
          true
        );
        ctx.restore();
      });

      drawSparkleStar(ctx, cx + r * 0.48, cy - r * 0.48, r * 0.08, GOLD, tSec * 2.2);
      drawSparkleStar(ctx, cx + r * 0.92, cy - r * 0.34, r * 0.06, CREAM, -tSec * 2.6);
      break;
    }

    case 'heart': {
      // Warm glowing hero heart + gentle rising mini-hearts around Anbu
      const cycle = (tSec * 2.1) % 1;
      const lub = Math.exp(-Math.pow((cycle - 0.18) / 0.07, 2));
      const dub = 0.6 * Math.exp(-Math.pow((cycle - 0.36) / 0.08, 2));
      const beatScale = reducedMotion ? 1 : 1 + (lub + dub) * 0.14;

      const hx = cx + r * 0.72;
      const hy = cy - r * 0.26 + (reducedMotion ? 0 : Math.sin(tSec * 2.6) * r * 0.045);

      // Warm coral heart aura halo
      const glow = ctx.createRadialGradient(hx, hy, 2, hx, hy, r * 0.56);
      glow.addColorStop(0, 'rgba(238, 108, 115, 0.44)');
      glow.addColorStop(1, 'rgba(238, 108, 115, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(hx, hy, r * 0.56, 0, Math.PI * 2);
      ctx.fill();

      drawHeartShape(
        ctx,
        hx,
        hy,
        r * 0.44 * Math.max(0.01, pop) * beatScale,
        CORAL,
        INK,
        2.3,
        true
      );

      // 5 gentle rising mini hearts floating up on both sides
      const floaters = [
        { x: -0.78, y0: 0.15, size: 0.18, phase: 0.0, col: CORAL },
        { x: -0.58, y0: -0.18, size: 0.13, phase: 0.3, col: '#F59CA0' },
        { x: 0.88, y0: 0.1, size: 0.15, phase: 0.15, col: '#F59CA0' },
        { x: 0.44, y0: -0.52, size: 0.13, phase: 0.5, col: CORAL_DEEP },
        { x: -0.92, y0: -0.05, size: 0.12, phase: 0.7, col: '#F8B4B8' },
      ];
      floaters.forEach((f, idx) => {
        const cyc = reducedMotion ? 0.5 : (progress * 1.45 + f.phase) % 1;
        const a = Math.sin(cyc * Math.PI) * env;
        const fx = cx + r * f.x + Math.sin(tSec * 3 + idx * 1.7) * r * 0.04;
        const fy = cy + r * f.y0 - cyc * r * 0.52;
        ctx.save();
        ctx.globalAlpha = Math.max(0, a);
        drawHeartShape(ctx, fx, fy, r * f.size, f.col, undefined, 0, true);
        ctx.restore();
      });

      drawSparkleStar(ctx, hx + r * 0.24, hy - r * 0.32, r * 0.075, GOLD, tSec * 1.8);
      drawSparkleStar(ctx, cx - r * 0.74, cy - r * 0.56, r * 0.07, CREAM, -tSec * 1.5);
      break;
    }

    case 'thinking': {
      // Chin-rest pondering hand + floating animated thought cloud ("Mmm...")
      const bob = reducedMotion ? 0 : Math.sin(tSec * 3.2) * r * 0.025;
      drawCheerFist(
        ctx,
        cx + r * 0.44,
        cy + r * 0.44 + bob,
        handScale * 0.72,
        -0.42,
        sw,
        false
      );
      drawThoughtCloud(
        ctx,
        cx + r * 0.76,
        cy - r * 0.54 + bob * 1.2,
        r * 0.95,
        tSec,
        reducedMotion
      );
      drawSparkleStar(ctx, cx - r * 0.68, cy - r * 0.42, r * 0.06, GOLD, tSec * 1.2);
      break;
    }

    case 'laugh': {
      // Joyful laughing wiggle hand + comic laugh lines & bright golden sparks
      const shake = reducedMotion ? 0 : Math.sin(tSec * 15) * r * 0.045;
      const hx = cx + r * 0.72;
      const hy = cy + r * 0.14 + shake;

      // Joyful radial laugh arcs around Anbu's cheeks/head
      ctx.save();
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = Math.max(2.2, r * 0.03);
      ctx.lineCap = 'round';
      for (const side of [-1, 1]) {
        for (let i = 0; i < 2; i++) {
          const baseX = cx + side * r * (0.72 + i * 0.14);
          const baseY = cy - r * (0.34 - i * 0.12) + shake * side * 0.5;
          ctx.beginPath();
          ctx.arc(baseX, baseY, r * 0.11, side > 0 ? -0.7 : Math.PI - 0.7, side > 0 ? 0.7 : Math.PI + 0.7);
          ctx.stroke();
        }
      }
      ctx.restore();

      drawOpenPalmHand(ctx, hx, hy, handScale * 0.76, -0.25 + (reducedMotion ? 0 : Math.sin(tSec * 14) * 0.18), sw, false);

      // Floating playful "HA!" & "HE!" comic pops
      const pops = [
        { text: 'HA!', x: -0.76, y: -0.58, phase: 0, col: GOLD },
        { text: 'HE!', x: 0.74, y: -0.64, phase: 0.45, col: MINT },
      ];
      ctx.save();
      ctx.font = `800 ${Math.round(r * 0.22)}px "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      pops.forEach((p) => {
        const cyc = reducedMotion ? 0.5 : (progress * 1.8 + p.phase) % 1;
        const a = Math.sin(cyc * Math.PI) * env;
        const px = cx + r * p.x;
        const py = cy + r * p.y - cyc * r * 0.22;
        ctx.save();
        ctx.globalAlpha = Math.max(0, a);
        ctx.translate(px, py);
        ctx.rotate(p.x < 0 ? -0.16 : 0.16);
        ctx.lineWidth = 4;
        ctx.strokeStyle = INK;
        ctx.strokeText(p.text, 0, 0);
        ctx.fillStyle = p.col;
        ctx.fillText(p.text, 0, 0);
        ctx.restore();
      });
      ctx.restore();

      drawSparkleStar(ctx, cx - r * 0.56, cy - r * 0.82, r * 0.08, GOLD, tSec * 3.1);
      drawSparkleStar(ctx, cx + r * 0.56, cy - r * 0.8, r * 0.075, CORAL, -tSec * 2.8);
      break;
    }

    case 'camera': {
      // Illustrated cartoon camera held beside Anbu with bright golden shutter flash!
      const click = Math.exp(-Math.pow((progress - 0.34) / 0.07, 2));
      const camX = cx + r * 0.72;
      const camY = cy + r * 0.04 + (reducedMotion ? 0 : Math.sin(tSec * 4.5) * r * 0.025);
      const camW = r * 0.62;
      const camH = r * 0.44;
      const tilt = -0.14 + (reducedMotion ? 0 : click * 0.16);

      ctx.save();
      ctx.translate(camX, camY);
      ctx.rotate(tilt);

      // Viewfinder bump on top
      ctx.fillStyle = '#2B5662';
      ctx.strokeStyle = INK;
      ctx.lineWidth = sw;
      ctx.beginPath();
      ctx.roundRect(-camW * 0.24, -camH * 0.68, camW * 0.48, camH * 0.24, r * 0.05);
      ctx.fill();
      ctx.stroke();

      // Shutter button (depresses during click)
      const btnDrop = reducedMotion ? 0 : click * r * 0.03;
      ctx.fillStyle = CORAL;
      ctx.beginPath();
      ctx.roundRect(camW * 0.22, -camH * 0.6 + btnDrop, camW * 0.16, camH * 0.14, r * 0.03);
      ctx.fill();
      ctx.stroke();

      // Camera body
      ctx.fillStyle = '#1C3B47';
      ctx.beginPath();
      ctx.roundRect(-camW / 2, -camH / 2, camW, camH, r * 0.09);
      ctx.fill();
      ctx.stroke();

      // Cream accent stripe
      ctx.fillStyle = CREAM;
      ctx.fillRect(-camW * 0.48, -camH * 0.2, camW * 0.96, camH * 0.12);

      // Outer lens ring
      ctx.fillStyle = MINT;
      ctx.beginPath();
      ctx.arc(0, camH * 0.04, camH * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner dark glass lens
      ctx.fillStyle = '#0F232B';
      ctx.beginPath();
      ctx.arc(0, camH * 0.04, camH * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Lens specular highlight
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-camH * 0.07, -camH * 0.03, camH * 0.065, 0, Math.PI * 2);
      ctx.fill();

      // Flash lamp dot
      ctx.fillStyle = click > 0.25 ? '#FFFFFF' : GOLD;
      ctx.beginPath();
      ctx.arc(-camW * 0.32, -camH * 0.28, camH * 0.09, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Bright camera shutter flash starburst right at click moment!
      if (!reducedMotion && click > 0.08) {
        const flashR = r * (0.26 + click * 0.62);
        const flashGrad = ctx.createRadialGradient(-camW * 0.32, -camH * 0.28, 2, -camW * 0.32, -camH * 0.28, flashR);
        flashGrad.addColorStop(0, `rgba(255, 252, 232, ${Math.min(0.95, click * 1.1)})`);
        flashGrad.addColorStop(0.45, `rgba(242, 201, 107, ${Math.min(0.65, click * 0.75)})`);
        flashGrad.addColorStop(1, 'rgba(242, 201, 107, 0)');
        ctx.fillStyle = flashGrad;
        ctx.beginPath();
        ctx.arc(-camW * 0.32, -camH * 0.28, flashR, 0, Math.PI * 2);
        ctx.fill();

        drawSparkleStar(ctx, -camW * 0.32, -camH * 0.28, r * (0.12 + click * 0.16), '#FFFDF2', tSec * 4.5);
      }

      ctx.restore();

      // Floating sparkle near lens
      drawSparkleStar(ctx, camX + r * 0.36, camY - r * 0.34, r * 0.075, GOLD, tSec * 2.6);
      break;
    }

    case 'rps_countdown': {
      // Rhythmic 3-2-1 Stone-Paper-Scissors pumping fist right beside Anbu!
      const beat = reducedMotion ? 0 : Math.sin(progress * Math.PI * 6);
      const hx = cx + r * 0.78;
      const hy = cy + r * 0.14 - beat * r * 0.18;
      const rot = -0.15 - beat * 0.22;

      // Subtle motion lines on downward beat
      if (!reducedMotion && beat < -0.25) {
        ctx.save();
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = Math.max(2, r * 0.028);
        ctx.lineCap = 'round';
        ctx.globalAlpha = Math.min(0.85, -beat * env);
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(hx + i * r * 0.14, hy - r * 0.34);
          ctx.lineTo(hx + i * r * 0.14, hy - r * 0.48);
          ctx.stroke();
        }
        ctx.restore();
      }

      drawCheerFist(ctx, hx, hy, handScale * 1.02, rot, sw, false);
      break;
    }

    case 'rps_stone': {
      // Bold Stone / Rock Fist throw with golden impact shockwave!
      const slam = Math.exp(-Math.pow((progress - 0.16) / 0.09, 2));
      const hx = cx + r * 0.78;
      const hy = cy + r * 0.06 + (reducedMotion ? 0 : Math.sin(tSec * 5) * r * 0.025);
      const scale = handScale * (1.12 + (reducedMotion ? 0 : slam * 0.24));

      // Impact glow + expanding shockwave ring
      const glow = ctx.createRadialGradient(hx, hy, 2, hx, hy, r * 0.54);
      glow.addColorStop(0, 'rgba(242, 201, 107, 0.48)');
      glow.addColorStop(1, 'rgba(242, 201, 107, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(hx, hy, r * 0.54, 0, Math.PI * 2);
      ctx.fill();

      if (!reducedMotion && progress > 0.08 && progress < 0.58) {
        const ringP = (progress - 0.08) / 0.5;
        ctx.save();
        ctx.globalAlpha = (1 - ringP) * 0.85;
        ctx.beginPath();
        ctx.arc(hx, hy, r * (0.24 + ringP * 0.46), 0, Math.PI * 2);
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = Math.max(2, r * 0.036 * (1 - ringP));
        ctx.stroke();
        ctx.restore();
      }

      drawCheerFist(ctx, hx, hy, scale, -0.12 + (reducedMotion ? 0 : slam * 0.18), sw, false);
      drawSparkleStar(ctx, hx + r * 0.3, hy - r * 0.34, r * 0.095, GOLD, tSec * 2.4);
      drawSparkleStar(ctx, hx - r * 0.28, hy - r * 0.3, r * 0.068, CREAM, -tSec * 2);
      break;
    }

    case 'rps_paper': {
      // Bold Open Paper Palm throw with crisp mint wind-whoosh arcs!
      const slam = Math.exp(-Math.pow((progress - 0.16) / 0.09, 2));
      const hx = cx + r * 0.78;
      const hy = cy - r * 0.02 + (reducedMotion ? 0 : Math.sin(tSec * 5.2) * r * 0.028);
      const scale = handScale * (1.06 + (reducedMotion ? 0 : slam * 0.2));

      const glow = ctx.createRadialGradient(hx, hy, 2, hx, hy, r * 0.54);
      glow.addColorStop(0, 'rgba(138, 214, 206, 0.46)');
      glow.addColorStop(1, 'rgba(138, 214, 206, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(hx, hy, r * 0.54, 0, Math.PI * 2);
      ctx.fill();

      // Wind-whoosh speed arcs
      ctx.save();
      ctx.strokeStyle = MINT;
      ctx.lineWidth = Math.max(2, r * 0.028);
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(hx, hy, r * (0.4 + i * 0.09), -0.9 + i * 0.15, 0.35 - i * 0.1);
        ctx.stroke();
      }
      ctx.restore();

      drawOpenPalmHand(ctx, hx, hy, scale, 0.14 - (reducedMotion ? 0 : slam * 0.16), sw, false);
      drawSparkleStar(ctx, hx + r * 0.28, hy - r * 0.38, r * 0.09, MINT, tSec * 2.2);
      drawSparkleStar(ctx, hx - r * 0.26, hy - r * 0.32, r * 0.068, CREAM, -tSec * 1.9);
      break;
    }

    case 'rps_scissors': {
      // Bold Snipping V-Sign Scissors Hand with snappy coral/gold sparks!
      const slam = Math.exp(-Math.pow((progress - 0.16) / 0.09, 2));
      const hx = cx + r * 0.78;
      const hy = cy + r * 0.02 + (reducedMotion ? 0 : Math.sin(tSec * 5.5) * r * 0.025);
      const scale = handScale * (1.08 + (reducedMotion ? 0 : slam * 0.22));
      const snip = reducedMotion ? 0.04 : Math.abs(Math.sin(tSec * 11)) * 0.11;

      const glow = ctx.createRadialGradient(hx, hy, 2, hx, hy, r * 0.54);
      glow.addColorStop(0, 'rgba(238, 108, 115, 0.42)');
      glow.addColorStop(1, 'rgba(238, 108, 115, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(hx, hy, r * 0.54, 0, Math.PI * 2);
      ctx.fill();

      drawScissorsHand(ctx, hx, hy, scale, 0.12 - (reducedMotion ? 0 : slam * 0.18), sw, snip);
      drawSparkleStar(ctx, hx + r * 0.26, hy - r * 0.44, r * 0.095, CORAL, tSec * 2.8);
      drawSparkleStar(ctx, hx - r * 0.22, hy - r * 0.42, r * 0.072, GOLD, -tSec * 2.4);
      break;
    }
  }

  ctx.restore();
}
