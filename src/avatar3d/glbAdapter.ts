import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { AvatarAnimationState } from '../types';

export interface LoadedGlbAvatar {
  group: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  clipsByState: Partial<Record<AvatarAnimationState, THREE.AnimationAction>>;
  headBone: THREE.Object3D | null;
  neckBone: THREE.Object3D | null;
  morphMeshes: Array<{
    mesh: THREE.Mesh;
    jawOpenIdx?: number;
    smileLeftIdx?: number;
    smileRightIdx?: number;
    blinkLeftIdx?: number;
    blinkRightIdx?: number;
  }>;
  applyFrame: (params: {
    dt: number;
    state: AvatarAnimationState;
    mouthOpen: number;
    smile: number;
    blink: number;
    headPitch: number;
    headYaw: number;
    headRoll: number;
    breath: number;
    reducedMotion: boolean;
  }) => void;
  dispose: () => void;
}

const CLIP_PATTERNS: Array<[AvatarAnimationState, RegExp]> = [
  ['idle', /idle|breath|stand|rest/i],
  ['listening', /listen|attentive|nod/i],
  ['thinking', /think|ponder|reflect/i],
  ['speaking', /speak|talk|chat/i],
  ['guiding', /guide|meditat|calm|breath/i],
  ['completed', /complete|happy|cheer|nod/i],
  ['safety', /calm|idle|still/i],
];

function findMorphIndex(dict: Record<string, number>, patterns: RegExp[]): number | undefined {
  for (const key of Object.keys(dict)) {
    for (const re of patterns) {
      if (re.test(key)) return dict[key];
    }
  }
  return undefined;
}

function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        const std = m as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.normalMap?.dispose();
        std.roughnessMap?.dispose();
        std.metalnessMap?.dispose();
        std.aoMap?.dispose();
        std.emissiveMap?.dispose();
        m.dispose();
      });
    }
  });
}

/**
 * Loads an external rigged GLB avatar model, normalizes its framing to match SIVAM's
 * portrait stage, wires standard ARKit/ReadyPlayerMe morph targets & head/neck bones,
 * and allows seamless replacement of the built-in procedural character with zero UI changes.
 */
export async function loadReplaceableGlbAvatar(
  url: string,
  enableShadows: boolean
): Promise<LoadedGlbAvatar> {
  const loader = new GLTFLoader();

  const gltf = await new Promise<Awaited<ReturnType<GLTFLoader['loadAsync']>>>(
    (resolve, reject) => {
      loader.load(url, resolve, undefined, reject);
    }
  );

  const wrapper = new THREE.Group();
  const model = gltf.scene;

  let headBone: THREE.Object3D | null = null;
  let neckBone: THREE.Object3D | null = null;
  const morphMeshes: LoadedGlbAvatar['morphMeshes'] = [];

  model.traverse((child) => {
    if (!headBone && /head/i.test(child.name) && !/hair|band|phone/i.test(child.name)) {
      headBone = child;
    }
    if (!neckBone && /neck/i.test(child.name)) {
      neckBone = child;
    }

    const mesh = child as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = enableShadows;
      mesh.receiveShadow = enableShadows;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((mat) => {
        if ('envMapIntensity' in mat && typeof (mat as THREE.MeshStandardMaterial).envMapIntensity === 'number') {
          (mat as THREE.MeshStandardMaterial).envMapIntensity = 0.55;
        }
      });

      if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
        const dict = mesh.morphTargetDictionary;
        const entry = {
          mesh,
          jawOpenIdx: findMorphIndex(dict, [/jawopen/i, /mouthopen/i, /viseme_aa/i, /viseme_o/i]),
          smileLeftIdx: findMorphIndex(dict, [/mouthsmileleft/i, /mouthsmile_l/i, /smile/i]),
          smileRightIdx: findMorphIndex(dict, [/mouthsmileright/i, /mouthsmile_r/i]),
          blinkLeftIdx: findMorphIndex(dict, [/eyeblinkleft/i, /eyeblink_l/i, /blink/i]),
          blinkRightIdx: findMorphIndex(dict, [/eyeblinkright/i, /eyeblink_r/i]),
        };
        if (
          entry.jawOpenIdx !== undefined ||
          entry.smileLeftIdx !== undefined ||
          entry.blinkLeftIdx !== undefined
        ) {
          morphMeshes.push(entry);
        }
      }
    }
  });

  // Auto-normalize & frame portrait upper bust cleanly onto the SIVAM camera stage
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const height = Math.max(0.01, size.y);
  // If full-body model (tall aspect), frame head & upper torso; if bust, fit full height ~2.1 units
  const isFullBody = height > size.x * 1.9;
  const targetHeight = isFullBody ? 4.4 : 2.15;
  const scale = targetHeight / height;
  model.scale.setScalar(scale);

  // Recompute centered offset after scaling
  model.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(model);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);

  model.position.x -= scaledCenter.x;
  model.position.z -= scaledCenter.z;
  if (isFullBody) {
    // Align top of head cleanly around y = +0.92 for portrait framing
    model.position.y += 0.92 - scaledBox.max.y;
  } else {
    model.position.y -= scaledCenter.y - 0.04;
  }

  wrapper.add(model);

  // Wire embedded GLB animations if present
  let mixer: THREE.AnimationMixer | null = null;
  const clipsByState: Partial<Record<AvatarAnimationState, THREE.AnimationAction>> = {};
  let activeAction: THREE.AnimationAction | null = null;

  if (gltf.animations && gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(model);
    for (const [st, regex] of CLIP_PATTERNS) {
      const clip = gltf.animations.find((c) => regex.test(c.name));
      if (clip) {
        clipsByState[st] = mixer.clipAction(clip);
      }
    }
    if (!clipsByState.idle) {
      clipsByState.idle = mixer.clipAction(gltf.animations[0]);
    }
    if (clipsByState.idle) {
      activeAction = clipsByState.idle;
      activeAction.play();
    }
  }

  const baseHeadRot = headBone ? (headBone as THREE.Object3D).rotation.clone() : new THREE.Euler();

  const applyFrame: LoadedGlbAvatar['applyFrame'] = ({
    dt,
    state,
    mouthOpen,
    smile,
    blink,
    headPitch,
    headYaw,
    headRoll,
    breath,
    reducedMotion,
  }) => {
    const isPaused = state === 'paused';

    if (mixer) {
      const desired = clipsByState[state] || clipsByState.idle || null;
      if (desired && desired !== activeAction) {
        activeAction?.fadeOut(0.35);
        desired.reset().fadeIn(0.35).play();
        activeAction = desired;
      }
      if (!isPaused) {
        mixer.update(dt * (reducedMotion ? 0.35 : 1));
      }
    }

    const motionScale = isPaused ? 0 : reducedMotion ? 0.25 : 1;

    if (headBone) {
      headBone.rotation.set(
        baseHeadRot.x + headPitch * motionScale,
        baseHeadRot.y + headYaw * motionScale,
        baseHeadRot.z + headRoll * motionScale
      );
    }

    wrapper.position.y = breath * 0.015 * motionScale;

    for (const entry of morphMeshes) {
      const inf = entry.mesh.morphTargetInfluences;
      if (!inf) continue;
      if (entry.jawOpenIdx !== undefined) {
        inf[entry.jawOpenIdx] = isPaused ? 0 : THREE.MathUtils.clamp(mouthOpen, 0, 1);
      }
      const clampedSmile = THREE.MathUtils.clamp(smile * 0.55, 0, 0.72);
      if (entry.smileLeftIdx !== undefined) inf[entry.smileLeftIdx] = clampedSmile;
      if (entry.smileRightIdx !== undefined) inf[entry.smileRightIdx] = clampedSmile;
      const blinkVal = isPaused ? 0 : THREE.MathUtils.clamp(blink, 0, 1);
      if (entry.blinkLeftIdx !== undefined) inf[entry.blinkLeftIdx] = blinkVal;
      if (entry.blinkRightIdx !== undefined) inf[entry.blinkRightIdx] = blinkVal;
    }
  };

  return {
    group: wrapper,
    mixer,
    clipsByState,
    headBone,
    neckBone,
    morphMeshes,
    applyFrame,
    dispose: () => {
      mixer?.stopAllAction();
      disposeObjectTree(wrapper);
    },
  };
}
