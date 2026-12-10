import * as THREE from 'three';

export interface AvatarTextureSet {
  skinMap: THREE.CanvasTexture;
  irisMap: THREE.CanvasTexture;
  hairMap: THREE.CanvasTexture;
  hairBumpMap: THREE.CanvasTexture;
  hoodieMap: THREE.CanvasTexture;
  hoodieBumpMap: THREE.CanvasTexture;
  zipperMap: THREE.CanvasTexture;
  haloMap: THREE.CanvasTexture;
  dispose: () => void;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = maxAnisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Warm, soft Pixar-style painted face skin texture.
 * Deep enough not to wash out under ACES Filmic lighting, with rosy peachy cheeks,
 * subtle nose-bridge warmth, soft eye-socket depth, and clean warm forehead shading.
 */
function createSkinTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Rich warm peach skin gradient
  const baseGrad = ctx.createLinearGradient(0, 0, 0, 512);
  baseGrad.addColorStop(0, '#E9B190');
  baseGrad.addColorStop(0.32, '#EEBA9A');
  baseGrad.addColorStop(0.62, '#EAB190');
  baseGrad.addColorStop(0.85, '#DF9F7D');
  baseGrad.addColorStop(1, '#D38F6D');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 512);

  const paintGlow = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    r: number,
    g: number,
    b: number,
    a: number
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    grad.addColorStop(0, `rgba(${r},${g},${b},${a})`);
    grad.addColorStop(0.55, `rgba(${r},${g},${b},${(a * 0.4).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Front (+Z) maps to u = 0.50 (256), equator (y=0) maps to v = 0.50 (256)
  // Warm rosy Pixar cheek blush on both cheeks (matches reference portrait!)
  paintGlow(256 - 42, 256 + 34, 42, 30, 218, 102, 82, 0.52);
  paintGlow(256 + 42, 256 + 34, 42, 30, 218, 102, 82, 0.52);

  // Subtle soft rosy warmth across the nose tip area
  paintGlow(256, 256 + 24, 20, 16, 222, 112, 92, 0.32);

  // Soft warm forehead center sheen
  paintGlow(256, 256 - 68, 56, 30, 252, 216, 192, 0.34);

  // Soft chin highlight
  paintGlow(256, 256 + 114, 28, 20, 248, 208, 184, 0.22);

  // Gentle warm shadow right beneath lower lip
  paintGlow(256, 256 + 96, 22, 10, 178, 108, 84, 0.24);

  // Subtle soft ambient occlusion around eye sockets so eyes pop crisply
  paintGlow(256 - 30, 256 - 8, 24, 22, 188, 118, 92, 0.20);
  paintGlow(256 + 30, 256 - 8, 24, 22, 188, 118, 92, 0.20);

  return configureTexture(canvas, maxAnisotropy, true);
}

/**
 * Big crisp Pixar eyeball texture:
 * Clean bright off-white sclera + rich deep chocolate-chestnut iris (NOT orange!)
 * + crisp dark pupil + bright dual catchlight sparkles.
 */
function createIrisTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Clean bright warm-white sclera
  ctx.fillStyle = '#FAF8F5';
  ctx.fillRect(0, 0, 512, 512);

  // Soft top sclera eyelid ambient shadow
  const lidShadow = ctx.createLinearGradient(0, 110, 0, 220);
  lidShadow.addColorStop(0, 'rgba(130, 118, 114, 0.22)');
  lidShadow.addColorStop(1, 'rgba(250, 248, 245, 0)');
  ctx.fillStyle = lidShadow;
  ctx.fillRect(0, 110, 512, 110);

  const cx = 256;
  const cy = 256;
  // Equirectangular sphere front pole ratio (U is 2*PI, V is PI -> ry = 2 * rx)
  const irisRx = 42;
  const irisRy = 84;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, irisRy / irisRx);

  // Crisp deep espresso-chocolate outer limbal ring
  const irisGrad = ctx.createRadialGradient(0, 2, irisRx * 0.12, 0, 0, irisRx);
  irisGrad.addColorStop(0, '#1C0B05');
  irisGrad.addColorStop(0.42, '#4F220E');
  irisGrad.addColorStop(0.70, '#7B3A18');
  irisGrad.addColorStop(0.86, '#3D190A');
  irisGrad.addColorStop(0.95, '#200C05');
  irisGrad.addColorStop(1, '#190904');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(0, 0, irisRx, 0, Math.PI * 2);
  ctx.fill();

  // Subtle fine radial chestnut iris fibers
  for (let i = 0; i < 64; i++) {
    const ang = (i / 64) * Math.PI * 2;
    const len = irisRx * (0.64 + (i % 3) * 0.08);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(176, 98, 46, 0.34)' : 'rgba(32, 12, 4, 0.32)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * irisRx * 0.4, Math.sin(ang) * irisRx * 0.4);
    ctx.lineTo(Math.cos(ang) * len, Math.sin(ang) * len);
    ctx.stroke();
  }

  // Warm lower-crescent honey-brown Pixar subsurface bounce light
  const bounce = ctx.createRadialGradient(0, irisRx * 0.46, 1, 0, irisRx * 0.46, irisRx * 0.45);
  bounce.addColorStop(0, 'rgba(196, 114, 48, 0.65)');
  bounce.addColorStop(0.65, 'rgba(130, 62, 22, 0.20)');
  bounce.addColorStop(1, 'rgba(90, 40, 14, 0)');
  ctx.fillStyle = bounce;
  ctx.beginPath();
  ctx.arc(0, 0, irisRx * 0.88, 0, Math.PI * 2);
  ctx.fill();

  // Deep velvety black pupil
  ctx.fillStyle = '#0D0706';
  ctx.beginPath();
  ctx.arc(0, 0, irisRx * 0.56, 0, Math.PI * 2);
  ctx.fill();

  // Crisp signature Pixar primary catchlight (upper-left)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.98)';
  ctx.beginPath();
  ctx.ellipse(-irisRx * 0.27, -irisRx * 0.27, irisRx * 0.22, irisRx * 0.18, -0.35, 0, Math.PI * 2);
  ctx.fill();

  // Tiny secondary sparkle catchlight (lower-right)
  ctx.fillStyle = 'rgba(255, 250, 244, 0.78)';
  ctx.beginPath();
  ctx.arc(irisRx * 0.28, irisRx * 0.25, irisRx * 0.085, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  return configureTexture(canvas, maxAnisotropy, true);
}

/** Rich warm chestnut-brown Pixar hair strand texture + bump map */
function createHairTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 512;
  colorCanvas.height = 256;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;

  // Rich chestnut root -> warm brown mid -> sunlit golden-brown tip (matches reference hair!)
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, '#3D2212');
  grad.addColorStop(0.25, '#5E3820');
  grad.addColorStop(0.65, '#7E4F30');
  grad.addColorStop(1, '#986642');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 256);

  // Smooth fine silky strand lines running along U (root -> tip)
  for (let i = 0; i < 220; i++) {
    const y = (i / 220) * 256;
    const h = 1.0 + (i % 3) * 0.65;
    const mode = i % 4;
    ctx.fillStyle =
      mode === 0
        ? 'rgba(196, 146, 102, 0.26)'
        : mode === 1
        ? 'rgba(34, 16, 8, 0.30)'
        : mode === 2
        ? 'rgba(132, 82, 48, 0.20)'
        : 'rgba(54, 28, 14, 0.18)';
    ctx.fillRect(0, y, 512, h);

    bctx.fillStyle = mode === 0 ? 'rgba(235,235,235,0.52)' : 'rgba(28,28,28,0.48)';
    bctx.fillRect(0, y, 512, h);
  }

  return {
    map: configureTexture(colorCanvas, maxAnisotropy, true, 1, 2),
    bumpMap: configureTexture(bumpCanvas, maxAnisotropy, false, 1, 2),
  };
}

/** Rich Coastal Calm Ocean-Teal cotton-fleece hoodie texture + knit bump map */
function createHoodieTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 256;
  colorCanvas.height = 256;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;

  // Rich Ocean-Teal sage hoodie base (stays saturated & cozy under studio lighting!)
  ctx.fillStyle = '#3C767C';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 3) {
    for (let x = 0; x < 256; x += 3) {
      const n = ((x * 29 + y * 13) % 17) / 17;
      ctx.fillStyle =
        n > 0.65
          ? 'rgba(148, 194, 194, 0.14)'
          : n < 0.3
          ? 'rgba(24, 52, 60, 0.16)'
          : 'rgba(60, 118, 124, 0.04)';
      ctx.fillRect(x, y, 2, 2);

      const bv = Math.round(108 + n * 40);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, y, 2, 2);
    }
  }

  return {
    map: configureTexture(colorCanvas, maxAnisotropy, true, 4, 4),
    bumpMap: configureTexture(bumpCanvas, maxAnisotropy, false, 4, 4),
  };
}

/** Crisp brushed-silver zipper track teeth */
function createZipperTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2B565C';
  ctx.fillRect(0, 0, 64, 256);

  for (let y = 0; y < 256; y += 8) {
    ctx.fillStyle = '#E5ECEE';
    ctx.fillRect(14, y + 1, 36, 4);
    ctx.fillStyle = '#7E9096';
    ctx.fillRect(14, y + 5, 36, 1.5);
  }

  return configureTexture(canvas, maxAnisotropy, true, 1, 5);
}

/** Soft warm radial studio backdrop halo */
function createHaloTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createRadialGradient(128, 128, 16, 128, 128, 126);
  g.addColorStop(0, 'rgba(233, 220, 200, 0.36)');
  g.addColorStop(0.5, 'rgba(185, 208, 206, 0.16)');
  g.addColorStop(1, 'rgba(35, 70, 83, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  return configureTexture(canvas, maxAnisotropy, true);
}

export function createAvatarTextures(maxAnisotropy: number): AvatarTextureSet {
  const skinMap = createSkinTexture(maxAnisotropy);
  const irisMap = createIrisTexture(maxAnisotropy);
  const hair = createHairTextures(maxAnisotropy);
  const hoodie = createHoodieTextures(maxAnisotropy);
  const zipperMap = createZipperTexture(maxAnisotropy);
  const haloMap = createHaloTexture(maxAnisotropy);

  return {
    skinMap,
    irisMap,
    hairMap: hair.map,
    hairBumpMap: hair.bumpMap,
    hoodieMap: hoodie.map,
    hoodieBumpMap: hoodie.bumpMap,
    zipperMap,
    haloMap,
    dispose: () => {
      skinMap.dispose();
      irisMap.dispose();
      hair.map.dispose();
      hair.bumpMap.dispose();
      hoodie.map.dispose();
      hoodie.bumpMap.dispose();
      zipperMap.dispose();
      haloMap.dispose();
    },
  };
}
