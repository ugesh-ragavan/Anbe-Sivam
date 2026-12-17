import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AvatarAnimationState, AvatarEmotion, HerbaState } from '../types';
import { createAvatarTextures } from '../avatar3d/textures';
import { buildCharacterRig } from '../avatar3d/characterRig';
import { loadReplaceableGlbAvatar, type LoadedGlbAvatar } from '../avatar3d/glbAdapter';

export interface SivamAvatar3DProps {
  /** Primary 10-state animation driver (overrides legacy `state` if supplied) */
  animationState?: AvatarAnimationState;
  /** Legacy assistant state kept for seamless compatibility */
  state?: HerbaState;
  statusDetail?: string;
  emotion?: AvatarEmotion;
  micMuted?: boolean;
  voiceMuted?: boolean;
  reducedMotion?: boolean;
  /** Optional external or local blob URL to a rigged .glb avatar model (gracefully falls back to built-in 3D rig) */
  glbUrl?: string;
  audioLevelRef?: React.MutableRefObject<number>;
  previewTalkNonce?: number;
  className?: string;
}

/** Maps SIVAM's assistant runtime state cleanly into one of the 10 canonical avatar animation states */
export function resolveAvatarAnimationState(params: {
  assistantState: HerbaState;
  paused?: boolean;
  isGuidingExercise?: boolean;
  isLoading?: boolean;
  overrideState?: AvatarAnimationState | null;
}): AvatarAnimationState {
  if (params.paused) return 'paused';
  if (params.overrideState) return params.overrideState;
  if (params.assistantState === 'crisis') return 'safety';
  if (params.isGuidingExercise) return 'guiding';
  if (params.isLoading || params.assistantState === 'working') return 'loading';
  if (params.assistantState === 'speaking') return 'speaking';
  if (params.assistantState === 'listening') return 'listening';
  if (params.assistantState === 'thinking') return 'thinking';
  if (params.assistantState === 'completed') return 'completed';
  if (params.assistantState === 'error') return 'error';
  return 'idle';
}

interface CalmPose {
  smile: number;
  browLeftY: number;
  browRightY: number;
  browLeftTilt: number;
  browRightTilt: number;
  upperLidRest: number;
  lowerLidLift: number;
  headTiltZ: number;
  headPitchX: number;
  headTurnY: number;
  gazeOffsetX: number;
  gazeOffsetY: number;
  mouthAsym: number;
  haloColor: number;
  haloBaseOpacity: number;
}

/**
 * Calm, emotionally steady pose presets for all 10 SIVAM avatar states.
 * Strictly restrained and supportive: never lonely, jealous, romantic, distressed, angry, or needy.
 */
const STATE_POSES: Record<AvatarAnimationState, CalmPose> = {
  idle: {
    smile: 0.72,
    browLeftY: 0.004,
    browRightY: 0.004,
    browLeftTilt: 0.04,
    browRightTilt: -0.04,
    upperLidRest: -0.85,
    lowerLidLift: 0.82,
    headTiltZ: 0.015,
    headPitchX: 0.01,
    headTurnY: 0,
    gazeOffsetX: 0,
    gazeOffsetY: 0,
    mouthAsym: 0,
    haloColor: 0xe9dcc8, // Warm Sand
    haloBaseOpacity: 0.16,
  },
  listening: {
    smile: 0.76,
    browLeftY: 0.016,
    browRightY: 0.016,
    browLeftTilt: 0.06,
    browRightTilt: -0.06,
    upperLidRest: -0.88,
    lowerLidLift: 0.76,
    headTiltZ: 0.045,
    headPitchX: 0.03, // Subtle attentive lean
    headTurnY: -0.02,
    gazeOffsetX: 0,
    gazeOffsetY: 0.01,
    mouthAsym: 0,
    haloColor: 0xb9d0ce, // Sea Mist
    haloBaseOpacity: 0.28,
  },
  thinking: {
    smile: 0.28,
    browLeftY: -0.006,
    browRightY: 0.036, // Gentle curious asymmetry
    browLeftTilt: -0.06,
    browRightTilt: -0.08,
    upperLidRest: -0.78,
    lowerLidLift: 0.80,
    headTiltZ: -0.06,
    headPitchX: -0.04,
    headTurnY: 0.08,
    gazeOffsetX: 0.19,
    gazeOffsetY: 0.12,
    mouthAsym: 0.22,
    haloColor: 0xb9d0ce,
    haloBaseOpacity: 0.22,
  },
  speaking: {
    smile: 0.68,
    browLeftY: 0.014,
    browRightY: 0.014,
    browLeftTilt: 0.06,
    browRightTilt: -0.06,
    upperLidRest: -0.86,
    lowerLidLift: 0.78,
    headTiltZ: 0.02,
    headPitchX: 0.0,
    headTurnY: 0,
    gazeOffsetX: 0,
    gazeOffsetY: 0.01,
    mouthAsym: 0,
    haloColor: 0xf8f4ec, // Soft Ivory
    haloBaseOpacity: 0.30,
  },
  guiding: {
    smile: 0.66,
    browLeftY: 0.008,
    browRightY: 0.008,
    browLeftTilt: 0.05,
    browRightTilt: -0.05,
    upperLidRest: -0.58, // Serene relaxed eyelids during breathing guidance
    lowerLidLift: 0.72,
    headTiltZ: 0.01,
    headPitchX: 0.015,
    headTurnY: 0,
    gazeOffsetX: 0,
    gazeOffsetY: -0.01,
    mouthAsym: 0,
    haloColor: 0xe9dcc8, // Soft expanding Warm Sand breathing halo
    haloBaseOpacity: 0.34,
  },
  completed: {
    smile: 0.96,
    browLeftY: 0.028,
    browRightY: 0.028,
    browLeftTilt: 0.10,
    browRightTilt: -0.10,
    upperLidRest: -0.84,
    lowerLidLift: 0.56, // Warm affirming smile crinkle
    headTiltZ: 0.035,
    headPitchX: -0.02,
    headTurnY: 0,
    gazeOffsetX: 0,
    gazeOffsetY: 0.01,
    mouthAsym: 0,
    haloColor: 0xe9dcc8,
    haloBaseOpacity: 0.32,
  },
  paused: {
    smile: 0.58,
    browLeftY: 0,
    browRightY: 0,
    browLeftTilt: 0.03,
    browRightTilt: -0.03,
    upperLidRest: -0.74,
    lowerLidLift: 0.80,
    headTiltZ: 0,
    headPitchX: 0.01,
    headTurnY: 0,
    gazeOffsetX: 0,
    gazeOffsetY: 0,
    mouthAsym: 0,
    haloColor: 0xb9d0ce,
    haloBaseOpacity: 0.12,
  },
  loading: {
    smile: 0.56,
    browLeftY: 0.005,
    browRightY: 0.005,
    browLeftTilt: 0.04,
    browRightTilt: -0.04,
    upperLidRest: -0.80,
    lowerLidLift: 0.82,
    headTiltZ: 0.01,
    headPitchX: 0,
    headTurnY: 0,
    gazeOffsetX: 0,
    gazeOffsetY: 0,
    mouthAsym: 0,
    haloColor: 0xb9d0ce,
    haloBaseOpacity: 0.24,
  },
  error: {
    // Calm, steady, never upset or distressed
    smile: 0.44,
    browLeftY: 0.012,
    browRightY: 0.012,
    browLeftTilt: 0.08,
    browRightTilt: -0.08,
    upperLidRest: -0.82,
    lowerLidLift: 0.82,
    headTiltZ: 0.03,
    headPitchX: 0.02,
    headTurnY: 0,
    gazeOffsetX: 0,
    gazeOffsetY: 0,
    mouthAsym: 0,
    haloColor: 0xc9826b, // Soft Terracotta notice
    haloBaseOpacity: 0.28,
  },
  safety: {
    // Grounded, extra-still, warm reassuring steady presence
    smile: 0.48,
    browLeftY: 0.012,
    browRightY: 0.012,
    browLeftTilt: 0.08,
    browRightTilt: -0.08,
    upperLidRest: -0.78,
    lowerLidLift: 0.78,
    headTiltZ: 0.03,
    headPitchX: 0.02,
    headTurnY: 0,
    gazeOffsetX: 0,
    gazeOffsetY: 0,
    mouthAsym: 0,
    haloColor: 0xe9dcc8,
    haloBaseOpacity: 0.22,
  },
};

const STATE_META: Record<AvatarAnimationState, { label: string; accent: string }> = {
  idle: { label: 'HERE WITH YOU', accent: '#B9D0CE' },
  listening: { label: 'LISTENING', accent: '#E9DCC8' },
  thinking: { label: 'REFLECTING', accent: '#B9D0CE' },
  speaking: { label: 'SPEAKING', accent: '#F8F4EC' },
  guiding: { label: 'GUIDED BREATHING', accent: '#E9DCC8' },
  completed: { label: 'STEP COMPLETED', accent: '#E9DCC8' },
  paused: { label: 'PAUSED', accent: '#B9D0CE' },
  loading: { label: 'PREPARING', accent: '#B9D0CE' },
  error: { label: 'RECONNECTING', accent: '#C9826B' },
  safety: { label: 'SUPPORT & SAFETY', accent: '#F2A399' },
};

const detectSoftwareWebGL = (): boolean => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
};

// Reusable color object outside animation loop (zero GC)
const _targetHaloColor = new THREE.Color();

export const SivamAvatar3D: React.FC<SivamAvatar3DProps> = ({
  animationState,
  state = 'idle',
  statusDetail = '',
  emotion = 'calm',
  micMuted = false,
  voiceMuted = false,
  reducedMotion = false,
  glbUrl = '',
  audioLevelRef,
  previewTalkNonce = 0,
  className = '',
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  const [glbStatus, setGlbStatus] = useState<'procedural' | 'loading' | 'loaded' | 'fallback'>(
    'procedural'
  );
  const [breathCue, setBreathCue] = useState<string>('');

  const resolvedState: AvatarAnimationState =
    glbStatus === 'loading'
      ? 'loading'
      : animationState || resolveAvatarAnimationState({ assistantState: state });

  const propsRef = useRef({
    resolvedState,
    emotion,
    micMuted,
    voiceMuted,
    reducedMotion,
    glbUrl,
  });
  propsRef.current = {
    resolvedState,
    emotion,
    micMuted,
    voiceMuted,
    reducedMotion,
    glbUrl,
  };

  const previewTalkUntilRef = useRef<number>(0);
  const tapNodUntilRef = useRef<number>(0);
  const loadedGlbRef = useRef<LoadedGlbAvatar | null>(null);
  const sceneGroupRef = useRef<THREE.Group | null>(null);
  const proceduralRootRef = useRef<THREE.Group | null>(null);
  const isSoftwareGlRef = useRef<boolean>(false);

  useEffect(() => {
    if (previewTalkNonce > 0) {
      previewTalkUntilRef.current = performance.now() + 2600;
    }
  }, [previewTalkNonce]);

  // Replaceable GLB model loader with automatic graceful fallback
  useEffect(() => {
    const cleanUrl = (glbUrl || '').trim();
    const container = sceneGroupRef.current;
    const proceduralRoot = proceduralRootRef.current;

    const clearPreviousGlb = () => {
      if (loadedGlbRef.current) {
        container?.remove(loadedGlbRef.current.group);
        loadedGlbRef.current.dispose();
        loadedGlbRef.current = null;
      }
    };

    if (!cleanUrl || !container) {
      clearPreviousGlb();
      if (proceduralRoot) proceduralRoot.visible = true;
      setGlbStatus('procedural');
      return;
    }

    let cancelled = false;
    setGlbStatus('loading');

    loadReplaceableGlbAvatar(cleanUrl, !isSoftwareGlRef.current)
      .then((loaded) => {
        if (cancelled) {
          loaded.dispose();
          return;
        }
        clearPreviousGlb();
        loadedGlbRef.current = loaded;
        container.add(loaded.group);
        if (proceduralRoot) proceduralRoot.visible = false;
        setGlbStatus('loaded');
      })
      .catch(() => {
        if (cancelled) return;
        clearPreviousGlb();
        if (proceduralRoot) proceduralRoot.visible = true;
        setGlbStatus('fallback');
      });

    return () => {
      cancelled = true;
    };
  }, [glbUrl]);

  // Subtle calm breath guidance cue when in `guiding` state
  useEffect(() => {
    if (resolvedState !== 'guiding') {
      setBreathCue('');
      return;
    }
    const started = performance.now();
    const updateCue = () => {
      const cycleSec = ((performance.now() - started) / 1000) % 12;
      if (cycleSec < 4) setBreathCue('Inhale gently · 4s');
      else if (cycleSec < 6) setBreathCue('Hold softly · 2s');
      else setBreathCue('Exhale slowly · 6s');
    };
    updateCue();
    const id = window.setInterval(updateCue, 350);
    return () => window.clearInterval(id);
  }, [resolvedState]);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    const stageEl = stageRef.current;
    if (!mountEl || !stageEl) return;

    const isSoftwareGl = detectSoftwareWebGL();
    isSoftwareGlRef.current = isSoftwareGl;

    const osPrefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // --- Renderer Setup (Studio PBR + Software-WebGL Guard) ---
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.style.touchAction = 'none';
    mountEl.innerHTML = '';
    mountEl.appendChild(renderer.domElement);

    // --- Scene & Cinematic Portrait Framing ---
    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 40);
    camera.position.set(0, 0.12, 4.95);
    camera.lookAt(0, 0.04, 0);

    // Procedural Studio Environment Reflection (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.42;
    pmremGenerator.dispose();

    // Soft Warm/Cool 3-Point Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xfff4e8, 0x2a515d, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff0dc, 1.42);
    keyLight.position.set(-2.3, 2.9, 3.6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 12;
      keyLight.shadow.camera.left = -2;
      keyLight.shadow.camera.right = 2;
      keyLight.shadow.camera.top = 2;
      keyLight.shadow.camera.bottom = -2;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xc2dcd9, 0.46);
    fillLight.position.set(2.9, 0.8, 2.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xf6dfbf, 0.88);
    rimLight.position.set(1.4, 2.6, -2.9);
    scene.add(rimLight);

    // Master stage container holding either the built-in procedural rig OR a loaded GLB model
    const stageGroup = new THREE.Group();
    scene.add(stageGroup);
    sceneGroupRef.current = stageGroup;

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const textures = createAvatarTextures(maxAniso);
    const rig = buildCharacterRig(textures);
    rig.root.position.set(0, -0.04, 0);
    stageGroup.add(rig.root);
    proceduralRootRef.current = rig.root;

    // If a custom GLB was already queued on mount, trigger reload cleanly
    if (propsRef.current.glbUrl?.trim()) {
      loadReplaceableGlbAvatar(propsRef.current.glbUrl.trim(), !isSoftwareGl)
        .then((loaded) => {
          if (disposed) {
            loaded.dispose();
            return;
          }
          loadedGlbRef.current = loaded;
          stageGroup.add(loaded.group);
          rig.root.visible = false;
          setGlbStatus('loaded');
        })
        .catch(() => {
          if (!disposed) setGlbStatus('fallback');
        });
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // --- Responsive Viewport Framing ---
    const syncSize = () => {
      const rect = mountEl.getBoundingClientRect();
      const w = Math.max(120, Math.floor(rect.width));
      const h = Math.max(120, Math.floor(rect.height));
      camera.aspect = w / h;
      camera.position.z = w / h > 1.65 ? 4.82 : 5.05;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(mountEl);

    // --- Gentle Pointer Focus + Restrained Drag-to-Turn Inspection ---
    const pointer = {
      hoverX: 0,
      hoverY: 0,
      hovering: false,
      dragging: false,
      dragStartX: 0,
      dragStartY: 0,
      dragStartRotY: 0,
      dragStartRotX: 0,
      targetDragRotY: 0,
      targetDragRotX: 0,
      dragMoved: false,
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = stageEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        pointer.hoverX = THREE.MathUtils.clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
        pointer.hoverY = THREE.MathUtils.clamp(-(((e.clientY - rect.top) / rect.height) * 2 - 1), -1, 1);
        pointer.hovering = true;
      }
      if (pointer.dragging) {
        const dx = e.clientX - pointer.dragStartX;
        const dy = e.clientY - pointer.dragStartY;
        if (Math.hypot(dx, dy) > 5) pointer.dragMoved = true;
        pointer.targetDragRotY = THREE.MathUtils.clamp(pointer.dragStartRotY + dx * 0.0075, -0.68, 0.68);
        pointer.targetDragRotX = THREE.MathUtils.clamp(pointer.dragStartRotX + dy * 0.0045, -0.26, 0.26);
      }
    };

    const onPointerLeave = () => {
      pointer.hovering = false;
      if (!pointer.dragging) {
        pointer.hoverX = 0;
        pointer.hoverY = 0;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      pointer.dragging = true;
      pointer.dragMoved = false;
      pointer.dragStartX = e.clientX;
      pointer.dragStartY = e.clientY;
      pointer.dragStartRotY = pointer.targetDragRotY;
      pointer.dragStartRotX = pointer.targetDragRotX;
      renderer.domElement.style.cursor = 'grabbing';
      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!pointer.dragging) return;
      pointer.dragging = false;
      renderer.domElement.style.cursor = 'grab';
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      if (!pointer.dragMoved && propsRef.current.resolvedState !== 'paused') {
        tapNodUntilRef.current = performance.now() + 850;
      }
      pointer.targetDragRotY = 0;
      pointer.targetDragRotX = 0;
    };

    stageEl.addEventListener('pointermove', onPointerMove);
    stageEl.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);

    // --- Zero-GC Calm Animation Simulation State ---
    const sim = {
      t: 0,
      guideT: 0,
      audioGlow: 0.08,
      mouthOpen: 0,
      mouthSmile: 0.72,
      mouthWidth: 0,
      mouthPucker: 0,
      mouthAsym: 0,
      browLY: 0,
      browRY: 0,
      browLTilt: 0.04,
      browRTilt: -0.04,
      upperLid: -0.85,
      lowerLid: 0.82,
      blink: 0,
      blinkCd: 2.8,
      gazeX: 0,
      gazeY: 0,
      headTiltZ: 0.015,
      headPitchX: 0.01,
      headTurnY: 0,
      dragRotY: 0,
      dragRotX: 0,
      earCover: 0,
      haloOpacity: 0.16,
      haloScale: 1.0,
    };

    let disposed = false;
    let frameId = 0;
    let lastTs = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const {
        resolvedState: animState,
        emotion: baseEmo,
        micMuted: isMicMuted,
        voiceMuted: isVoiceMuted,
        reducedMotion: userReduced,
      } = propsRef.current;

      const isPaused = animState === 'paused';
      const isReduced = osPrefersReduced || userReduced;
      const isSafety = animState === 'safety';
      const isGuiding = animState === 'guiding';
      const isLoading = animState === 'loading';

      const motionFactor = isPaused ? 0 : isReduced ? 0.22 : isSafety ? 0.35 : 1.0;

      if (!isPaused) {
        sim.t += dt;
        if (isGuiding) {
          sim.guideT = (sim.guideT + dt) % 12;
        } else {
          sim.guideT = 0;
        }
      }

      const previewTalking = !isPaused && now < previewTalkUntilRef.current;
      const speaking =
        !isPaused &&
        ((animState === 'speaking' && !isVoiceMuted) || previewTalking);

      const pose = STATE_POSES[animState] || STATE_POSES.idle;

      // Audio energy (real audio takes priority over preview demo)
      const liveSpeakingNow = !isPaused && animState === 'speaking' && !isVoiceMuted;
      let rawLevel = 0.06;
      if (liveSpeakingNow) {
        rawLevel = THREE.MathUtils.clamp(audioLevelRef?.current ?? 0, 0, 1.0);
      } else if (previewTalking) {
        const env =
          0.42 +
          0.30 * Math.sin(sim.t * 9.8) +
          0.22 * Math.sin(sim.t * 16.4 + 1.1) +
          0.10 * Math.cos(sim.t * 5.8);
        rawLevel = THREE.MathUtils.clamp(env, 0.08, 0.92);
      } else if (animState === 'listening' && !isMicMuted) {
        rawLevel = THREE.MathUtils.clamp(audioLevelRef?.current ?? 0.1, 0, 1.0);
      }
      sim.audioGlow = THREE.MathUtils.damp(sim.audioGlow, rawLevel, 8, dt);

      // Gentle breathing wave (synchronized 4-2-6 inhale/hold/exhale when guiding!)
      let breath = 0;
      let guideExhaleSoftness = 0;
      if (isGuiding) {
        const c = sim.guideT;
        if (c < 4) {
          // Smooth 4s inhale rise
          breath = THREE.MathUtils.smoothstep(c / 4, 0, 1) * 1.45 - 0.5;
        } else if (c < 6) {
          // Serene 2s gentle hold at top
          breath = 0.95;
        } else {
          // Slow 6s calming exhale release
          const exT = (c - 6) / 6;
          breath = (1 - THREE.MathUtils.smoothstep(exT, 0, 1)) * 1.45 - 0.5;
          guideExhaleSoftness = Math.sin(exT * Math.PI) * 0.28;
        }
      } else {
        breath = Math.sin(sim.t * 1.45);
      }

      // 1. Talking Lip-Sync & Restrained Reassuring Smile
      let targetOpen = 0;
      let targetWidth = 0;
      let targetPucker = 0;
      // Add only warm, calm positive warmth from `happy` emotion — never agitated/extreme
      const emotionSmileBoost =
        animState === 'idle' && baseEmo === 'happy' ? 0.16 : 0;
      let targetSmile = THREE.MathUtils.clamp(pose.smile + emotionSmileBoost, 0.24, 1.0);

      if (speaking) {
        targetOpen =
          rawLevel > 0.015
            ? THREE.MathUtils.clamp(Math.pow(rawLevel, 0.84) * 0.92, 0, 0.86)
            : 0;
        const vowelWave = Math.sin(sim.t * 8.6);
        targetWidth = vowelWave * 0.36 * targetOpen;
        targetPucker = Math.max(0, -vowelWave) * 0.42 * targetOpen;
        targetSmile = THREE.MathUtils.lerp(targetSmile, 0.52, 0.35);
      } else if (isPaused) {
        targetOpen = 0;
      }

      sim.mouthOpen = THREE.MathUtils.damp(sim.mouthOpen, targetOpen, speaking ? 36 : 18, dt);
      sim.mouthSmile = THREE.MathUtils.damp(sim.mouthSmile, targetSmile, 6, dt);
      sim.mouthWidth = THREE.MathUtils.damp(sim.mouthWidth, targetWidth, 20, dt);
      sim.mouthPucker = THREE.MathUtils.damp(sim.mouthPucker, targetPucker, 20, dt);
      sim.mouthAsym = THREE.MathUtils.damp(sim.mouthAsym, pose.mouthAsym, 6, dt);

      // 2. Calm Spontaneous Blinking & Soft Eyelids
      if (!isPaused) {
        sim.blinkCd -= dt;
        if (sim.blinkCd <= 0) {
          sim.blink = 1.0;
          sim.blinkCd = isSafety || isGuiding ? 3.8 + Math.random() * 2.4 : 2.9 + Math.random() * 2.8;
        }
      }
      sim.blink = THREE.MathUtils.damp(sim.blink, 0, 16, dt);

      const upperRest = pose.upperLidRest + guideExhaleSoftness * motionFactor;
      const upperTarget = THREE.MathUtils.lerp(upperRest, 0.44, isPaused ? 0 : sim.blink);
      const lowerTarget = THREE.MathUtils.lerp(pose.lowerLidLift, 0.16, (isPaused ? 0 : sim.blink) * 0.55);
      sim.upperLid = THREE.MathUtils.damp(sim.upperLid, upperTarget, 20, dt);
      sim.lowerLid = THREE.MathUtils.damp(sim.lowerLid, lowerTarget, 12, dt);

      // 3. Calm Expressive Eyebrows
      const speakBrowLift = speaking ? sim.audioGlow * 0.022 * motionFactor : 0;
      sim.browLY = THREE.MathUtils.damp(sim.browLY, pose.browLeftY + speakBrowLift, 8, dt);
      sim.browRY = THREE.MathUtils.damp(sim.browRY, pose.browRightY + speakBrowLift, 8, dt);
      sim.browLTilt = THREE.MathUtils.damp(sim.browLTilt, pose.browLeftTilt, 7, dt);
      sim.browRTilt = THREE.MathUtils.damp(sim.browRTilt, pose.browRightTilt, 7, dt);

      // 4. Gentle Eye Focus (subtle pointer tracking when active & not paused)
      let targetGazeX = pose.gazeOffsetX;
      let targetGazeY = pose.gazeOffsetY;
      if (!isPaused && animState !== 'thinking' && animState !== 'guiding') {
        if (pointer.hovering) {
          targetGazeX += pointer.hoverX * 0.18 * motionFactor;
          targetGazeY += pointer.hoverY * 0.12 * motionFactor;
        } else if (speaking) {
          targetGazeX += Math.sin(sim.t * 0.95) * 0.06 * motionFactor;
          targetGazeY += Math.cos(sim.t * 0.72) * 0.04 * motionFactor;
        }
      }
      sim.gazeX = THREE.MathUtils.damp(sim.gazeX, targetGazeX, 9, dt);
      sim.gazeY = THREE.MathUtils.damp(sim.gazeY, targetGazeY, 9, dt);

      // 5. Restrained, Grounded Head & Torso Movement
      const tapActive = !isPaused && now < tapNodUntilRef.current;
      const tapPhase = tapActive ? (tapNodUntilRef.current - now) / 850 : 0;
      const tapNod = tapActive ? Math.sin(tapPhase * Math.PI * 2) * 0.10 * motionFactor : 0;

      const speakNod = speaking ? Math.sin(sim.t * 4.1) * (0.028 + sim.audioGlow * 0.032) * motionFactor : 0;
      const listenNod = animState === 'listening' ? Math.sin(sim.t * 1.8) * 0.024 * motionFactor : 0;
      const completeNod = animState === 'completed' ? Math.sin(sim.t * 2.4) * 0.035 * motionFactor : 0;
      const idleMicroSway = Math.sin(sim.t * 0.75) * 0.012 * motionFactor;

      const pointerTurnY =
        !isPaused && pointer.hovering && !pointer.dragging
          ? pointer.hoverX * 0.10 * motionFactor
          : 0;
      const pointerPitchX =
        !isPaused && pointer.hovering && !pointer.dragging
          ? -pointer.hoverY * 0.055 * motionFactor
          : 0;

      sim.headTiltZ = THREE.MathUtils.damp(sim.headTiltZ, pose.headTiltZ + idleMicroSway, 5.5, dt);
      sim.headPitchX = THREE.MathUtils.damp(
        sim.headPitchX,
        pose.headPitchX + speakNod + listenNod + completeNod + tapNod + pointerPitchX + breath * 0.009 * motionFactor,
        6.5,
        dt
      );
      sim.headTurnY = THREE.MathUtils.damp(
        sim.headTurnY,
        pose.headTurnY + pointerTurnY + (speaking ? Math.sin(sim.t * 1.1) * 0.035 * motionFactor : 0),
        5.5,
        dt
      );

      // Smooth drag-to-inspect rotation with gentle elastic return
      sim.dragRotY = THREE.MathUtils.damp(sim.dragRotY, pointer.targetDragRotY, pointer.dragging ? 15 : 5.5, dt);
      sim.dragRotX = THREE.MathUtils.damp(sim.dragRotX, pointer.targetDragRotX, pointer.dragging ? 15 : 5.5, dt);

      stageGroup.rotation.y = sim.dragRotY;
      stageGroup.rotation.x = sim.dragRotX;

      // Apply animation either to loaded replaceable GLB model OR built-in procedural 3D rig
      if (loadedGlbRef.current) {
        loadedGlbRef.current.applyFrame({
          dt,
          state: animState,
          mouthOpen: sim.mouthOpen,
          smile: sim.mouthSmile,
          blink: isPaused ? 0 : sim.blink,
          headPitch: sim.headPitchX,
          headYaw: sim.headTurnY,
          headRoll: sim.headTiltZ,
          breath: breath * motionFactor,
          reducedMotion: isReduced,
        });
      } else {
        rig.updateMouth(
          sim.mouthOpen,
          sim.mouthSmile,
          sim.mouthWidth,
          sim.mouthPucker,
          sim.mouthAsym
        );
        rig.leftUpperLid.rotation.x = sim.upperLid;
        rig.rightUpperLid.rotation.x = sim.upperLid;
        rig.leftLowerLid.rotation.x = sim.lowerLid;
        rig.rightLowerLid.rotation.x = sim.lowerLid;

        rig.leftBrowPivot.position.y = 0.245 + sim.browLY;
        rig.rightBrowPivot.position.y = 0.245 + sim.browRY;
        rig.leftBrowPivot.rotation.z = sim.browLTilt;
        rig.rightBrowPivot.rotation.z = sim.browRTilt;

        rig.leftEyePivot.rotation.y = sim.gazeX;
        rig.leftEyePivot.rotation.x = -sim.gazeY;
        rig.rightEyePivot.rotation.y = sim.gazeX;
        rig.rightEyePivot.rotation.x = -sim.gazeY;

        rig.headGroup.rotation.set(sim.headPitchX, sim.headTurnY, sim.headTiltZ);
        rig.hairTopGroup.position.y = Math.max(0, speakNod) * 0.05 * motionFactor;
        rig.hairTopGroup.rotation.z = -sim.headTiltZ * 0.1;

        rig.root.position.y = -0.04 + breath * 0.012 * motionFactor;
        const chestExpand = breath * (isGuiding ? 0.022 : 0.008) * motionFactor;
        rig.torsoGroup.scale.set(1 + chestExpand * 0.8, 1 + chestExpand, 1 + chestExpand * 0.9);

        // Over-ear studio headphones glide softly onto ears when mic is muted
        sim.earCover = THREE.MathUtils.damp(sim.earCover, isMicMuted ? 1 : 0, 8, dt);
        if (sim.earCover > 0.02) {
          rig.headphonesGroup.visible = true;
          rig.headphonesGroup.position.y = (1 - sim.earCover) * 0.52;
          const sc = 0.86 + 0.14 * sim.earCover;
          rig.headphonesGroup.scale.set(sc, sc, sc);
        } else {
          rig.headphonesGroup.visible = false;
        }
      }

      // Soft Ambient Glow & Breathing Halo Ring (subtle, calm, never jarring)
      const targetHaloScale = isGuiding
        ? 1.0 + (breath + 0.5) * 0.11 * motionFactor
        : isLoading
        ? 1.0 + Math.sin(sim.t * 2.1) * 0.045 * motionFactor
        : 1.0 + sim.audioGlow * 0.08 * motionFactor;
      const targetHaloOpacity =
        pose.haloBaseOpacity +
        (speaking || animState === 'listening' ? sim.audioGlow * 0.18 : 0);

      sim.haloScale = THREE.MathUtils.damp(sim.haloScale, targetHaloScale, 6, dt);
      sim.haloOpacity = THREE.MathUtils.damp(sim.haloOpacity, targetHaloOpacity, 6, dt);

      rig.haloRingMesh.scale.set(sim.haloScale, sim.haloScale, 1);
      const ringMat = rig.haloRingMesh.material as THREE.MeshBasicMaterial;
      _targetHaloColor.setHex(pose.haloColor);
      ringMat.color.lerp(_targetHaloColor, Math.min(1, dt * 5));
      ringMat.opacity = sim.haloOpacity;

      rimLight.intensity = 0.84 + sim.audioGlow * 0.28 * motionFactor;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      stageEl.removeEventListener('pointermove', onPointerMove);
      stageEl.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      if (loadedGlbRef.current) {
        loadedGlbRef.current.dispose();
        loadedGlbRef.current = null;
      }
      rig.dispose();
      textures.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, [audioLevelRef]);

  const meta = STATE_META[resolvedState] || STATE_META.idle;
  const badgeText =
    resolvedState === 'guiding' && breathCue
      ? `${meta.label} · ${breathCue}`
      : glbStatus === 'loading'
      ? 'LOADING 3D MODEL'
      : micMuted && voiceMuted && resolvedState === 'idle'
      ? 'MIC & VOICE OFF'
      : voiceMuted && !statusDetail && resolvedState === 'idle'
      ? 'VOICE OFF'
      : statusDetail
      ? `${meta.label} · ${statusDetail.slice(0, 26)}`
      : meta.label;

  return (
    <div
      ref={stageRef}
      className={`relative w-full h-full min-h-0 min-w-0 flex flex-col items-center justify-center select-none overflow-hidden ${className}`}
      aria-label={`ANBU'DEN 3D companion avatar, state ${meta.label}`}
    >
      <div ref={canvasMountRef} className="w-full flex-1 min-h-0" />

      <div className="pb-1 pt-0.5 flex items-center justify-center gap-2 shrink-0">
        <span
          className="inline-flex items-center rounded-full px-3.5 py-0.5 text-[10px] sm:text-[11px] font-bold tracking-[0.08em] bg-sanctuary-deep text-sanctuary-light border"
          style={{ borderColor: meta.accent, color: meta.accent }}
        >
          {badgeText}
        </span>
      </div>
    </div>
  );
};
