import * as THREE from 'three';
import type { AvatarTextureSet } from './textures';

export interface CharacterRig {
  root: THREE.Group;
  torsoGroup: THREE.Group;
  neckGroup: THREE.Group;
  headGroup: THREE.Group;
  hairTopGroup: THREE.Group;
  leftEyePivot: THREE.Group;
  rightEyePivot: THREE.Group;
  leftUpperLid: THREE.Mesh;
  rightUpperLid: THREE.Mesh;
  leftLowerLid: THREE.Mesh;
  rightLowerLid: THREE.Mesh;
  leftBrowPivot: THREE.Group;
  rightBrowPivot: THREE.Group;
  mouthGroup: THREE.Group;
  headphonesGroup: THREE.Group;
  haloMesh: THREE.Mesh;
  haloRingMesh: THREE.Mesh;
  updateMouth: (
    openness: number,
    smile: number,
    widthFactor: number,
    pucker: number,
    asymmetry: number
  ) => void;
  dispose: () => void;
}

/**
 * Twist-free, closed-tip sculpted 3D hair lock / eyebrow generator.
 * Uses outward radial normal from the head center instead of Frenet frames so locks
 * NEVER pinch or twist, and smoothly closes both root & tip to zero radius (zero hollow holes!).
 */
function createSmoothTaperedStrandGeometry(
  points: THREE.Vector3[],
  widthRadius: number,
  thicknessRadius: number,
  tubularSegments = 22,
  radialSegments = 12,
  options?: { rootTaper?: number; tipTaper?: number; headCenterY?: number }
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5);
  const rootPow = options?.rootTaper ?? 0.45;
  const tipPow = options?.tipTaper ?? 0.68;
  const centerY = options?.headCenterY ?? 0.08;

  const vertCount = (tubularSegments + 1) * (radialSegments + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const radialOut = new THREE.Vector3();
  const sideVec = new THREE.Vector3();
  const normalVec = new THREE.Vector3();
  const centerRef = new THREE.Vector3(0, centerY, -0.02);

  let vIdx = 0;
  let uvIdx = 0;

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    curve.getPointAt(u, pt);
    curve.getTangentAt(u, tangent).normalize();

    // Anchor cross-section smoothly outward from head center (twist-free!)
    radialOut.subVectors(pt, centerRef);
    if (radialOut.lengthSq() < 1e-4) radialOut.set(0, 1, 0);
    radialOut.normalize();

    sideVec.crossVectors(tangent, radialOut);
    if (sideVec.lengthSq() < 1e-4) {
      sideVec.crossVectors(tangent, new THREE.Vector3(0, 0, 1));
    }
    sideVec.normalize();
    normalVec.crossVectors(sideVec, tangent).normalize();

    // Smooth closed silhouette: 0 at u=0, lush full body through mid, 0 at u=1 (feathery tip)
    let profile: number;
    if (i === 0 || i === tubularSegments) {
      profile = 0.002;
    } else {
      const rootFactor = Math.pow(Math.sin(Math.min(1, u * 2.6) * (Math.PI / 2)), rootPow);
      const tipFactor = Math.pow(Math.max(0.001, 1 - u), tipPow);
      profile = rootFactor * tipFactor * 1.32;
    }

    const rSide = widthRadius * profile;
    const rOut = thicknessRadius * profile;

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const cosV = Math.cos(v);
      const sinV = Math.sin(v);

      positions[vIdx++] = pt.x + sideVec.x * cosV * rSide + normalVec.x * sinV * rOut;
      positions[vIdx++] = pt.y + sideVec.y * cosV * rSide + normalVec.y * sinV * rOut;
      positions[vIdx++] = pt.z + sideVec.z * cosV * rSide + normalVec.z * sinV * rOut;

      uvs[uvIdx++] = u;
      uvs[uvIdx++] = j / radialSegments;
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Clean Pixar young-male head geometry:
 * Smooth rounded upper cranium, soft eye-socket recess, appealing rosy Pixar cheeks,
 * and a softly tapered friendly chin.
 */
function createSculptedHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.58, 56, 44);
  // Rotate so UV center u=0.5 faces directly +Z (aligns painted rosy cheeks & forehead!)
  geo.rotateY(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const nx = x / 0.58;
    const ny = y / 0.58;
    const nz = z / 0.58;

    // Gentle appealing vertical head elongation
    y *= 1.07;
    // Slight front-to-back refinement so cheeks & jaw feel crisp
    z *= 0.96;

    // Soft Pixar jawline taper toward cute rounded chin
    if (ny < 0) {
      const t = Math.min(1, -ny);
      const taper = 1 - 0.21 * Math.pow(t, 1.5);
      x *= taper;
      z *= 1 - 0.08 * Math.pow(t, 1.5);
    } else {
      x *= 1 + 0.03 * Math.sin(ny * Math.PI);
    }

    if (nz > 0.15) {
      // Soft rounded Pixar cheeks below outer eyes
      const cheekL = Math.hypot(nx + 0.45, ny + 0.22);
      const cheekR = Math.hypot(nx - 0.45, ny + 0.22);
      const cheekFull =
        Math.pow(Math.max(0, 1 - cheekL / 0.46), 1.8) * 0.044 +
        Math.pow(Math.max(0, 1 - cheekR / 0.46), 1.8) * 0.044;
      z += cheekFull * nz;
      x += Math.sign(x) * cheekFull * 0.35;

      // Gentle concave eye sockets so big glossy Pixar eyeballs nestle cleanly inside
      const eyeL = Math.hypot(nx + 0.35, ny - 0.07);
      const eyeR = Math.hypot(nx - 0.35, ny - 0.07);
      const socket =
        Math.pow(Math.max(0, 1 - eyeL / 0.31), 2) * 0.046 +
        Math.pow(Math.max(0, 1 - eyeR / 0.31), 2) * 0.046;
      z -= socket;

      // Cute gentle chin projection
      const chinD = Math.hypot(nx, ny + 0.86);
      z += Math.pow(Math.max(0, 1 - chinD / 0.40), 2) * 0.028;
    }

    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Clean cranial hair base that strictly stays BEHIND the forehead hairline
 * (mathematically guaranteed never to clip or z-fight over the forehead or eyebrows!).
 */
function createCleanHairShellGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.615, 40, 30);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const absX = Math.abs(x);

    // Define crisp natural hairline height: high on forehead center (y = 0.36), curving gently down at temples
    const hairlineY = 0.36 - Math.pow(Math.min(1, absX / 0.56), 1.8) * 0.26;

    // For vertices on the front hemisphere below the hairline, pull smoothly inside the head
    // so the front forehead & face remain 100% clean and unobstructed!
    if (z > 0.02 && y < hairlineY) {
      const below = Math.min(1, (hairlineY - y) / 0.14);
      const shrink = 1 - below * 0.28;
      x *= shrink;
      y = THREE.MathUtils.lerp(y, Math.max(y, 0.0), below * 0.2);
      z *= 1 - below * 0.48;
    } else if (z <= 0.02 && y < -0.34) {
      // Taper cleanly at nape of neck behind head
      const nape = Math.min(1, (-0.34 - y) / 0.24);
      const s = 1 - nape * 0.24;
      x *= s;
      z *= s;
    } else {
      // Gentle hair volume over crown & back
      y = y * 1.07 + 0.045;
      z = z * 0.99 - 0.03;
    }

    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Zero-GC dynamic curved 3D smile/lip line wrapped precisely to the curved front face.
 */
const LIP_SEGS = 22;
const LIP_RAD = 8;

function createDynamicFaceArcMesh(material: THREE.Material): {
  mesh: THREE.Mesh;
  updateArc: (
    yCenter: number,
    halfWidth: number,
    cornerLift: number,
    midBow: number,
    radiusCenter: number,
    radiusCorner: number,
    zOffset: number,
    asymmetry: number
  ) => void;
} {
  const vertCount = (LIP_SEGS + 1) * (LIP_RAD + 1);
  const positions = new Float32Array(vertCount * 3);
  const indices: number[] = [];

  const stride = LIP_RAD + 1;
  for (let i = 0; i < LIP_SEGS; i++) {
    for (let j = 0; j < LIP_RAD; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setIndex(indices);

  const mesh = new THREE.Mesh(geo, material);

  const updateArc = (
    yCenter: number,
    halfWidth: number,
    cornerLift: number,
    midBow: number,
    radiusCenter: number,
    radiusCorner: number,
    zOffset: number,
    asymmetry: number
  ) => {
    let idx = 0;
    for (let i = 0; i <= LIP_SEGS; i++) {
      const u = i / LIP_SEGS;
      const s = u * 2 - 1; // -1 .. +1
      const s2 = s * s;

      const cx = s * halfWidth;
      const cy = yCenter + cornerLift * s2 + midBow * (1 - s2) + asymmetry * s * 0.018;
      // Curve smoothly backward to hug the sculpted cheek/chin contour
      const cz = zOffset - cx * cx * 0.92;

      const r =
        i === 0 || i === LIP_SEGS
          ? 0.0005
          : THREE.MathUtils.lerp(radiusCorner, radiusCenter, Math.sqrt(Math.max(0, 1 - s2)));

      for (let j = 0; j <= LIP_RAD; j++) {
        const ang = (j / LIP_RAD) * Math.PI * 2;
        positions[idx++] = cx;
        positions[idx++] = cy + Math.sin(ang) * r;
        positions[idx++] = cz + Math.cos(ang) * r * 0.85;
      }
    }
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
  };

  return { mesh, updateArc };
}

/**
 * Dynamic curved 2D/3D dark oral mouth patch that hugs the exact face curvature
 * when speaking or smiling wide — zero z-fighting, crisp Pixar mouth opening!
 */
const CAVITY_COLS = 18;
const CAVITY_ROWS = 6;

function createDynamicMouthCavityMesh(material: THREE.Material): {
  mesh: THREE.Mesh;
  updateCavity: (
    upperY: number,
    lowerY: number,
    halfWidth: number,
    cornerLift: number,
    upperBow: number,
    lowerBow: number,
    zOffset: number,
    asymmetry: number
  ) => void;
} {
  const vertCount = (CAVITY_COLS + 1) * (CAVITY_ROWS + 1);
  const positions = new Float32Array(vertCount * 3);
  const indices: number[] = [];

  const stride = CAVITY_ROWS + 1;
  for (let i = 0; i < CAVITY_COLS; i++) {
    for (let j = 0; j < CAVITY_ROWS; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setIndex(indices);

  const mesh = new THREE.Mesh(geo, material);

  const updateCavity = (
    upperY: number,
    lowerY: number,
    halfWidth: number,
    cornerLift: number,
    upperBow: number,
    lowerBow: number,
    zOffset: number,
    asymmetry: number
  ) => {
    let idx = 0;
    for (let i = 0; i <= CAVITY_COLS; i++) {
      const u = i / CAVITY_COLS;
      const s = u * 2 - 1;
      const s2 = s * s;
      const pinch = Math.sqrt(Math.max(0, 1 - s2));
      const cx = s * halfWidth * 0.96;

      const cornerY = (upperY + lowerY) * 0.5 + cornerLift + asymmetry * s * 0.016;
      const topY = THREE.MathUtils.lerp(cornerY, upperY + upperBow, pinch);
      const botY = THREE.MathUtils.lerp(cornerY, lowerY + lowerBow, pinch);

      for (let j = 0; j <= CAVITY_ROWS; j++) {
        const v = j / CAVITY_ROWS; // 0 = bottom, 1 = top
        const py = THREE.MathUtils.lerp(botY, topY, v);
        // Slightly recessed right behind the lip rim
        const pz = zOffset - 0.004 - cx * cx * 0.92;
        positions[idx++] = cx;
        positions[idx++] = py;
        positions[idx++] = pz;
      }
    }
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
  };

  return { mesh, updateCavity };
}

export function buildCharacterRig(textures: AvatarTextureSet): CharacterRig {
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  // --- Warm Pixar Material Palette (Zero washout, crisp specular differentiation) ---
  const skinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.skinMap,
      color: 0xffffff,
      roughness: 0.62,
      metalness: 0.0,
      sheen: 0.35,
      sheenRoughness: 0.78,
      sheenColor: new THREE.Color('#FFBEA4'),
    })
  );

  const skinPlainMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xeab190,
      roughness: 0.64,
      metalness: 0.0,
      sheen: 0.32,
      sheenRoughness: 0.8,
      sheenColor: new THREE.Color('#FFBEA4'),
    })
  );

  const noseMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe6a382,
      roughness: 0.56,
      metalness: 0.0,
      sheen: 0.42,
      sheenRoughness: 0.74,
      sheenColor: new THREE.Color('#FFB199'),
    })
  );

  const earInnerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd0896b,
      roughness: 0.72,
      metalness: 0.0,
    })
  );

  const eyeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.irisMap,
      color: 0xffffff,
      roughness: 0.06,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.1,
    })
  );

  const lashMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2c160b,
      roughness: 0.55,
      metalness: 0.0,
    })
  );

  const browMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x422414,
      roughness: 0.64,
      metalness: 0.02,
    })
  );

  const hairMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.hairMap,
      bumpMap: textures.hairBumpMap,
      bumpScale: 0.014,
      color: 0xffffff,
      roughness: 0.46,
      metalness: 0.03,
      sheen: 0.52,
      sheenRoughness: 0.52,
      sheenColor: new THREE.Color('#C98D5E'),
    })
  );

  const hairDeepMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x452614,
      roughness: 0.62,
      metalness: 0.02,
    })
  );

  const smileLineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8f4638,
      roughness: 0.55,
      metalness: 0.0,
    })
  );

  const lipCushionMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xda8b74,
      roughness: 0.52,
      metalness: 0.0,
    })
  );

  const mouthCavityMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x45151a,
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
  );

  const teethMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xfdfbf8,
      roughness: 0.22,
      metalness: 0.0,
      clearcoat: 0.55,
      clearcoatRoughness: 0.16,
    })
  );

  const tongueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd96974,
      roughness: 0.55,
      metalness: 0.0,
    })
  );

  const hoodieMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.hoodieMap,
      bumpMap: textures.hoodieBumpMap,
      bumpScale: 0.015,
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.0,
      sheen: 0.35,
      sheenRoughness: 0.85,
      sheenColor: new THREE.Color('#9EC2C2'),
    })
  );

  const hoodieInnerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x265258,
      roughness: 0.92,
      metalness: 0.0,
    })
  );

  const teeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf5f2ec,
      roughness: 0.88,
      metalness: 0.0,
    })
  );

  const zipperMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.zipperMap,
      color: 0xffffff,
      roughness: 0.22,
      metalness: 0.85,
    })
  );

  const headphoneShellMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x234653,
      roughness: 0.28,
      metalness: 0.35,
      clearcoat: 0.65,
      clearcoatRoughness: 0.22,
    })
  );

  const headphoneAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc9826b,
      roughness: 0.32,
      metalness: 0.45,
    })
  );

  const headphoneCushionMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a3038,
      roughness: 0.82,
      metalness: 0.05,
    })
  );

  // --- Root Group ---
  const root = new THREE.Group();

  // Soft Coastal Calm ambient halo & audio ring well behind character
  const haloMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.haloMap,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    })
  );
  const haloMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.4, 3.4)), haloMat);
  haloMesh.position.set(0, 0.08, -1.25);
  root.add(haloMesh);

  const haloRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe9dcc8,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    })
  );
  const haloRingMesh = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(1.18, 1.21, 72)),
    haloRingMat
  );
  haloRingMesh.position.set(0, 0.08, -0.95);
  root.add(haloRingMesh);

  // =========================================================================
  // 1. TORSO: Cozy Ocean-Teal Zip-Up Hoodie + Crisp White Crewneck Tee
  // =========================================================================
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, -0.78, 0);
  root.add(torsoGroup);

  // White crewneck inner t-shirt
  const teeProfile = [
    new THREE.Vector2(0.0, -0.58),
    new THREE.Vector2(0.50, -0.58),
    new THREE.Vector2(0.52, -0.18),
    new THREE.Vector2(0.38, 0.14),
    new THREE.Vector2(0.22, 0.24),
    new THREE.Vector2(0.16, 0.24),
  ];
  const teeGeo = trackGeo(new THREE.LatheGeometry(teeProfile, 36));
  teeGeo.scale(1.04, 1.0, 0.66);
  const teeMesh = new THREE.Mesh(teeGeo, teeMat);
  teeMesh.receiveShadow = true;
  torsoGroup.add(teeMesh);

  // Crisp white crewneck collar trim
  const collarCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.20, 0.22, 0.02),
    new THREE.Vector3(-0.14, 0.15, 0.21),
    new THREE.Vector3(0.0, 0.12, 0.245),
    new THREE.Vector3(0.14, 0.15, 0.21),
    new THREE.Vector3(0.20, 0.22, 0.02),
  ]);
  const collarMesh = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(collarCurve, 24, 0.024, 10, false)),
    teeMat
  );
  torsoGroup.add(collarMesh);

  // Left & Right Ocean-Teal Hoodie Shoulders, Front Panels & Metallic Zipper Tracks
  for (const side of [-1, 1]) {
    const shoulderGeo = trackGeo(new THREE.SphereGeometry(0.43, 28, 22));
    shoulderGeo.scale(0.84, 1.18, 0.70);
    const shoulder = new THREE.Mesh(shoulderGeo, hoodieMat);
    shoulder.position.set(side * 0.45, -0.19, -0.02);
    shoulder.rotation.z = side * -0.19;
    shoulder.castShadow = true;
    shoulder.receiveShadow = true;
    torsoGroup.add(shoulder);

    const panelGeo = trackGeo(new THREE.SphereGeometry(0.41, 28, 22));
    panelGeo.scale(0.74, 1.24, 0.70);
    const panel = new THREE.Mesh(panelGeo, hoodieMat);
    panel.position.set(side * 0.32, -0.22, 0.08);
    panel.rotation.z = side * -0.09;
    panel.castShadow = true;
    panel.receiveShadow = true;
    torsoGroup.add(panel);

    const zipCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.215, 0.18, 0.22),
      new THREE.Vector3(side * 0.175, -0.04, 0.345),
      new THREE.Vector3(side * 0.145, -0.30, 0.37),
      new THREE.Vector3(side * 0.135, -0.56, 0.35),
    ]);
    const zipMesh = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(zipCurve, 22, 0.016, 8, false)),
      zipperMat
    );
    torsoGroup.add(zipMesh);
  }

  // Back hoodie body
  const backHoodieGeo = trackGeo(new THREE.SphereGeometry(0.58, 28, 22));
  backHoodieGeo.scale(1.08, 1.06, 0.56);
  const backHoodie = new THREE.Mesh(backHoodieGeo, hoodieMat);
  backHoodie.position.set(0, -0.22, -0.17);
  torsoGroup.add(backHoodie);

  // Soft folded 3D hood collar resting around back & sides of neck
  const hoodCollarCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.22, 0.18, 0.19),
    new THREE.Vector3(-0.34, 0.25, 0.03),
    new THREE.Vector3(-0.31, 0.28, -0.17),
    new THREE.Vector3(0.0, 0.27, -0.27),
    new THREE.Vector3(0.31, 0.28, -0.17),
    new THREE.Vector3(0.34, 0.25, 0.03),
    new THREE.Vector3(0.22, 0.18, 0.19),
  ]);
  const hoodCollarMesh = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(hoodCollarCurve, 36, 0.098, 14, false)),
    hoodieMat
  );
  hoodCollarMesh.castShadow = true;
  hoodCollarMesh.receiveShadow = true;
  torsoGroup.add(hoodCollarMesh);

  const hoodInnerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.20, 0.20, 0.13),
    new THREE.Vector3(-0.26, 0.24, -0.05),
    new THREE.Vector3(0.0, 0.25, -0.21),
    new THREE.Vector3(0.26, 0.24, -0.05),
    new THREE.Vector3(0.20, 0.20, 0.13),
  ]);
  const hoodInnerMesh = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(hoodInnerCurve, 26, 0.062, 10, false)),
    hoodieInnerMat
  );
  torsoGroup.add(hoodInnerMesh);

  // =========================================================================
  // 2. NECK & SCULPTED PIXAR HEAD
  // =========================================================================
  const neckGroup = new THREE.Group();
  neckGroup.position.set(0, -0.54, 0);
  root.add(neckGroup);

  const neckMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.145, 0.175, 0.42, 24)),
    skinPlainMat
  );
  neckMesh.position.set(0, 0.16, -0.02);
  neckMesh.castShadow = true;
  neckMesh.receiveShadow = true;
  neckGroup.add(neckMesh);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.72, 0.02);
  neckGroup.add(headGroup);

  const headMesh = new THREE.Mesh(trackGeo(createSculptedHeadGeometry()), skinMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  // Friendly Rounded Pixar Ears
  for (const side of [-1, 1]) {
    const earGroup = new THREE.Group();
    earGroup.position.set(side * 0.565, -0.05, -0.04);
    earGroup.rotation.z = side * -0.14;
    earGroup.rotation.y = side * -0.16;

    const outerEarGeo = trackGeo(new THREE.SphereGeometry(0.135, 22, 18));
    outerEarGeo.scale(0.84, 1.04, 0.52);
    const outerEar = new THREE.Mesh(outerEarGeo, skinPlainMat);
    outerEar.castShadow = true;
    earGroup.add(outerEar);

    const innerEarGeo = trackGeo(new THREE.SphereGeometry(0.082, 16, 12));
    innerEarGeo.scale(0.74, 0.94, 0.30);
    const innerEar = new THREE.Mesh(innerEarGeo, earInnerMat);
    innerEar.position.set(side * 0.012, -0.004, 0.044);
    earGroup.add(innerEar);

    headGroup.add(earGroup);
  }

  // Cute Soft Rounded Pixar Button Nose (blended smoothly into cheeks)
  const noseGroup = new THREE.Group();
  noseGroup.position.set(0, -0.095, 0.556);
  const noseTipGeo = trackGeo(new THREE.SphereGeometry(0.072, 24, 18));
  noseTipGeo.scale(1.16, 0.80, 0.88);
  const noseTip = new THREE.Mesh(noseTipGeo, noseMat);
  noseTip.castShadow = true;
  noseGroup.add(noseTip);

  // Soft side nostrils / nose wings for organic Pixar polish
  for (const side of [-1, 1]) {
    const wingGeo = trackGeo(new THREE.SphereGeometry(0.036, 14, 12));
    wingGeo.scale(1.1, 0.85, 0.8);
    const wing = new THREE.Mesh(wingGeo, noseMat);
    wing.position.set(side * 0.048, -0.012, -0.022);
    noseGroup.add(wing);
  }
  headGroup.add(noseGroup);

  // =========================================================================
  // 3. BIG EXPRESSIVE PIXAR EYES + SMOOTH CONCENTRIC EYELIDS
  // =========================================================================
  const buildEyeUnit = (side: -1 | 1) => {
    const socket = new THREE.Group();
    socket.position.set(side * 0.205, 0.045, 0.425);
    socket.rotation.y = side * 0.13;
    headGroup.add(socket);

    const eyePivot = new THREE.Group();
    socket.add(eyePivot);

    const eyeballGeo = trackGeo(new THREE.SphereGeometry(0.166, 36, 28));
    // Align UV center (0.5, 0.5) directly forward (+Z)
    eyeballGeo.rotateY(-Math.PI / 2);
    const eyeball = new THREE.Mesh(eyeballGeo, eyeMat);
    eyePivot.add(eyeball);

    // Upper Eyelid Shell (clean concentric wrap around eyeball, zero clipping!)
    const upperLidGeo = trackGeo(
      new THREE.SphereGeometry(0.175, 30, 16, 0, Math.PI * 2, 0, Math.PI * 0.52)
    );
    const upperLid = new THREE.Mesh(upperLidGeo, skinPlainMat);

    // Crisp dark-brown Pixar upper eyelash rim right along lid edge
    const lashCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.156, 0.002, 0.08),
      new THREE.Vector3(-0.08, 0.008, 0.158),
      new THREE.Vector3(0.0, 0.01, 0.176),
      new THREE.Vector3(0.08, 0.008, 0.158),
      new THREE.Vector3(0.156, 0.002, 0.08),
    ]);
    const lashRim = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(lashCurve, 20, 0.009, 8, false)),
      lashMat
    );
    upperLid.add(lashRim);

    // Open resting angle: cleanly exposes the big sparkling white sclera + brown iris!
    upperLid.rotation.x = -0.86;
    socket.add(upperLid);

    // Lower Eyelid Shell (rises smoothly during happy Duchenne smiles & blinking)
    const lowerLidGeo = trackGeo(
      new THREE.SphereGeometry(0.173, 28, 14, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5)
    );
    const lowerLid = new THREE.Mesh(lowerLidGeo, skinPlainMat);
    lowerLid.rotation.x = 0.84;
    socket.add(lowerLid);

    return { eyePivot, upperLid, lowerLid };
  };

  const leftEye = buildEyeUnit(-1);
  const rightEye = buildEyeUnit(1);

  // =========================================================================
  // 4. BOLD, THICK, CLEANLY SCULPTED 3D PIXAR EYEBROWS (ZERO FOREHEAD CLIP!)
  // =========================================================================
  const buildBrow = (side: -1 | 1) => {
    const browPivot = new THREE.Group();
    // Positioned cleanly IN FRONT of the smooth forehead curve
    browPivot.position.set(side * 0.205, 0.245, 0.505);
    headGroup.add(browPivot);

    // Curved plump brow hugging the forehead radius (outer edge curves gently back)
    const pts = [
      new THREE.Vector3(side * -0.115, -0.008, 0.028),
      new THREE.Vector3(side * -0.035, 0.022, 0.038),
      new THREE.Vector3(side * 0.055, 0.018, 0.012),
      new THREE.Vector3(side * 0.135, -0.022, -0.044),
    ];
    const browGeo = trackGeo(
      createSmoothTaperedStrandGeometry(pts, 0.028, 0.022, 16, 10, {
        rootTaper: 0.28,
        tipTaper: 0.34,
        headCenterY: 0,
      })
    );
    const browMesh = new THREE.Mesh(browGeo, browMat);
    browMesh.castShadow = true;
    browPivot.add(browMesh);

    return browPivot;
  };

  const leftBrowPivot = buildBrow(-1);
  const rightBrowPivot = buildBrow(1);

  // =========================================================================
  // 5. CLEAN PIXAR SMILE + EXPRESSIVE 3D TALKING MOUTH
  // =========================================================================
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -0.262, 0.498);
  headGroup.add(mouthGroup);

  const cavity = createDynamicMouthCavityMesh(mouthCavityMat);
  trackGeo(cavity.mesh.geometry);
  cavity.mesh.visible = false;
  mouthGroup.add(cavity.mesh);

  // Curved bright white upper teeth arch inside open mouth
  const teethCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.115, 0.006, -0.018),
    new THREE.Vector3(-0.06, 0.002, 0.001),
    new THREE.Vector3(0.0, 0.0, 0.006),
    new THREE.Vector3(0.06, 0.002, 0.001),
    new THREE.Vector3(0.115, 0.006, -0.018),
  ]);
  const upperTeethMesh = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(teethCurve, 18, 0.016, 8, false)),
    teethMat
  );
  upperTeethMesh.visible = false;
  mouthGroup.add(upperTeethMesh);

  // Cute soft pink tongue inside open vowels
  const tongueGeo = trackGeo(new THREE.SphereGeometry(0.056, 16, 12));
  tongueGeo.scale(1.18, 0.36, 0.45);
  const tongueMesh = new THREE.Mesh(tongueGeo, tongueMat);
  tongueMesh.visible = false;
  mouthGroup.add(tongueMesh);

  // Upper & lower sleek Pixar lip curves
  const upperLip = createDynamicFaceArcMesh(smileLineMat);
  const lowerLip = createDynamicFaceArcMesh(lipCushionMat);
  trackGeo(upperLip.mesh.geometry);
  trackGeo(lowerLip.mesh.geometry);
  mouthGroup.add(upperLip.mesh);
  mouthGroup.add(lowerLip.mesh);

  const updateMouth = (
    openness: number,
    smile: number,
    widthFactor: number,
    pucker: number,
    asymmetry: number
  ) => {
    const open = THREE.MathUtils.clamp(openness, 0, 1);
    const sm = THREE.MathUtils.clamp(smile, -0.4, 1.15);
    const puck = THREE.MathUtils.clamp(pucker, 0, 1);

    const halfW = THREE.MathUtils.clamp(
      (0.185 + sm * 0.048 + widthFactor * 0.028) * (1 - puck * 0.38),
      0.082,
      0.245
    );
    const cornerLift = 0.056 * sm - open * 0.014;

    if (open <= 0.035) {
      // Clean signature Pixar resting smile: sleek curved smile crease + subtle warm lower lip shadow
      cavity.mesh.visible = false;
      upperTeethMesh.visible = false;
      tongueMesh.visible = false;

      upperLip.updateArc(
        0.002,
        halfW,
        cornerLift,
        -0.008 * sm,
        0.0072,
        0.0022,
        0.014,
        asymmetry
      );
      lowerLip.updateArc(
        -0.011,
        halfW * 0.62,
        cornerLift * 0.45,
        -0.005,
        0.0065,
        0.0018,
        0.011,
        asymmetry * 0.5
      );
    } else {
      // Expressive 3D talking / open-smile mouth!
      const upperY = 0.008 + open * 0.018;
      const lowerY = -0.008 - open * 0.115;
      const upperBow = 0.01 + open * 0.012;
      const lowerBow = -0.01 - open * 0.022;

      upperLip.updateArc(
        upperY,
        halfW,
        cornerLift * 0.72,
        upperBow,
        0.0095 + open * 0.0025,
        0.0035,
        0.016 + puck * 0.012,
        asymmetry
      );
      lowerLip.updateArc(
        lowerY,
        halfW * 0.96,
        cornerLift * 0.72 + (upperY - lowerY) * 0.52,
        lowerBow,
        0.0105 + open * 0.003,
        0.0035,
        0.015 + puck * 0.012,
        asymmetry * 0.6
      );

      cavity.mesh.visible = true;
      cavity.updateCavity(
        upperY,
        lowerY,
        halfW,
        cornerLift * 0.72,
        upperBow,
        lowerBow,
        0.015 + puck * 0.012,
        asymmetry
      );

      const widthScale = THREE.MathUtils.clamp(halfW / 0.165, 0.52, 1.28);
      upperTeethMesh.visible = open > 0.11;
      if (upperTeethMesh.visible) {
        upperTeethMesh.position.set(0, upperY - 0.006, 0.006 + puck * 0.01);
        upperTeethMesh.scale.set(widthScale * 0.86, 1, 1);
      }

      tongueMesh.visible = open > 0.24;
      if (tongueMesh.visible) {
        tongueMesh.position.set(0, lowerY + 0.022, 0.005 + puck * 0.01);
        tongueMesh.scale.set(widthScale * 0.75, 0.75 + open * 0.3, 1);
      }
    }
  };

  // Start with the warm friendly Pixar smile from the reference image
  updateMouth(0, 0.78, 0, 0, 0);

  // =========================================================================
  // 6. SIGNATURE TOUSLED LAYERED WARM-BROWN PIXAR HAIR (ZERO FOREHEAD CLIP!)
  // =========================================================================
  const hairBaseGroup = new THREE.Group();
  headGroup.add(hairBaseGroup);

  // Clean hairline-masked inner hair dome (physically cannot clip forehead!)
  const hairShell = new THREE.Mesh(trackGeo(createCleanHairShellGeometry()), hairDeepMat);
  hairShell.castShadow = true;
  hairBaseGroup.add(hairShell);

  // Neat tapered dark-brown side hair / sideburns framing both ears cleanly
  for (const side of [-1, 1]) {
    const sideUpper = [
      new THREE.Vector3(side * 0.52, 0.40, 0.06),
      new THREE.Vector3(side * 0.58, 0.22, 0.11),
      new THREE.Vector3(side * 0.56, 0.06, 0.10),
    ];
    const sideLower = [
      new THREE.Vector3(side * 0.55, 0.24, 0.04),
      new THREE.Vector3(side * 0.57, 0.08, 0.06),
      new THREE.Vector3(side * 0.52, -0.06, 0.05),
    ];
    const m1 = new THREE.Mesh(
      trackGeo(createSmoothTaperedStrandGeometry(sideUpper, 0.085, 0.048, 14, 10)),
      hairDeepMat
    );
    const m2 = new THREE.Mesh(
      trackGeo(createSmoothTaperedStrandGeometry(sideLower, 0.068, 0.038, 12, 8)),
      hairDeepMat
    );
    hairBaseGroup.add(m1, m2);
  }

  // Lush Sculpted Flowing Pixar Hair Waves (all cleanly ABOVE hairline y >= 0.37 on front!)
  const hairTopGroup = new THREE.Group();
  headGroup.add(hairTopGroup);

  const lockSpecs: Array<{
    pts: Array<[number, number, number]>;
    w: number;
    t: number;
  }> = [
    // 1. Primary sweeping wave across front-top (parted right, swooping gracefully left!)
    {
      pts: [
        [0.24, 0.58, 0.28],
        [0.02, 0.66, 0.45],
        [-0.26, 0.64, 0.44],
        [-0.54, 0.52, 0.34],
        [-0.76, 0.46, 0.16],
      ],
      w: 0.155,
      t: 0.095,
    },
    // 2. Forehead lower soft framing swoop (stays cleanly above brows!)
    {
      pts: [
        [0.18, 0.50, 0.40],
        [-0.08, 0.52, 0.50],
        [-0.34, 0.47, 0.45],
        [-0.60, 0.39, 0.30],
        [-0.74, 0.36, 0.14],
      ],
      w: 0.125,
      t: 0.082,
    },
    // 3. Voluminous crown wave arcing upward & left (signature Pixar volume!)
    {
      pts: [
        [0.26, 0.66, 0.10],
        [0.04, 0.80, 0.24],
        [-0.24, 0.78, 0.24],
        [-0.52, 0.68, 0.16],
        [-0.72, 0.58, 0.04],
      ],
      w: 0.165,
      t: 0.105,
    },
    // 4. High playful top-center crest feather (matches top silhouette peak!)
    {
      pts: [
        [0.22, 0.70, 0.04],
        [0.02, 0.88, 0.14],
        [-0.22, 0.88, 0.12],
        [-0.44, 0.82, 0.06],
      ],
      w: 0.13,
      t: 0.088,
    },
    // 5. Soft high-left feathery flare tip
    {
      pts: [
        [-0.04, 0.74, 0.22],
        [-0.32, 0.72, 0.26],
        [-0.62, 0.64, 0.18],
        [-0.82, 0.62, 0.04],
      ],
      w: 0.115,
      t: 0.075,
    },
    // 6. Left mid-temple tousled curl
    {
      pts: [
        [-0.22, 0.54, 0.30],
        [-0.48, 0.46, 0.28],
        [-0.70, 0.38, 0.16],
        [-0.80, 0.34, 0.02],
      ],
      w: 0.115,
      t: 0.075,
    },
    // 7. Left lower wave tucking cleanly above left ear
    {
      pts: [
        [-0.34, 0.44, 0.20],
        [-0.54, 0.34, 0.18],
        [-0.68, 0.24, 0.08],
      ],
      w: 0.10,
      t: 0.068,
    },
    // 8. Right-side parted lush wave curving warmly down around right temple
    {
      pts: [
        [0.18, 0.64, 0.20],
        [0.42, 0.66, 0.28],
        [0.60, 0.52, 0.28],
        [0.70, 0.32, 0.18],
      ],
      w: 0.155,
      t: 0.098,
    },
    // 9. Right-front soft curved fringe lock over right temple
    {
      pts: [
        [0.20, 0.54, 0.36],
        [0.40, 0.50, 0.42],
        [0.54, 0.38, 0.36],
        [0.64, 0.26, 0.22],
      ],
      w: 0.115,
      t: 0.075,
    },
    // 10. Right upper-crown fluffy swell
    {
      pts: [
        [0.14, 0.72, 0.04],
        [0.42, 0.74, 0.08],
        [0.62, 0.56, 0.06],
        [0.72, 0.34, -0.02],
      ],
      w: 0.15,
      t: 0.095,
    },
    // 11. Right outer side wispy flick above ear
    {
      pts: [
        [0.40, 0.52, 0.14],
        [0.60, 0.42, 0.10],
        [0.74, 0.26, 0.02],
      ],
      w: 0.105,
      t: 0.07,
    },
    // 12. Center-top crown fill (gives cohesive seamless top silhouette!)
    {
      pts: [
        [0.32, 0.68, -0.08],
        [0.06, 0.84, -0.04],
        [-0.26, 0.78, -0.08],
        [-0.56, 0.58, -0.14],
      ],
      w: 0.18,
      t: 0.115,
    },
    // 13. Back-left lush crown volume
    {
      pts: [
        [0.04, 0.72, -0.22],
        [-0.28, 0.70, -0.24],
        [-0.54, 0.48, -0.26],
        [-0.60, 0.22, -0.24],
      ],
      w: 0.165,
      t: 0.105,
    },
    // 14. Back-right lush crown volume
    {
      pts: [
        [0.04, 0.72, -0.22],
        [0.34, 0.68, -0.22],
        [0.56, 0.46, -0.24],
        [0.60, 0.20, -0.22],
      ],
      w: 0.165,
      t: 0.105,
    },
  ];

  for (const spec of lockSpecs) {
    const vecs = spec.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const lockGeo = trackGeo(
      createSmoothTaperedStrandGeometry(vecs, spec.w, spec.t, 20, 12, {
        rootTaper: 0.42,
        tipTaper: 0.72,
      })
    );
    const lockMesh = new THREE.Mesh(lockGeo, hairMat);
    lockMesh.castShadow = true;
    lockMesh.receiveShadow = true;
    hairTopGroup.add(lockMesh);
  }

  // =========================================================================
  // 7. ARTICULATED 3D OVER-EAR HEADPHONES (Glides onto ears when Mic is Muted)
  // =========================================================================
  const headphonesGroup = new THREE.Group();
  headphonesGroup.visible = false;
  headGroup.add(headphonesGroup);

  const bandCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.70, -0.03, -0.04),
    new THREE.Vector3(-0.70, 0.56, -0.04),
    new THREE.Vector3(-0.40, 0.96, -0.04),
    new THREE.Vector3(0.0, 1.04, -0.04),
    new THREE.Vector3(0.40, 0.96, -0.04),
    new THREE.Vector3(0.70, 0.56, -0.04),
    new THREE.Vector3(0.70, -0.03, -0.04),
  ]);
  const bandMesh = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(bandCurve, 32, 0.044, 10, false)),
    headphoneShellMat
  );
  headphonesGroup.add(bandMesh);

  for (const side of [-1, 1]) {
    const cupGroup = new THREE.Group();
    cupGroup.position.set(side * 0.68, -0.05, -0.04);

    const cushionGeo = trackGeo(new THREE.TorusGeometry(0.155, 0.052, 12, 24));
    cushionGeo.rotateY(Math.PI / 2);
    const cushion = new THREE.Mesh(cushionGeo, headphoneCushionMat);
    cushion.position.x = side * -0.028;
    cupGroup.add(cushion);

    const shellGeo = trackGeo(new THREE.CylinderGeometry(0.168, 0.188, 0.105, 24));
    shellGeo.rotateZ(Math.PI / 2);
    const shell = new THREE.Mesh(shellGeo, headphoneShellMat);
    shell.position.x = side * 0.034;
    cupGroup.add(shell);

    const accentGeo = trackGeo(new THREE.TorusGeometry(0.128, 0.015, 10, 24));
    accentGeo.rotateY(Math.PI / 2);
    const accent = new THREE.Mesh(accentGeo, headphoneAccentMat);
    accent.position.x = side * 0.088;
    cupGroup.add(accent);

    headphonesGroup.add(cupGroup);
  }

  return {
    root,
    torsoGroup,
    neckGroup,
    headGroup,
    hairTopGroup,
    leftEyePivot: leftEye.eyePivot,
    rightEyePivot: rightEye.eyePivot,
    leftUpperLid: leftEye.upperLid,
    rightUpperLid: rightEye.upperLid,
    leftLowerLid: leftEye.lowerLid,
    rightLowerLid: rightEye.lowerLid,
    leftBrowPivot,
    rightBrowPivot,
    mouthGroup,
    headphonesGroup,
    haloMesh,
    haloRingMesh,
    updateMouth,
    dispose: () => {
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
    },
  };
}
