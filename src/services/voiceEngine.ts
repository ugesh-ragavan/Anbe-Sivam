import type { HerbaState, MicInputMode } from '../types';
import { AnbuSongAccompaniment, type SongVibe } from './anbuSongs';
import { authFetch, getFirebaseIdToken } from './apiClient';

export interface VoiceCallbacks {
  onStateChange: (state: HerbaState, detail?: string) => void;
  onUserTranscript: (text: string) => void;
  onAssistantTranscript: (text: string, isFinal: boolean) => void;
  onLiveToolCall: (
    calls: Array<{ id?: string; name: string; args?: Record<string, unknown> }>
  ) => Promise<Array<{ id?: string; name: string; response: Record<string, unknown> }>>;
  onFallbackUserUtterance: (text: string) => void;
  onError: (message: string) => void;
  onUpgradeRequired?: (message: string) => void;
  onRemainingMessagesChange?: (remainingMessages: number) => void;
  onSessionNotice?: (message: string) => void;
  onCrisisDetected?: (transcript: string) => void;
  onUserSpeechActivity?: (isSpeaking: boolean) => void;
}

export interface VoiceStartOptions {
  preferLive: boolean;
  systemInstruction: string;
  voiceName: string;
  speechLanguage?: string;
  micInputMode?: MicInputMode;
  isCustomerIntroMode?: boolean;
  kidMode?: boolean;
}

type BrowserAudioSessionType =
  | 'auto'
  | 'playback'
  | 'transient'
  | 'transient-solo'
  | 'ambient'
  | 'play-and-record';

// Minimal valid 44-byte WAV header + 8 silent PCM16 samples (~0.3ms) used to gesture-unlock
// hidden <audio playsinline> elements on iOS Safari so mobile output routes to the primary speaker.
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRjQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YRAAAAAAAAAAAAAAAAAAAAAA';

function isSmartTvOrAndroidTvBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /(Android.*TV|GoogleTV|BRAVIA|AFT[A-Z0-9]|Tizen|Web0S|SmartTV|CrKey|MiTV)/i.test(
    navigator.userAgent || ''
  );
}

function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  // iPadOS 13+ reports Macintosh UA with touch points
  return /Macintosh/i.test(ua) && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1;
}

function isAndroidMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent || '') && !isSmartTvOrAndroidTvBrowser();
}

function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (isIOSDevice() || isAndroidMobileBrowser()) return true;
  return /Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '');
}

/**
 * Configure iOS Safari 16.4+ AudioSession so:
 * - 'playback' forces the primary bottom loudspeaker & bypasses the physical mute switch for TTS/Lectures
 * - 'play-and-record' pairs cleanly with a playsinline <audio> MediaStream bridge for Live Voice loudspeaker output
 */
function setBrowserAudioSessionType(type: BrowserAudioSessionType): void {
  try {
    const nav = navigator as Navigator & {
      audioSession?: { type: BrowserAudioSessionType };
    };
    if (nav.audioSession && nav.audioSession.type !== type) {
      nav.audioSession.type = type;
    }
  } catch {
    // Ignore on browsers without navigator.audioSession
  }
}

/**
 * On browsers supporting HTMLAudioElement.setSinkId (Chrome Android / desktop),
 * prefer the primary speaker / default non-earpiece output sink.
 */
async function preferPrimarySpeakerSink(el: HTMLAudioElement): Promise<void> {
  try {
    const sinkEl = el as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
    if (typeof sinkEl.setSinkId !== 'function') return;
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.enumerateDevices !== 'function') {
      await sinkEl.setSinkId('');
      return;
    }
    const devices = await navigator.mediaDevices.enumerateDevices();
    const outputs = devices.filter((d) => d.kind === 'audiooutput');
    if (outputs.length === 0) return;

    const isEarpiece = (label: string) => /\b(earpiece|receiver|handset|phone)\b/i.test(label);
    const explicitSpeaker = outputs.find(
      (d) => /\b(speaker|loudspeaker|speakerphone)\b/i.test(d.label || '') && !isEarpiece(d.label || '')
    );
    const defaultOutput = outputs.find((d) => d.deviceId === 'default' && !isEarpiece(d.label || ''));
    const chosen = explicitSpeaker || defaultOutput;
    if (chosen && chosen.deviceId) {
      await sinkEl.setSinkId(chosen.deviceId);
    }
  } catch {
    // Ignore sink-selection errors on restricted platforms
  }
}

/**
 * Extract a lightweight per-frame (33ms) normalized RMS amplitude envelope from a PCM16 WAV buffer
 * so direct <audio playsinline> playback on iPhone/Android keeps accurate real-time lip-sync
 * without attaching createMediaElementSource (which can re-route audio back to Web Audio / earpiece).
 */
function extractWavRmsEnvelope(bytes: Uint8Array, stepMs = 16): { samples: Float32Array; stepSec: number } | null {
  try {
    if (bytes.byteLength < 44) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // Check "RIFF" and "WAVE"
    if (view.getUint32(0, false) !== 0x52494646 || view.getUint32(8, false) !== 0x57415645) {
      return null;
    }
    let offset = 12;
    let audioFormat = 1;
    let numChannels = 1;
    let sampleRate = 24000;
    let bitsPerSample = 16;
    let dataOffset = -1;
    let dataSize = 0;

    while (offset + 8 <= bytes.byteLength) {
      const chunkId = view.getUint32(offset, false);
      const chunkSize = view.getUint32(offset + 4, true);
      const bodyStart = offset + 8;
      if (chunkId === 0x666d7420 && bodyStart + 16 <= bytes.byteLength) {
        // "fmt "
        audioFormat = view.getUint16(bodyStart, true);
        numChannels = Math.max(1, view.getUint16(bodyStart + 2, true));
        sampleRate = Math.max(8000, view.getUint32(bodyStart + 4, true));
        bitsPerSample = view.getUint16(bodyStart + 14, true);
      } else if (chunkId === 0x64617461) {
        // "data"
        dataOffset = bodyStart;
        dataSize = Math.min(chunkSize, bytes.byteLength - bodyStart);
        break;
      }
      offset = bodyStart + chunkSize + (chunkSize % 2);
    }

    if (audioFormat !== 1 || bitsPerSample !== 16 || dataOffset < 0 || dataSize <= 0) {
      return null;
    }

    const bytesPerFrame = numChannels * 2;
    const totalFrames = Math.floor(dataSize / bytesPerFrame);
    const framesPerBucket = Math.max(1, Math.round((sampleRate * stepMs) / 1000));
    const bucketCount = Math.max(1, Math.ceil(totalFrames / framesPerBucket));
    const envelope = new Float32Array(bucketCount);

    for (let b = 0; b < bucketCount; b++) {
      const startFrame = b * framesPerBucket;
      const endFrame = Math.min(totalFrames, startFrame + framesPerBucket);
      let sumSq = 0;
      let count = 0;
      for (let f = startFrame; f < endFrame; f += 2) {
        const samplePos = dataOffset + f * bytesPerFrame;
        if (samplePos + 2 > bytes.byteLength) break;
        const s = view.getInt16(samplePos, true) / 32768;
        sumSq += s * s;
        count++;
      }
      const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
      // Noise gate silent pauses cleanly to 0 so lips close between words
      envelope[b] = rms < 0.014 ? 0 : Math.min(1, Math.pow(rms * 4.6, 0.85));
    }

    return { samples: envelope, stepSec: stepMs / 1000 };
  } catch {
    return null;
  }
}

function downsampleFloat32(input: Float32Array, inputRate: number, targetRate = 16000): Float32Array {
  if (!inputRate || inputRate === targetRate) return input;
  const ratio = inputRate / targetRate;
  const outLength = Math.max(1, Math.round(input.length / ratio));
  const output = new Float32Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += input[j];
      count++;
    }
    output[i] = count > 0 ? sum / count : input[Math.min(start, input.length - 1)];
  }
  return output;
}

function float32ToPcm16Base64(float32: Float32Array, inputSampleRate = 16000): string {
  const samples = downsampleFloat32(float32, inputSampleRate, 16000);
  const buf = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function normalizeForEchoMatch(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyMicError(err: unknown): { isMicBlocked: boolean; userMessage: string } {
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err || '');
  const combined = `${name} ${msg}`.toLowerCase();

  if (
    name === 'NotAllowedError' ||
    name === 'PermissionDeniedError' ||
    name === 'SecurityError' ||
    /not-allowed|permission\s*denied|permission\s*dismissed|denied\s*permission/.test(combined)
  ) {
    return {
      isMicBlocked: true,
      userMessage:
        'Microphone permission is blocked. Click the lock or microphone icon in your browser address bar, allow Microphone access, and click Start Voice again.',
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || /requested device not found/.test(combined)) {
    return {
      isMicBlocked: true,
      userMessage: 'No microphone was detected on this device. Connect a microphone and click Start Voice again.',
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || /could not start audio source/.test(combined)) {
    return {
      isMicBlocked: true,
      userMessage:
        'Your microphone is currently busy in another app or browser tab. Close the other app and click Start Voice again.',
    };
  }
  return { isMicBlocked: false, userMessage: msg };
}

function pcm16Base64ToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const bin = atob(base64);
  const len = bin.length / 2;
  const out = new Float32Array(new ArrayBuffer(len * 4));
  for (let i = 0; i < len; i++) {
    const lo = bin.charCodeAt(i * 2);
    const hi = bin.charCodeAt(i * 2 + 1);
    let val = (hi << 8) | lo;
    if (val >= 0x8000) val -= 0x10000;
    out[i] = val / 0x8000;
  }
  return out;
}

export class HerbaVoiceEngine {
  public readonly audioLevelRef: { current: number } = { current: 0 };

  private ws: WebSocket | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private outputGain: GainNode | null = null;
  private liveRobotChain: { input: AudioNode; dispose: () => void } | null = null;
  private liveStreamDest: MediaStreamAudioDestinationNode | null = null;
  private liveSpeakerEl: HTMLAudioElement | null = null;
  private ttsAudioEl: HTMLAudioElement | null = null;
  private speakerElementsUnlocked = false;
  private ttsCtx: AudioContext | null = null;
  private outputAnalyser: AnalyserNode | null = null;
  private inputAnalyser: AnalyserNode | null = null;
  private micStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private nextStartTime = 0;
  private lastOutputEndedAt = 0;
  private activeSources: AudioBufferSourceNode[] = [];
  private activeTtsAudio: HTMLAudioElement | null = null;
  private activeTtsFetchAbort: AbortController | null = null;
  private cancelCurrentPlayback: (() => void) | null = null;
  private synthEnvelopeTimer: number | null = null;
  private analyserRaf: number | null = null;
  private playbackWatchdogTimer: number | null = null;
  private wsKeepAliveTimer: number | null = null;
  private wsPongTimeoutTimer: number | null = null;
  private recognition: unknown = null;
  private recognitionPausedForTts = false;
  private isMicMuted = false;
  private isSpeakerMuted = false;
  private isLiveConnected = false;
  private liveModeActive = false;
  private liveModelTurnActive = false;
  private ignoreLiveAudioUntilNextTurn = false;
  private interruptedAt = 0;
  private userInitiatedStop = false;
  private hasAutoReconnected = false;
  private startSeq = 0;
  private lastStartOptions: VoiceStartOptions | null = null;
  private useTvSafeMic = false;
  private useAndroidSpeakerSafeMic = false;
  private outputTranscriptBuffer = '';
  private lastAssistantSpokenText = '';
  private lastAssistantSpokenAt = 0;
  private lastFinalAssistantNorm = '';
  private lastFinalAssistantAt = 0;
  private lastDispatchedUserNorm = '';
  private lastDispatchedUserAt = 0;
  private silenceFlushFramesRemaining = 0;
  private silentPcmCache: { len: number; rate: number; base64: string } | null = null;
  private livePcmQueue: Float32Array[] = [];
  private livePcmQueueSamples = 0;
  private livePcmFlushTimer: number | null = null;
  private livePcmContinuousStream = false;
  private userVoiceActive = false;
  private userSilenceFrames = 0;
  private speakToken = 0;
  private synthKeepAliveTimer: number | null = null;
  private synthEnvelopeRaf: number | null = null;
  private neuralTtsCooldownUntil = 0;
  private lockedBrowserVoiceKey: string | null = null;
  private kidModeActive = false;
  private kidSilenceTimer: number | null = null;
  private ttsPlaybackActive = false;
  private songAccompaniment = new AnbuSongAccompaniment();
  private callbacks: VoiceCallbacks;

  // Keep full replies inside a single TTS request (up to 2400 chars) so voice timbre, pitch, and volume stay rock-steady across every sentence
  private static readonly SPEECH_CHUNK_CHARS = 2400;
  private static readonly MAX_SPEECH_CHUNKS = 8;
  private static readonly TTS_FETCH_TIMEOUT_MS = 22_000;
  // Keep Neural TTS at exact 1.0x native rate (matching Live Voice 1:1 with zero browser time-stretch formant drift)
  private static readonly BASE_SPEECH_SPEED = 1.0;
  // Keep Live PCM playback rate at exact 1.0 so Live Voice pitch matches Neural TTS 1:1
  private static readonly LIVE_PCM_PLAYBACK_RATE = 1.0;

  constructor(callbacks: VoiceCallbacks, externalAudioLevelRef?: { current: number }) {
    this.callbacks = callbacks;
    if (externalAudioLevelRef) {
      this.audioLevelRef = externalAudioLevelRef;
    }
  }

  /**
   * Create/reuse a visually hidden <audio playsinline> element attached to document.body.
   * Routing mobile playback through a DOM <audio playsinline> element causes iOS Safari and
   * Android browsers to use the primary loudspeaker instead of the phone earpiece receiver.
   */
  private ensureSpeakerAudioElement(kind: 'live' | 'tts'): HTMLAudioElement | null {
    if (typeof document === 'undefined') return null;
    const existing = kind === 'live' ? this.liveSpeakerEl : this.ttsAudioEl;
    if (existing) return existing;

    const el = document.createElement('audio');
    el.setAttribute('playsinline', '');
    el.setAttribute('webkit-playsinline', '');
    (el as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
    el.preload = 'auto';
    el.autoplay = kind === 'live';
    el.volume = 1;
    el.muted = false;
    el.setAttribute('aria-hidden', 'true');
    el.style.position = 'fixed';
    el.style.width = '1px';
    el.style.height = '1px';
    el.style.opacity = '0.001';
    el.style.pointerEvents = 'none';
    el.style.bottom = '0';
    el.style.left = '0';
    document.body.appendChild(el);

    if (kind === 'live') {
      this.liveSpeakerEl = el;
    } else {
      this.ttsAudioEl = el;
    }
    return el;
  }

  /** Unlock and resume shared Web Audio contexts & primary-speaker <audio> bridges synchronously inside a user gesture */
  public unlockAudio(): void {
    try {
      // Keep iOS AudioSession in 'playback' mode outside Live Voice so primary loudspeaker is always used
      setBrowserAudioSessionType(this.liveModeActive ? 'play-and-record' : 'playback');

      if (!this.ttsCtx || this.ttsCtx.state === 'closed') {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          this.ttsCtx = new AudioCtx();
        }
      }
      if (this.ttsCtx && this.ttsCtx.state === 'suspended') {
        void this.ttsCtx.resume();
      }
      if (this.outputCtx && this.outputCtx.state === 'suspended') {
        void this.outputCtx.resume();
      }
      if (this.inputCtx && this.inputCtx.state === 'suspended') {
        void this.inputCtx.resume();
      }

      // Synchronously gesture-unlock hidden <audio playsinline> elements on mobile so later async play() succeeds
      if (isMobileDevice() && !this.speakerElementsUnlocked) {
        this.speakerElementsUnlocked = true;
        const primeEl = (el: HTMLAudioElement | null) => {
          if (!el || el.srcObject || (el === this.activeTtsAudio && !el.paused)) return;
          try {
            el.src = SILENT_WAV_DATA_URI;
            const p = el.play();
            if (p && typeof p.then === 'function') {
              p.then(() => {
                if (!el.srcObject && el !== this.activeTtsAudio) {
                  el.pause();
                }
              }).catch(() => {
                // Allow retry on next user tap if gesture was rejected
                this.speakerElementsUnlocked = false;
              });
            }
          } catch {
            this.speakerElementsUnlocked = false;
          }
        };
        primeEl(this.ensureSpeakerAudioElement('live'));
        primeEl(this.ensureSpeakerAudioElement('tts'));
      }
    } catch {
      // ignore unlock errors on restricted environments
    }
  }

  public isVoiceRunning(): boolean {
    return this.liveModeActive || this.recognition !== null;
  }

  public isLiveActive(): boolean {
    return this.liveModeActive && this.isLiveConnected;
  }

  public getActiveMode(): 'live' | 'webspeech' | 'off' {
    if (this.liveModeActive && this.isLiveConnected) return 'live';
    if (this.recognition !== null) return 'webspeech';
    return 'off';
  }

  /** Forward a photo frame directly into an active Gemini Live voice session */
  public sendLiveImage(base64Data: string, mimeType = 'image/jpeg'): boolean {
    if (!this.liveModeActive || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    try {
      this.ws.send(JSON.stringify({ type: 'image', image: base64Data, mimeType }));
      return true;
    } catch {
      return false;
    }
  }

  /** Send an in-session text control note directly into an active Gemini Live voice session */
  public sendLiveSystemNote(text: string): boolean {
    const clean = text.trim();
    if (!clean || !this.liveModeActive || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    try {
      this.ws.send(JSON.stringify({ type: 'text', text: clean }));
      return true;
    } catch {
      return false;
    }
  }

  public isSpeaking(): boolean {
    return (
      this.activeSources.length > 0 ||
      this.activeTtsAudio !== null ||
      (typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        window.speechSynthesis.speaking)
    );
  }

  /** Mute/unmute ONLY the microphone input without blocking Herba's voice responses */
  public setMicMuted(muted: boolean): void {
    this.isMicMuted = muted;
    if (this.micStream) {
      this.micStream.getAudioTracks().forEach((track) => {
        track.enabled = !muted;
      });
    }

    const rec = this.recognition as { stop?: () => void; start?: () => void } | null;
    if (rec) {
      if (muted) {
        try {
          rec.stop?.();
        } catch {
          // ignore
        }
      } else if (!this.recognitionPausedForTts) {
        try {
          rec.start?.();
        } catch {
          // ignore restart collision
        }
      }
    }

    if (muted) {
      this.audioLevelRef.current = 0;
      if (this.isVoiceRunning()) {
        this.callbacks.onStateChange('muted');
      }
    } else if (this.isVoiceRunning()) {
      this.callbacks.onStateChange(this.isSpeaking() ? 'speaking' : 'listening');
    } else {
      this.callbacks.onStateChange('idle');
    }
  }

  /** Backward-compatible alias for mic mute */
  public setMuted(muted: boolean): void {
    this.setMicMuted(muted);
  }

  /** Mute/unmute Herba's speaker output independently of the microphone */
  public setSpeakerMuted(muted: boolean): void {
    this.isSpeakerMuted = muted;
    if (this.liveSpeakerEl) {
      this.liveSpeakerEl.muted = muted;
    }
    if (this.outputGain && this.outputCtx) {
      this.outputGain.gain.setTargetAtTime(muted ? 0 : 1, this.outputCtx.currentTime, 0.02);
    }
    if (muted) {
      this.stopPlaybackOnly();
      if (this.isVoiceRunning()) {
        this.callbacks.onStateChange(this.isMicMuted ? 'muted' : 'listening');
      } else {
        this.callbacks.onStateChange('idle');
      }
    }
  }

  private startAnalyserLoop(): void {
    if (this.analyserRaf !== null) return;
    const dataBuf = new Uint8Array(256);

    const tick = () => {
      let level = 0;
      if (this.outputAnalyser && this.activeSources.length > 0 && !this.isSpeakerMuted) {
        this.outputAnalyser.getByteTimeDomainData(dataBuf);
        let sumSq = 0;
        for (let i = 0; i < dataBuf.length; i++) {
          const v = (dataBuf[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.sqrt(sumSq / dataBuf.length);
        level = rms < 0.015 ? 0 : Math.min(1, Math.pow(rms * 4.4, 0.85));
      } else if (
        !this.ttsPlaybackActive &&
        !this.isMicMuted &&
        this.inputAnalyser &&
        this.liveModeActive
      ) {
        this.inputAnalyser.getByteTimeDomainData(dataBuf);
        let sumSq = 0;
        for (let i = 0; i < dataBuf.length; i++) {
          const v = (dataBuf[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.sqrt(sumSq / dataBuf.length);
        level = rms < 0.014 ? 0 : Math.min(1, rms * 3.2);
      }
      if (this.synthEnvelopeTimer === null && this.synthEnvelopeRaf === null) {
        this.audioLevelRef.current = level;
      }
      this.analyserRaf = requestAnimationFrame(tick);
    };
    this.analyserRaf = requestAnimationFrame(tick);
  }

  private stopAnalyserLoop(): void {
    if (this.analyserRaf !== null) {
      cancelAnimationFrame(this.analyserRaf);
      this.analyserRaf = null;
    }
    this.audioLevelRef.current = 0;
  }

  private startLiveWatchdogs(): void {
    this.stopLiveWatchdogs();

    // Watchdog 1: Detect stalled/suspended AudioBufferSourceNodes so Herba never sticks on "Speaking"
    this.playbackWatchdogTimer = window.setInterval(() => {
      if (!this.liveModeActive) return;
      if (this.outputCtx && this.outputCtx.state === 'suspended' && this.activeSources.length > 0) {
        void this.outputCtx.resume();
      }
      if (this.inputCtx && this.inputCtx.state === 'suspended' && !this.isMicMuted) {
        void this.inputCtx.resume();
      }
      if (
        this.outputCtx &&
        this.activeSources.length > 0 &&
        this.nextStartTime > 0 &&
        this.outputCtx.currentTime > this.nextStartTime + 0.55
      ) {
        // Scheduled audio buffers passed without firing onended — flush cleanly and return to listening
        this.liveModelTurnActive = false;
        this.clearAudioQueue();
        this.lastOutputEndedAt = Date.now();
        this.callbacks.onStateChange(this.isMicMuted ? 'muted' : 'listening', 'Live Voice');
      } else if (
        this.liveModelTurnActive &&
        this.activeSources.length === 0 &&
        this.livePcmQueueSamples === 0 &&
        this.outputCtx &&
        this.nextStartTime > 0 &&
        this.outputCtx.currentTime > this.nextStartTime + 1.2
      ) {
        // Guard against a dropped turn_complete packet so the mic never stays muted
        this.liveModelTurnActive = false;
        this.lastOutputEndedAt = Date.now();
        this.callbacks.onStateChange(this.isMicMuted ? 'muted' : 'listening', 'Live Voice');
      }
    }, 1000);

    // Watchdog 2: Application-level ping/pong every 20s to catch half-open/frozen sockets quickly
    this.wsKeepAliveTimer = window.setInterval(() => {
      if (!this.liveModeActive || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      try {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      } catch {
        this.handleUnexpectedLiveDrop();
        return;
      }
      if (this.wsPongTimeoutTimer !== null) {
        clearTimeout(this.wsPongTimeoutTimer);
      }
      this.wsPongTimeoutTimer = window.setTimeout(() => {
        if (this.liveModeActive) {
          console.warn('[HerbaVoice] Live WebSocket pong timeout — triggering recovery.');
          this.handleUnexpectedLiveDrop();
        }
      }, 7500);
    }, 20_000);
  }

  private stopLiveWatchdogs(): void {
    if (this.playbackWatchdogTimer !== null) {
      clearInterval(this.playbackWatchdogTimer);
      this.playbackWatchdogTimer = null;
    }
    if (this.wsKeepAliveTimer !== null) {
      clearInterval(this.wsKeepAliveTimer);
      this.wsKeepAliveTimer = null;
    }
    if (this.wsPongTimeoutTimer !== null) {
      clearTimeout(this.wsPongTimeoutTimer);
      this.wsPongTimeoutTimer = null;
    }
  }

  private handleUnexpectedLiveDrop(): void {
    if (this.userInitiatedStop) return;
    const savedOptions = this.lastStartOptions;
    this.stopLiveResources();

    if (savedOptions && !this.hasAutoReconnected) {
      this.hasAutoReconnected = true;
      const mySeq = ++this.startSeq;
      this.callbacks.onStateChange('working', 'Reconnecting');
      this.callbacks.onSessionNotice?.('Voice connection paused — reconnecting automatically...');
      void this.startGeminiLive(savedOptions, mySeq)
        .then(() => {
          if (this.startSeq === mySeq) {
            this.hasAutoReconnected = false;
            this.callbacks.onSessionNotice?.('Live voice reconnected.');
          }
        })
        .catch(() => {
          if (this.startSeq !== mySeq) return;
          this.stopLiveResources();
          const fallbackOk = this.startWebSpeechRecognition(savedOptions.speechLanguage);
          if (fallbackOk) {
            this.callbacks.onSessionNotice?.(
              'Switched to browser voice listening after live connection dropped.'
            );
          } else {
            this.callbacks.onError('Voice connection dropped. Tap Start Voice to reconnect.');
            this.callbacks.onStateChange('idle');
          }
        });
      return;
    }

    this.callbacks.onError('Voice session disconnected. Tap Start Voice to reconnect.');
    this.callbacks.onStateChange('idle');
  }

  /** Start Gemini Live real-time voice with automatic Web Speech API fallback */
  public async startVoice(options: VoiceStartOptions): Promise<'live' | 'webspeech' | 'failed'> {
    const mySeq = ++this.startSeq;
    this.stopAllInternal(false);
    this.userInitiatedStop = false;
    this.hasAutoReconnected = false;
    this.isMicMuted = false;
    this.ignoreLiveAudioUntilNextTurn = false;
    this.kidModeActive = Boolean(options.kidMode);
    this.lastStartOptions = options;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.callbacks.onError(
        'Microphone access requires HTTPS and browser microphone permission. Please check your browser settings or type below.'
      );
      this.callbacks.onStateChange('idle');
      return 'failed';
    }

    if (options.preferLive) {
      try {
        await this.startGeminiLive(options, mySeq);
        if (this.startSeq !== mySeq) {
          this.stopLiveResources();
          return 'failed';
        }
        return 'live';
      } catch (err) {
        if (this.startSeq !== mySeq) return 'failed';
        this.stopLiveResources();
        if ((err as { code?: string })?.code === 'UPGRADE_REQUIRED') {
          this.callbacks.onStateChange('idle');
          return 'failed';
        }
        const micInfo = classifyMicError(err);
        if (micInfo.isMicBlocked) {
          this.callbacks.onError(micInfo.userMessage);
          this.callbacks.onStateChange('idle');
          return 'failed';
        }
        console.warn('[HerbaVoice] Gemini Live unavailable, falling back to Web Speech:', err);
      }
    }

    if (this.startSeq !== mySeq) return 'failed';
    const started = this.startWebSpeechRecognition(options.speechLanguage);
    return started ? 'webspeech' : 'failed';
  }

  private async startGeminiLive(options: VoiceStartOptions, mySeq: number): Promise<void> {
    this.callbacks.onStateChange('working', 'Connecting');
    this.unlockAudio();

    const mobile = isMobileDevice();
    const androidMobile = isAndroidMobileBrowser();

    // Configure iOS AudioSession for duplex voice right before getUserMedia;
    // paired with the <audio playsinline> MediaStream output bridge below, iOS routes to the primary loudspeaker.
    setBrowserAudioSessionType('play-and-record');

    // TV-Safe & Android Speaker-Safe Mic Mode disable WebRTC voice-communication processing so
    // Android phones & Smart TVs stay in MODE_NORMAL (primary bottom loudspeaker at full media quality)
    // instead of switching into MODE_IN_COMMUNICATION (tiny earpiece / phone-call audio).
    // On iPhone (iOS), keep hardware VPIO echoCancellation: true so barge-in works naturally over the loudspeaker.
    const tvSafe =
      options.micInputMode === 'tv_safe' ||
      (options.micInputMode !== 'auto' ? false : isSmartTvOrAndroidTvBrowser());
    const androidSpeakerSafe = androidMobile;
    const disableWebRtcCallMode = tvSafe || androidSpeakerSafe;
    this.useTvSafeMic = tvSafe;
    this.useAndroidSpeakerSafeMic = androidSpeakerSafe;

    const audioConstraints: MediaTrackConstraints = disableWebRtcCallMode
      ? {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
        }
      : {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        };

    // Request microphone access FIRST inside the user click gesture so browser permission prompts fire reliably
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: audioConstraints,
    });

    if (this.startSeq !== mySeq) {
      stream.getTracks().forEach((t) => t.stop());
      throw new Error('Voice start superseded');
    }

    this.micStream = stream;
    stream.getAudioTracks().forEach((track) => {
      track.enabled = !this.isMicMuted;
      track.onended = () => {
        if (this.liveModeActive && !this.userInitiatedStop) {
          this.handleUnexpectedLiveDrop();
        }
      };
    });

    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    let inputCtx: AudioContext;
    let outputCtx: AudioContext;
    if (mobile || tvSafe) {
      // CRITICAL for iPhone & Android: use a SINGLE shared native-sample-rate AudioContext (typically 48kHz).
      // Forcing 16kHz/24kHz or running dual AudioContexts on iOS forces telephony/earpiece routing!
      // downsampleFloat32() handles 48kHz->16kHz mic uplink and createBuffer(..., 24000) resamples playback cleanly.
      const sharedCtx = new AudioCtxCtor();
      inputCtx = sharedCtx;
      outputCtx = sharedCtx;
    } else {
      try {
        inputCtx = new AudioCtxCtor({ sampleRate: 16000 });
      } catch {
        inputCtx = new AudioCtxCtor();
      }
      try {
        outputCtx = new AudioCtxCtor({ sampleRate: 24000 });
      } catch {
        outputCtx = new AudioCtxCtor();
      }
    }

    if (inputCtx === outputCtx) {
      await Promise.allSettled([inputCtx.resume()]);
    } else {
      await Promise.allSettled([inputCtx.resume(), outputCtx.resume()]);
    }

    if (this.startSeq !== mySeq) {
      void inputCtx.close();
      if (outputCtx !== inputCtx) void outputCtx.close();
      throw new Error('Voice start superseded');
    }

    this.inputCtx = inputCtx;
    this.outputCtx = outputCtx;

    const outGain = outputCtx.createGain();
    outGain.gain.value = this.isSpeakerMuted ? 0 : 1;
    this.outputGain = outGain;

    // On iPhone/iPad (iOS Safari), route Web Audio output through a MediaStreamAudioDestinationNode
    // into a gesture-unlocked <audio playsinline> element so iOS uses the primary loudspeaker instead of earpiece.
    // On Android, MODE_NORMAL is already active via androidSpeakerSafe mic constraints, so routing directly to
    // outputCtx.destination avoids WebRTC/MediaStream re-encoding jitter, micro-breaks, and EQ pumping!
    let routedViaSpeakerEl = false;
    if (isIOSDevice() && typeof outputCtx.createMediaStreamDestination === 'function') {
      const speakerEl = this.ensureSpeakerAudioElement('live');
      if (speakerEl) {
        try {
          const streamDest = outputCtx.createMediaStreamDestination();
          outGain.connect(streamDest);
          this.liveStreamDest = streamDest;

          speakerEl.pause();
          speakerEl.removeAttribute('src');
          speakerEl.srcObject = streamDest.stream;
          speakerEl.setAttribute('playsinline', '');
          (speakerEl as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
          speakerEl.volume = 1;
          speakerEl.muted = this.isSpeakerMuted;
          void preferPrimarySpeakerSink(speakerEl);
          await speakerEl.play();
          routedViaSpeakerEl = !speakerEl.paused;
        } catch (err) {
          console.warn('[HerbaVoice] Primary-speaker <audio> bridge fallback to AudioContext:', err);
          if (this.liveStreamDest) {
            try {
              outGain.disconnect(this.liveStreamDest);
            } catch {
              // ignore
            }
            this.liveStreamDest = null;
          }
          try {
            speakerEl.pause();
            speakerEl.srcObject = null;
          } catch {
            // ignore
          }
        }
      }
    }

    if (!routedViaSpeakerEl) {
      outGain.connect(outputCtx.destination);
    }

    const outAnalyser = outputCtx.createAnalyser();
    outAnalyser.fftSize = 256;
    outAnalyser.connect(outGain);
    this.outputAnalyser = outAnalyser;
    if (this.liveRobotChain) {
      this.liveRobotChain.dispose();
      this.liveRobotChain = null;
    }
    if (String(options.voiceName || '').trim().toLowerCase() === 'robot') {
      this.liveRobotChain = this.createRobotEffectChain(outputCtx, outAnalyser);
    }

    const inAnalyser = inputCtx.createAnalyser();
    inAnalyser.fftSize = 256;
    this.inputAnalyser = inAnalyser;

    const liveAuthToken = await getFirebaseIdToken(false);
    if (this.startSeq !== mySeq) {
      throw new Error('Voice start superseded');
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/live`);
    this.ws = ws;

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const finishResolve = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        resolve();
      };
      const finishReject = (err: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        reject(err);
      };

      const timeout = window.setTimeout(
        () => finishReject(new Error('Live connection timeout')),
        10_000
      );

      ws.onopen = () => {
        if (this.startSeq !== mySeq) {
          ws.close();
          finishReject(new Error('Voice start superseded'));
          return;
        }
        ws.send(
          JSON.stringify({
            type: 'init',
            idToken: liveAuthToken,
            systemInstruction: options.systemInstruction,
            voiceName: options.voiceName || 'Puck',
            speechLanguage: options.speechLanguage || 'ta-IN',
            isCustomerIntroMode: options.isCustomerIntroMode,
            kidMode: Boolean(options.kidMode),
          })
        );
      };

      ws.onerror = () => {
        finishReject(new Error('Live WebSocket error'));
      };

      ws.onclose = () => {
        if (this.ws !== ws) return;
        if (!this.isLiveConnected) {
          finishReject(new Error('Live WebSocket closed before ready'));
        } else if (!this.userInitiatedStop) {
          this.handleUnexpectedLiveDrop();
        } else {
          this.stopLiveResources();
          this.callbacks.onStateChange('idle');
        }
      };

      ws.onmessage = async (event) => {
        if (this.ws !== ws) return;
        let msg: {
          type: string;
          code?: string;
          data?: string;
          text?: string;
          message?: string;
          remainingMessages?: number;
          functionCalls?: Array<{ id?: string; name: string; args?: Record<string, unknown> }>;
        };
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        if (msg.type === 'pong') {
          if (this.wsPongTimeoutTimer !== null) {
            clearTimeout(this.wsPongTimeoutTimer);
            this.wsPongTimeoutTimer = null;
          }
          return;
        }

        if (msg.type === 'ready') {
          if (this.startSeq !== mySeq) {
            ws.close();
            finishReject(new Error('Voice start superseded'));
            return;
          }
          if (typeof msg.remainingMessages === 'number') {
            this.callbacks.onRemainingMessagesChange?.(msg.remainingMessages);
          }
          this.isLiveConnected = true;
          this.liveModeActive = true;
          this.startMicCapture();
          this.startAnalyserLoop();
          this.startLiveWatchdogs();
          this.callbacks.onStateChange(this.isMicMuted ? 'muted' : 'listening', 'Live Voice');
          finishResolve();
          return;
        }

        if (msg.type === 'error') {
          if (msg.code === 'UPGRADE_REQUIRED') {
            if (typeof msg.remainingMessages === 'number') {
              this.callbacks.onRemainingMessagesChange?.(msg.remainingMessages);
            }
            const upgradeMsg =
              msg.message ||
              'You have used your daily free limit or need Pro for this feature. Start your 7-day free trial!';
            this.userInitiatedStop = true;
            this.callbacks.onUpgradeRequired?.(upgradeMsg);
            try {
              ws.close();
            } catch {
              // ignore
            }
            const err = new Error(upgradeMsg) as Error & { code?: string };
            err.code = 'UPGRADE_REQUIRED';
            if (!this.isLiveConnected) {
              finishReject(err);
            } else {
              this.stopLiveResources();
              this.callbacks.onStateChange('idle');
            }
            return;
          }
          if (!this.isLiveConnected) {
            finishReject(new Error(msg.message || 'Live session error'));
          } else {
            this.callbacks.onError(msg.message || 'Live voice error');
          }
          return;
        }

        if (msg.type === 'audio' && msg.data) {
          if (this.ignoreLiveAudioUntilNextTurn || this.ttsPlaybackActive) {
            return;
          }
          if (!this.liveModelTurnActive) {
            this.liveModelTurnActive = true;
            this.silenceFlushFramesRemaining = 2;
          }
          if (!this.isSpeakerMuted) {
            if (this.outputGain && this.outputCtx) {
              this.outputGain.gain.cancelScheduledValues(this.outputCtx.currentTime);
              this.outputGain.gain.setValueAtTime(1, this.outputCtx.currentTime);
            }
            this.callbacks.onStateChange('speaking');
            this.playPcmChunk(msg.data);
          }
          return;
        }

        if (msg.type === 'crisis_detected') {
          this.stopAll();
          this.callbacks.onCrisisDetected?.(msg.text || '');
          return;
        }

        if (msg.type === 'input_transcript' && msg.text) {
          const cleanedIn = msg.text.trim();
          if (!cleanedIn || this.isLikelySelfEcho(cleanedIn)) {
            return;
          }
          const normIn = normalizeForEchoMatch(cleanedIn);
          const nowMs = Date.now();
          if (
            normIn &&
            normIn === this.lastDispatchedUserNorm &&
            nowMs - this.lastDispatchedUserAt < 3000
          ) {
            return;
          }
          this.lastDispatchedUserNorm = normIn;
          this.lastDispatchedUserAt = nowMs;
          // New user speech unlocks audio for the upcoming response unless TTS/song playback owns the speaker
          if (!this.ttsPlaybackActive) {
            this.ignoreLiveAudioUntilNextTurn = false;
          }
          this.callbacks.onUserTranscript(cleanedIn);
          return;
        }

        if (msg.type === 'output_transcript' && msg.text) {
          if (this.ignoreLiveAudioUntilNextTurn || this.ttsPlaybackActive) return;
          if (!this.liveModelTurnActive) {
            this.liveModelTurnActive = true;
            this.silenceFlushFramesRemaining = 2;
          }
          this.outputTranscriptBuffer += msg.text;
          this.recordAssistantSpeech(this.outputTranscriptBuffer);
          this.callbacks.onAssistantTranscript(this.outputTranscriptBuffer, false);
          return;
        }

        if (msg.type === 'turn_complete') {
          if (typeof msg.remainingMessages === 'number') {
            this.callbacks.onRemainingMessagesChange?.(msg.remainingMessages);
          }
          this.flushLivePcmQueue(true);
          this.liveModelTurnActive = false;
          if (!this.ttsPlaybackActive) {
            this.ignoreLiveAudioUntilNextTurn = false;
          }
          const finalOut = this.outputTranscriptBuffer.trim();
          this.outputTranscriptBuffer = '';
          if (finalOut) {
            this.recordAssistantSpeech(finalOut);
            const normOut = normalizeForEchoMatch(finalOut);
            const nowMs = Date.now();
            const isDupFinal =
              normOut.length >= 6 &&
              normOut === this.lastFinalAssistantNorm &&
              nowMs - this.lastFinalAssistantAt < 5000;
            if (!isDupFinal) {
              this.lastFinalAssistantNorm = normOut;
              this.lastFinalAssistantAt = nowMs;
              this.callbacks.onAssistantTranscript(finalOut, true);
            }
          }
          if (this.activeSources.length === 0 && !this.ttsPlaybackActive) {
            this.lastOutputEndedAt = Date.now();
            this.callbacks.onStateChange(this.isMicMuted ? 'muted' : 'listening', 'Live Voice');
          }
          return;
        }

        if (msg.type === 'interrupted') {
          // Prevent accidental speaker bleed / background noise from cutting off Anbu mid-sentence;
          // only explicit Stop/Pause (interrupt()) within the last 1.5s halts playback.
          if (this.activeSources.length > 0 && Date.now() - this.interruptedAt > 1500) {
            return;
          }
          this.liveModelTurnActive = false;
          if (!this.ttsPlaybackActive) {
            this.ignoreLiveAudioUntilNextTurn = false;
          }
          this.clearAudioQueue();
          this.lastOutputEndedAt = Date.now();
          this.outputTranscriptBuffer = '';
          if (!this.ttsPlaybackActive) {
            this.callbacks.onStateChange(this.isMicMuted ? 'muted' : 'listening', 'Live Voice');
          }
          return;
        }

        if (msg.type === 'tool_call' && msg.functionCalls?.length) {
          if (!this.ttsPlaybackActive) {
            this.ignoreLiveAudioUntilNextTurn = false;
          }
          const calls = msg.functionCalls;
          // Execute background tools asynchronously so Anbu's live voice flow never stalls
          void (async () => {
            let responses: Array<{ id?: string; name: string; response: Record<string, unknown> }>;
            try {
              responses = await this.callbacks.onLiveToolCall(calls);
            } catch (err) {
              const errText = err instanceof Error ? err.message : 'Action failed';
              responses = calls.map((fc) => ({
                id: fc.id,
                name: fc.name,
                response: { ok: false, error: errText },
              }));
            }
            if (this.ws === ws && ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'tool_response', functionResponses: responses }));
            }
          })();
          return;
        }

        if (msg.type === 'closed') {
          if (!this.userInitiatedStop && this.isLiveConnected) {
            this.handleUnexpectedLiveDrop();
          } else {
            this.stopLiveResources();
            this.callbacks.onStateChange('idle');
          }
        }
      };
    });
  }

  private recordAssistantSpeech(text: string): void {
    const cleaned = text.trim();
    if (!cleaned) return;
    this.lastAssistantSpokenText = cleaned.slice(-600);
    this.lastAssistantSpokenAt = Date.now();
  }

  private isLikelySelfEcho(candidate: string): boolean {
    const normCand = normalizeForEchoMatch(candidate);
    if (!normCand) return false;
    const now = Date.now();
    const recentlySpoke =
      this.liveModelTurnActive ||
      this.ttsPlaybackActive ||
      this.activeSources.length > 0 ||
      this.activeTtsAudio !== null ||
      (this.lastOutputEndedAt > 0 && now - this.lastOutputEndedAt < 5200) ||
      (this.lastAssistantSpokenAt > 0 && now - this.lastAssistantSpokenAt < 5200);
    if (!recentlySpoke || !this.lastAssistantSpokenText) return false;

    const normAssist = normalizeForEchoMatch(this.lastAssistantSpokenText);
    if (!normAssist) return false;

    // Direct substring match of Anbu's own words picked up by the mic
    if (normCand.length >= 4 && normAssist.includes(normCand)) {
      return true;
    }

    // Word-overlap ratio check (handles slightly garbled echo transcription)
    const candWords = normCand.split(' ').filter((w) => w.length >= 2);
    if (candWords.length === 0) return false;
    const assistWordSet = new Set(normAssist.split(' ').filter((w) => w.length >= 2));
    if (assistWordSet.size === 0) return false;

    let overlap = 0;
    for (const w of candWords) {
      if (assistWordSet.has(w)) overlap++;
    }
    const ratio = overlap / candWords.length;
    if (candWords.length <= 2) {
      return overlap === candWords.length && now - this.lastOutputEndedAt < 2200;
    }
    return ratio >= 0.58;
  }

  private getSilentPcmBase64(sampleCount: number, inputSampleRate: number): string {
    if (
      this.silentPcmCache &&
      this.silentPcmCache.len === sampleCount &&
      this.silentPcmCache.rate === inputSampleRate
    ) {
      return this.silentPcmCache.base64;
    }
    const zeros = new Float32Array(sampleCount);
    const base64 = float32ToPcm16Base64(zeros, inputSampleRate);
    this.silentPcmCache = { len: sampleCount, rate: inputSampleRate, base64 };
    return base64;
  }

  private startMicCapture(): void {
    if (!this.inputCtx || !this.micStream || !this.inputAnalyser) return;
    const source = this.inputCtx.createMediaStreamSource(this.micStream);
    // Use 4096 samples (~85ms) on mobile/TV to keep main-thread audio scheduling silky smooth with zero jitters
    const bufSize = isMobileDevice() || this.useTvSafeMic ? 4096 : 2048;
    const processor = this.inputCtx.createScriptProcessor(bufSize, 1, 1);
    this.processor = processor;

    // Route processor through a zero-gain node so it stays active WITHOUT feeding mic audio back out the speakers
    const silentSink = this.inputCtx.createGain();
    silentSink.gain.value = 0;

    source.connect(this.inputAnalyser);
    source.connect(processor);
    processor.connect(silentSink);
    silentSink.connect(this.inputCtx.destination);

    processor.onaudioprocess = (e) => {
      if (this.isMicMuted || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      const float32 = e.inputBuffer.getChannelData(0);

      // Universal Half-Duplex Acoustic Echo Suppression across ALL devices (desktop, laptop, iOS, Android, TV):
      // Never stream microphone audio back into Gemini Live while Anbu is actively speaking or during
      // the post-playback speaker/room reverb tail — completely preventing Anbu from hearing itself!
      const speakerSafeNoAec = this.useTvSafeMic || this.useAndroidSpeakerSafeMic;
      const outputStillScheduled = Boolean(
        this.outputCtx && this.nextStartTime > this.outputCtx.currentTime + 0.02
      );
      const isAnbuSpeakingNow =
        !this.isSpeakerMuted &&
        (this.liveModelTurnActive ||
          this.activeSources.length > 0 ||
          this.livePcmQueueSamples > 0 ||
          outputStillScheduled ||
          this.ttsPlaybackActive ||
          this.activeTtsAudio !== null);
      const tailMs = speakerSafeNoAec ? 850 : this.kidModeActive ? 750 : 650;
      const inAcousticTail =
        !this.isSpeakerMuted &&
        this.lastOutputEndedAt > 0 &&
        Date.now() - this.lastOutputEndedAt < tailMs;

      if (isAnbuSpeakingNow || inAcousticTail) {
        if (this.userVoiceActive) {
          this.userVoiceActive = false;
          this.callbacks.onUserSpeechActivity?.(false);
        }
        // Send 1-2 pure silence frames right as Anbu starts speaking so server VAD cleanly closes any prior frame
        if (this.silenceFlushFramesRemaining > 0) {
          this.silenceFlushFramesRemaining--;
          const silentBase64 = this.getSilentPcmBase64(
            float32.length,
            this.inputCtx?.sampleRate || 16000
          );
          try {
            this.ws.send(JSON.stringify({ type: 'audio', audio: silentBase64 }));
          } catch {
            // socket closed mid-frame
          }
        }
        return;
      }

      let sumSq = 0;
      for (let i = 0; i < float32.length; i++) {
        sumSq += float32[i] * float32[i];
      }
      const rms = Math.sqrt(sumSq / float32.length);

      // Automatic lightweight client-side Voice Activity Detection (VAD) for live UI feedback
      const vadThreshold = speakerSafeNoAec ? 0.032 : 0.02;
      if (rms >= vadThreshold) {
        this.userSilenceFrames = 0;
        if (!this.userVoiceActive) {
          this.userVoiceActive = true;
          this.callbacks.onUserSpeechActivity?.(true);
        }
      } else if (this.userVoiceActive) {
        this.userSilenceFrames++;
        const silenceCutoff = this.kidModeActive ? 3 : 6;
        if (this.userSilenceFrames >= silenceCutoff) {
          this.userVoiceActive = false;
          this.callbacks.onUserSpeechActivity?.(false);
        }
      }

      const base64 = float32ToPcm16Base64(float32, this.inputCtx?.sampleRate || 16000);
      try {
        this.ws.send(JSON.stringify({ type: 'audio', audio: base64 }));
      } catch {
        // socket closed mid-frame
      }
    };
  }

  private playPcmChunk(base64: string): void {
    if (!this.outputCtx || !this.outputAnalyser) return;
    if (this.outputCtx.state === 'suspended') {
      void this.outputCtx.resume();
    }
    if (this.liveSpeakerEl && this.liveSpeakerEl.srcObject && this.liveSpeakerEl.paused && !this.isSpeakerMuted) {
      void this.liveSpeakerEl.play().catch(() => {});
    }
    const floats = pcm16Base64ToFloat32(base64);
    if (floats.length === 0) return;

    this.livePcmQueue.push(floats);
    this.livePcmQueueSamples += floats.length;

    const mobile = isMobileDevice();
    const isColdStart = this.activeSources.length === 0;
    // At turn start / after a gap, pre-buffer ~110ms (2640 samples @ 24kHz) on mobile (65ms on desktop)
    // so consecutive chunks NEVER starve behind mobile network jitter.
    const minBatchSamples = isColdStart
      ? mobile
        ? 2640
        : 1560
      : mobile
      ? 2160
      : 1200;

    if (this.livePcmQueueSamples >= minBatchSamples) {
      this.flushLivePcmQueue(false);
      return;
    }

    if (this.livePcmFlushTimer === null) {
      const maxWaitMs = isColdStart ? (mobile ? 85 : 55) : (mobile ? 50 : 32);
      this.livePcmFlushTimer = window.setTimeout(() => {
        this.livePcmFlushTimer = null;
        this.flushLivePcmQueue(false);
      }, maxWaitMs);
    }
  }

  private flushLivePcmQueue(forceTurnEnd: boolean): void {
    if (this.livePcmFlushTimer !== null) {
      clearTimeout(this.livePcmFlushTimer);
      this.livePcmFlushTimer = null;
    }
    if (!this.outputCtx || !this.outputAnalyser || this.livePcmQueueSamples === 0) {
      return;
    }

    // Concatenate queued PCM frames into ONE smooth continuous AudioBuffer
    const totalSamples = this.livePcmQueueSamples;
    const merged = new Float32Array(totalSamples);
    let offset = 0;
    for (const chunk of this.livePcmQueue) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }
    this.livePcmQueue = [];
    this.livePcmQueueSamples = 0;

    const now = this.outputCtx.currentTime;
    const hadUnderrunOrStart = !this.livePcmContinuousStream || this.nextStartTime <= now + 0.004;
    if (hadUnderrunOrStart) {
      // Gentle 2.5ms raised fade-in ONLY after silence/underrun to prevent hardware DAC clicks
      const fadeSamples = Math.min(60, Math.floor(merged.length / 4));
      for (let i = 0; i < fadeSamples; i++) {
        const gain = 0.5 * (1 - Math.cos((Math.PI * i) / fadeSamples));
        merged[i] *= gain;
      }
      const leadSec = isMobileDevice() ? 0.11 : 0.055;
      this.nextStartTime = now + leadSec;
    }

    if (forceTurnEnd) {
      // Tiny 2ms tail fade-out on final sample of the turn so the last consonant never clicks
      const tailFade = Math.min(48, Math.floor(merged.length / 4));
      for (let i = 0; i < tailFade; i++) {
        const idx = merged.length - 1 - i;
        const gain = 0.5 * (1 - Math.cos((Math.PI * i) / tailFade));
        merged[idx] *= gain;
      }
    }

    const audioBuf = this.outputCtx.createBuffer(1, merged.length, 24000);
    audioBuf.copyToChannel(merged, 0);

    const liveRate = HerbaVoiceEngine.LIVE_PCM_PLAYBACK_RATE;
    const src = this.outputCtx.createBufferSource();
    src.buffer = audioBuf;
    src.playbackRate.value = liveRate;
    src.connect(this.liveRobotChain ? this.liveRobotChain.input : this.outputAnalyser);

    src.start(this.nextStartTime);
    this.nextStartTime += audioBuf.duration / liveRate;
    this.livePcmContinuousStream = !forceTurnEnd;

    this.activeSources.push(src);
    src.onended = () => {
      this.activeSources = this.activeSources.filter((s) => s !== src);
      if (this.activeSources.length === 0 && this.livePcmQueueSamples === 0) {
        this.livePcmContinuousStream = false;
        this.audioLevelRef.current = 0;
        this.lastOutputEndedAt = Date.now();
        if (this.liveModeActive) {
          this.callbacks.onStateChange(this.isMicMuted ? 'muted' : 'listening', 'Live Voice');
        }
      }
    };
  }

  private clearAudioQueue(): void {
    if (this.livePcmFlushTimer !== null) {
      clearTimeout(this.livePcmFlushTimer);
      this.livePcmFlushTimer = null;
    }
    this.livePcmQueue = [];
    this.livePcmQueueSamples = 0;
    this.livePcmContinuousStream = false;
    for (const s of this.activeSources) {
      try {
        s.onended = null;
        s.stop();
      } catch {
        // ignore already stopped
      }
    }
    this.activeSources = [];
    this.nextStartTime = 0;
  }

  private startWebSpeechRecognition(speechLanguage = 'ta-IN'): boolean {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: ((e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
        onerror: ((e: { error: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: ((e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
        onerror: ((e: { error: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      this.callbacks.onError('Speech recognition is not supported in this browser. Type your message below.');
      this.callbacks.onStateChange('idle');
      return false;
    }

    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = this.kidModeActive;
    rec.lang = speechLanguage && speechLanguage !== 'auto' ? speechLanguage : 'ta-IN';

    let fatalError = false;
    let rapidRestarts = 0;
    let lastStartAt = Date.now();
    let kidPendingTranscript = '';
    let lastProcessedFinalIdx = -1;

    const FATAL_ERRORS = new Set([
      'not-allowed',
      'service-not-allowed',
      'audio-capture',
      'language-not-supported',
    ]);

    const dispatchFallbackUtterance = (rawText: string) => {
      const cleaned = rawText.trim();
      if (!cleaned) return;
      if (this.isLikelySelfEcho(cleaned)) return;
      const norm = normalizeForEchoMatch(cleaned);
      if (!norm) return;
      const nowMs = Date.now();
      const isRecentDuplicate =
        nowMs - this.lastDispatchedUserAt < 3500 &&
        (norm === this.lastDispatchedUserNorm ||
          (norm.length >= 6 &&
            this.lastDispatchedUserNorm.length >= 6 &&
            (norm.includes(this.lastDispatchedUserNorm) ||
              this.lastDispatchedUserNorm.includes(norm))));
      if (isRecentDuplicate) return;
      this.lastDispatchedUserNorm = norm;
      this.lastDispatchedUserAt = nowMs;
      this.callbacks.onFallbackUserUtterance(cleaned);
    };

    const flushKidSpeech = () => {
      if (this.kidSilenceTimer !== null) {
        clearTimeout(this.kidSilenceTimer);
        this.kidSilenceTimer = null;
      }
      const cleaned = kidPendingTranscript.trim();
      kidPendingTranscript = '';
      if (!cleaned) return;
      dispatchFallbackUtterance(cleaned);
    };

    rec.onresult = (event) => {
      rapidRestarts = 0;
      if (this.isMicMuted) return;
      // Universal anti-echo guard in ALL modes: never accept speech picked up while Anbu is speaking
      // or during the 700ms post-speech speaker/room reverb tail.
      const inTail = this.lastOutputEndedAt > 0 && Date.now() - this.lastOutputEndedAt < 700;
      if (
        this.ttsPlaybackActive ||
        this.activeTtsAudio !== null ||
        this.activeSources.length > 0 ||
        inTail
      ) {
        return;
      }
      const lastIdx = event.results.length - 1;
      const last = event.results[lastIdx];
      if (!last) return;
      const transcript = last[0]?.transcript?.trim() || '';
      if (!transcript) return;

      if (this.kidModeActive) {
        kidPendingTranscript = transcript;
        if (this.kidSilenceTimer !== null) {
          clearTimeout(this.kidSilenceTimer);
        }
        if (last.isFinal) {
          lastProcessedFinalIdx = lastIdx;
          flushKidSpeech();
        } else {
          // Snappy 800ms end-of-speech timeout for young kids so they never wait long
          this.kidSilenceTimer = window.setTimeout(() => {
            flushKidSpeech();
          }, 800);
        }
        return;
      }

      if (last.isFinal) {
        if (lastIdx === lastProcessedFinalIdx) return;
        lastProcessedFinalIdx = lastIdx;
        dispatchFallbackUtterance(transcript);
      }
    };
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;

      if (FATAL_ERRORS.has(e.error)) {
        fatalError = true;
        if (this.recognition === rec) {
          this.recognition = null;
        }
        try {
          rec.stop();
        } catch {
          // ignore
        }
        const friendly =
          e.error === 'not-allowed' || e.error === 'service-not-allowed'
            ? 'Microphone permission was denied by your browser. Click the lock or microphone icon in the address bar to allow microphone access, then click Start Voice again.'
            : e.error === 'audio-capture'
            ? 'No working microphone was found. Check your audio input and click Start Voice again.'
            : `Voice recognition stopped (${e.error}).`;
        this.callbacks.onError(friendly);
        this.callbacks.onStateChange('idle');
        return;
      }

      rapidRestarts++;
      if (rapidRestarts >= 2) {
        fatalError = true;
        if (this.recognition === rec) {
          this.recognition = null;
        }
        this.callbacks.onError(`Voice recognition paused (${e.error}). Tap Start Voice to retry.`);
        this.callbacks.onStateChange('idle');
      }
    };
    rec.onend = () => {
      if (fatalError || this.recognition !== rec || this.isMicMuted || this.recognitionPausedForTts) {
        return;
      }
      const elapsed = Date.now() - lastStartAt;
      if (elapsed < 900) {
        rapidRestarts++;
        if (rapidRestarts >= 3) {
          this.recognition = null;
          this.callbacks.onStateChange('idle');
          return;
        }
      } else {
        rapidRestarts = 0;
      }
      window.setTimeout(() => {
        if (fatalError || this.recognition !== rec || this.isMicMuted || this.recognitionPausedForTts) {
          return;
        }
        lastStartAt = Date.now();
        try {
          rec.start();
        } catch {
          // ignore restart collision
        }
      }, 250);
    };
    this.recognition = rec;
    try {
      rec.start();
      this.callbacks.onStateChange('listening', 'Voice Mode');
      return true;
    } catch {
      this.recognition = null;
      this.callbacks.onError('Could not start microphone listening.');
      this.callbacks.onStateChange('idle');
      return false;
    }
  }

  /** Split text strictly on complete sentence/clause boundaries so Herba never cuts off mid-sentence */
  private splitIntoSpeechChunks(text: string, maxChunkChars = HerbaVoiceEngine.SPEECH_CHUNK_CHARS): string[] {
    const normalized = text.trim();
    if (!normalized) return [];
    if (normalized.length <= maxChunkChars) return [normalized];

    const rawSentences = normalized.match(/[^.!?\n\u0964]+(?:[.!?\n\u0964]+|$)/g) || [normalized];
    const chunks: string[] = [];
    let current = '';

    const pushLongSentence = (sentence: string) => {
      let remaining = sentence.trim();
      while (remaining.length > maxChunkChars) {
        const slice = remaining.slice(0, maxChunkChars);
        const breakIdx = Math.max(
          slice.lastIndexOf('; '),
          slice.lastIndexOf(', '),
          slice.lastIndexOf(' — '),
          slice.lastIndexOf(' ')
        );
        const cut = breakIdx > Math.floor(maxChunkChars * 0.45) ? breakIdx + 1 : maxChunkChars;
        chunks.push(remaining.slice(0, cut).trim());
        remaining = remaining.slice(cut).trim();
      }
      if (remaining) current = remaining;
    };

    for (const sentence of rawSentences) {
      const s = sentence.trim();
      if (!s) continue;
      if (!current) {
        if (s.length <= maxChunkChars) {
          current = s;
        } else {
          pushLongSentence(s);
        }
      } else if (current.length + 1 + s.length <= maxChunkChars) {
        current = `${current} ${s}`;
      } else {
        chunks.push(current);
        current = '';
        if (s.length <= maxChunkChars) {
          current = s;
        } else {
          pushLongSentence(s);
        }
      }
    }
    if (current) chunks.push(current);

    return chunks.slice(0, HerbaVoiceEngine.MAX_SPEECH_CHUNKS);
  }

  private async fetchNeuralTtsAudio(
    chunkText: string,
    voiceName: string,
    language: string,
    token: number,
    extra?: { singing?: boolean; vibe?: SongVibe; kidMode?: boolean }
  ): Promise<string | null> {
    if (Date.now() < this.neuralTtsCooldownUntil) {
      return null;
    }
    const maxAttempts = 2;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (this.speakToken !== token || this.isSpeakerMuted) return null;
      const controller = new AbortController();
      this.activeTtsFetchAbort = controller;
      const timeoutId = window.setTimeout(() => controller.abort(), HerbaVoiceEngine.TTS_FETCH_TIMEOUT_MS);

      try {
        const res = await authFetch('/api/sivam/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: chunkText,
            voiceName,
            language,
            ...(extra?.singing ? { singing: true, vibe: extra.vibe || 'romantic' } : {}),
            ...(extra?.kidMode ? { kidMode: true } : {}),
          }),
          signal: controller.signal,
        });
        if (this.speakToken !== token) return null;
        if (res.ok) {
          const data = (await res.json()) as { audioBase64?: string };
          if (data.audioBase64) return data.audioBase64;
        } else {
          // Fast-fail immediately on 429 rate-limit or 401/403 auth errors (never stall retrying!)
          if (res.status === 429) {
            this.neuralTtsCooldownUntil = Date.now() + 60_000;
            return null;
          }
          if (res.status === 401 || res.status === 403 || res.status === 400) {
            return null;
          }
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          if (this.speakToken !== token) return null;
        } else {
          console.warn(`[HerbaVoice] Neural TTS attempt ${attempt + 1} error:`, err);
        }
      } finally {
        clearTimeout(timeoutId);
        if (this.activeTtsFetchAbort === controller) {
          this.activeTtsFetchAbort = null;
        }
      }

      if (attempt < maxAttempts - 1 && this.speakToken === token && !this.isSpeakerMuted) {
        await new Promise((r) => window.setTimeout(r, 200));
      }
    }
    return null;
  }

  /**
   * Low-latency streaming Neural TTS (/api/sivam/tts-stream):
   * Plays raw 24kHz PCM16 chunks gaplessly as they stream in (~400-700ms first-word audio)
   * with live 60fps AnalyserNode lip-sync and zero voice/pitch drift.
   */
  private async streamAndPlayNeuralTts(
    text: string,
    voiceName: string,
    language: string,
    token: number,
    speakingDetail?: string
  ): Promise<boolean> {
    if (Date.now() < this.neuralTtsCooldownUntil || this.speakToken !== token || this.isSpeakerMuted) {
      return false;
    }

    this.unlockAudio();
    const ctx = this.ttsCtx;
    if (!ctx) return false;
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
    } catch {
      return false;
    }
    if (ctx.state !== 'running') return false;

    const controller = new AbortController();
    this.activeTtsFetchAbort = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), HerbaVoiceEngine.TTS_FETCH_TIMEOUT_MS);

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    const gainNode = ctx.createGain();
    gainNode.gain.value = this.isSpeakerMuted ? 0 : 1;
    analyser.connect(gainNode);
    gainNode.connect(ctx.destination);
    const isRobotVoice = String(voiceName || '').trim().toLowerCase() === 'robot';
    const robotChain = isRobotVoice ? this.createRobotEffectChain(ctx, analyser) : null;

    const scheduledSources: AudioBufferSourceNode[] = [];
    let nextPlayTime = 0;
    let startedAnyAudio = false;
    let stopped = false;
    let streamFinished = false;
    let resolvePlaybackDone: (() => void) | null = null;
    const playbackDonePromise = new Promise<void>((resolve) => {
      resolvePlaybackDone = resolve;
    });

    const dataBuf = new Uint8Array(256);
    const tickAnalyser = () => {
      if (stopped) return;
      if (scheduledSources.length > 0 && !this.isSpeakerMuted) {
        analyser.getByteTimeDomainData(dataBuf);
        let sumSq = 0;
        for (let i = 0; i < dataBuf.length; i++) {
          const v = (dataBuf[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.sqrt(sumSq / dataBuf.length);
        this.audioLevelRef.current = rms < 0.015 ? 0 : Math.min(1, Math.pow(rms * 4.5, 0.85));
      } else {
        this.audioLevelRef.current = 0;
      }
      this.synthEnvelopeRaf = requestAnimationFrame(tickAnalyser);
    };

    const cleanup = () => {
      if (stopped) return;
      stopped = true;
      clearTimeout(timeoutId);
      if (this.activeTtsFetchAbort === controller) {
        this.activeTtsFetchAbort = null;
      }
      if (this.synthEnvelopeRaf !== null) {
        cancelAnimationFrame(this.synthEnvelopeRaf);
        this.synthEnvelopeRaf = null;
      }
      for (const s of scheduledSources) {
        try {
          s.onended = null;
          s.stop();
        } catch {
          // ignore
        }
      }
      scheduledSources.length = 0;
      robotChain?.dispose();
      this.audioLevelRef.current = 0;
      if (this.cancelCurrentPlayback === cancelAndAbort) {
        this.cancelCurrentPlayback = null;
      }
      resolvePlaybackDone?.();
    };

    const cancelAndAbort = () => {
      try {
        controller.abort();
      } catch {
        // ignore
      }
      cleanup();
    };

    this.cancelCurrentPlayback = cancelAndAbort;

    try {
      const res = await authFetch('/api/sivam/tts-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voiceName, language }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        if (res.status === 429) {
          this.neuralTtsCooldownUntil = Date.now() + 60_000;
        }
        cleanup();
        return false;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let lineBuf = '';

      const scheduleChunk = (base64Pcm: string) => {
        if (stopped || this.speakToken !== token || this.isSpeakerMuted) return;
        const floats = pcm16Base64ToFloat32(base64Pcm);
        if (floats.length === 0) return;
        const buf = ctx.createBuffer(1, floats.length, 24000);
        buf.copyToChannel(floats, 0);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = 1.0;
        src.connect(robotChain ? robotChain.input : analyser);

        const now = ctx.currentTime;
        if (nextPlayTime < now + 0.015) {
          nextPlayTime = now + 0.02;
        }
        src.start(nextPlayTime);
        nextPlayTime += buf.duration;
        scheduledSources.push(src);

        if (!startedAnyAudio) {
          startedAnyAudio = true;
          this.callbacks.onStateChange('speaking', speakingDetail);
          this.synthEnvelopeRaf = requestAnimationFrame(tickAnalyser);
        }

        src.onended = () => {
          const idx = scheduledSources.indexOf(src);
          if (idx >= 0) scheduledSources.splice(idx, 1);
          if (streamFinished && scheduledSources.length === 0) {
            cleanup();
          }
        };
      };

      while (true) {
        const { done, value } = await reader.read();
        if (stopped || this.speakToken !== token || this.isSpeakerMuted) {
          try {
            await reader.cancel();
          } catch {
            // ignore
          }
          cleanup();
          return startedAnyAudio;
        }
        if (done) break;
        lineBuf += decoder.decode(value, { stream: true });
        let nlIdx = lineBuf.indexOf('\n');
        while (nlIdx >= 0) {
          const line = lineBuf.slice(0, nlIdx).trim();
          lineBuf = lineBuf.slice(nlIdx + 1);
          if (line) {
            try {
              const parsed = JSON.parse(line) as { audio?: string };
              if (parsed.audio) scheduleChunk(parsed.audio);
            } catch {
              // ignore malformed partial line
            }
          }
          nlIdx = lineBuf.indexOf('\n');
        }
      }

      if (lineBuf.trim()) {
        try {
          const parsed = JSON.parse(lineBuf.trim()) as { audio?: string };
          if (parsed.audio) scheduleChunk(parsed.audio);
        } catch {
          // ignore
        }
      }

      streamFinished = true;
      if (!startedAnyAudio) {
        cleanup();
        return false;
      }
      if (scheduledSources.length > 0) {
        await playbackDonePromise;
      } else {
        cleanup();
      }
      return true;
    } catch {
      cleanup();
      return startedAnyAudio;
    }
  }

  private activeVoiceRate = HerbaVoiceEngine.BASE_SPEECH_SPEED;
  private activeVoicePitch = 1.0;

  private computeEffectiveRate(requestedRate?: number): number {
    const base =
      typeof requestedRate === 'number' && Number.isFinite(requestedRate) ? requestedRate : 1.0;
    return Math.max(0.85, Math.min(1.45, base * HerbaVoiceEngine.BASE_SPEECH_SPEED));
  }

  /**
   * Hard-silence any active Gemini Live audio stream before TTS/song playback begins
   * so two voices can NEVER overlap on the speaker.
   */
  private silenceLiveForTts(): void {
    if (this.liveModeActive) {
      this.ignoreLiveAudioUntilNextTurn = true;
      this.interruptedAt = Date.now();
      this.outputTranscriptBuffer = '';
      if (this.outputGain && this.outputCtx) {
        this.outputGain.gain.cancelScheduledValues(this.outputCtx.currentTime);
        this.outputGain.gain.setValueAtTime(0, this.outputCtx.currentTime);
      }
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(JSON.stringify({ type: 'interrupt' }));
        } catch {
          // ignore
        }
      }
    } else {
      setBrowserAudioSessionType('playback');
    }
  }

  /**
   * Speak text seamlessly using pipelined Gemini 3.8 Neural TTS (/api/herba/tts)
   * with full timeout/cancel watchdogs so playback can never freeze.
   */
  public async speakText(
    text: string,
    voiceName = 'Puck',
    language = 'auto',
    opts?: { rate?: number; pitch?: number; kidMode?: boolean }
  ): Promise<void> {
    this.activeVoiceRate = this.computeEffectiveRate(opts?.rate);
    this.activeVoicePitch =
      typeof opts?.pitch === 'number' && Number.isFinite(opts.pitch)
        ? Math.max(0.8, Math.min(1.25, opts.pitch))
        : 1.0;
    const cleanSpeech = text
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[*_~`#]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanSpeech || this.isSpeakerMuted) return;

    // Prevent overlap with any active Live voice turn
    this.silenceLiveForTts();
    this.stopPlaybackOnly();
    const token = ++this.speakToken;
    this.ttsPlaybackActive = true;
    this.recordAssistantSpeech(cleanSpeech);

    // Pause browser speech recognition while Herba speaks so the mic doesn't echo Herba's own voice
    const hadRec = this.recognition as { stop?: () => void; start?: () => void } | null;
    if (hadRec) {
      this.recognitionPausedForTts = true;
      try {
        hadRec.stop?.();
      } catch {
        // ignore
      }
    }

    const resumeRecognitionIfNeeded = () => {
      if (this.recognitionPausedForTts) {
        this.recognitionPausedForTts = false;
        const activeRec = this.recognition as { start?: () => void } | null;
        if (activeRec && !this.isMicMuted) {
          // Wait 700ms so speaker/room reverb decays completely before re-opening browser speech mic
          window.setTimeout(() => {
            if (!this.recognitionPausedForTts && this.recognition === activeRec && !this.isMicMuted) {
              try {
                activeRec.start?.();
              } catch {
                // ignore restart collision
              }
            }
          }, 700);
        }
      }
    };

    try {
      // Keep entire replies intact in a single continuous TTS stream/request for constant voice & tone
      const chunks = this.splitIntoSpeechChunks(cleanSpeech, HerbaVoiceEngine.SPEECH_CHUNK_CHARS);
      if (chunks.length === 0) return;

      // 1. Desktop low-latency streaming Neural TTS (starts speaking in ~400-700ms with 60fps AnalyserNode lip-sync)
      if (!isMobileDevice() && chunks.length === 1 && Date.now() >= this.neuralTtsCooldownUntil) {
        const streamedOk = await this.streamAndPlayNeuralTts(chunks[0], voiceName, language, token);
        if (streamedOk) {
          if (this.speakToken === token) {
            this.callbacks.onStateChange(
              this.isVoiceRunning() ? (this.isMicMuted ? 'muted' : 'listening') : 'idle'
            );
          }
          return;
        }
        if (this.speakToken !== token || this.isSpeakerMuted) return;
      }

      const isKidTts = Boolean(opts?.kidMode);
      let usedNeuralTts = false;
      let nextAudioPromise: Promise<string | null> | null = this.fetchNeuralTtsAudio(
        chunks[0],
        voiceName,
        language,
        token,
        isKidTts ? { kidMode: true } : undefined
      );

      for (let i = 0; i < chunks.length; i++) {
        if (this.speakToken !== token || this.isSpeakerMuted) return;

        const audioBase64 = nextAudioPromise ? await nextAudioPromise : null;
        if (this.speakToken !== token || this.isSpeakerMuted) return;

        nextAudioPromise =
          i + 1 < chunks.length
            ? this.fetchNeuralTtsAudio(
                chunks[i + 1],
                voiceName,
                language,
                token,
                isKidTts ? { kidMode: true } : undefined
              )
            : null;

        if (audioBase64) {
          usedNeuralTts = true;
          const hasMoreChunks = i + 1 < chunks.length;
          try {
            await this.playWavWithAnalyser(
              audioBase64,
              !hasMoreChunks,
              token,
              undefined,
              voiceName
            );
          } catch {
            if (this.speakToken === token && !this.isSpeakerMuted) {
              await this.speakWithBrowserSynthesis(
                chunks.slice(i).join(' '),
                language,
                token,
                undefined,
                voiceName
              );
            }
            return;
          }
        } else if (!usedNeuralTts) {
          break;
        } else {
          // Never switch voice engines mid-reply if chunk 0 already spoke via Neural TTS
          break;
        }
      }

      if (usedNeuralTts) {
        if (this.speakToken === token) {
          this.callbacks.onStateChange(
            this.isVoiceRunning() ? (this.isMicMuted ? 'muted' : 'listening') : 'idle'
          );
        }
        return;
      }

      if (this.speakToken !== token || this.isSpeakerMuted) return;
      await this.speakWithBrowserSynthesis(cleanSpeech, language, token, undefined, voiceName);
    } finally {
      if (this.speakToken === token) {
        this.ttsPlaybackActive = false;
        this.lastOutputEndedAt = Date.now();
        this.callbacks.onStateChange(
          this.isVoiceRunning() ? (this.isMicMuted ? 'muted' : 'listening') : 'idle'
        );
      }
      resumeRecognitionIfNeeded();
    }
  }

  /**
   * Sing or recite a song/rhyme aloud using ONLY Anbu's single consistent voice (no competing synth/second audio track).
   * Returns true if finished naturally, or false if stopped/interrupted.
   */
  public async speakSong(params: {
    intro?: string;
    lyrics: string;
    voiceName?: string;
    language?: string;
    vibe?: SongVibe;
    bpm?: number;
    rate?: number;
    kidMode?: boolean;
    onVocalStart?: () => void;
  }): Promise<boolean> {
    const {
      intro = '',
      lyrics,
      voiceName = 'Puck',
      language = 'ta-IN',
      vibe = 'romantic',
      bpm,
      rate = 1.0,
      kidMode = false,
      onVocalStart,
    } = params;
    const cleanLyrics = String(lyrics || '')
      .replace(/[*_`#]+/g, ' ')
      .replace(/[♪♫🎵🎶]+/g, ' ')
      .split('\n')
      .map((line) => line.replace(/[ \t]+/g, ' ').trim())
      .filter(Boolean)
      .join('\n')
      .trim();
    if (!cleanLyrics || this.isSpeakerMuted) return false;

    this.activeVoiceRate = this.computeEffectiveRate(rate);
    this.activeVoicePitch = 1.0;

    this.silenceLiveForTts();
    this.stopPlaybackOnly();
    const token = ++this.speakToken;
    this.ttsPlaybackActive = true;

    const hadRec = this.recognition as { stop?: () => void; start?: () => void } | null;
    if (hadRec) {
      this.recognitionPausedForTts = true;
      try {
        hadRec.stop?.();
      } catch {
        // ignore
      }
    }

    const resumeRecognitionIfNeeded = () => {
      if (this.recognitionPausedForTts) {
        this.recognitionPausedForTts = false;
        const activeRec = this.recognition as { start?: () => void } | null;
        if (activeRec && !this.isMicMuted) {
          window.setTimeout(() => {
            if (!this.recognitionPausedForTts && this.recognition === activeRec && !this.isMicMuted) {
              try {
                activeRec.start?.();
              } catch {
                // ignore
              }
            }
          }, 180);
        }
      }
    };

    try {
      // Synthesize intro + lyrics inside ONE single consistent Anbu voice request (zero voice switch, zero dual audio)
      const cleanIntro = intro.replace(/[*_~`#♪♫🎵🎶]+/g, ' ').replace(/\s+/g, ' ').trim();
      const combinedText = cleanIntro ? `${cleanIntro}\n${cleanLyrics}` : cleanLyrics;
      const songAudio = await this.fetchNeuralTtsAudio(combinedText, voiceName, language, token, {
        singing: true,
        vibe,
        kidMode,
      });
      if (this.speakToken !== token || this.isSpeakerMuted) return false;

      if (!this.isSpeakerMuted) {
        this.songAccompaniment.start(vibe, bpm);
      }
      onVocalStart?.();

      if (songAudio) {
        try {
          await this.playWavWithAnalyser(
            songAudio,
            true,
            token,
            'Singing for you...',
            voiceName
          );
        } catch {
          if (this.speakToken === token && !this.isSpeakerMuted) {
            await this.speakWithBrowserSynthesis(
              combinedText,
              language,
              token,
              'Singing for you...',
              voiceName
            );
          }
        }
      } else {
        await this.speakWithBrowserSynthesis(
          combinedText,
          language,
          token,
          'Singing for you...',
          voiceName
        );
      }

      return this.speakToken === token;
    } finally {
      this.songAccompaniment.stop(true);
      if (this.speakToken === token) {
        this.ttsPlaybackActive = false;
        this.lastOutputEndedAt = Date.now();
        this.callbacks.onStateChange(
          this.isVoiceRunning() ? (this.isMicMuted ? 'muted' : 'listening') : 'idle'
        );
      }
      resumeRecognitionIfNeeded();
    }
  }

  /**
   * Speak a single 45-60s Lecture Time chapter cleanly on demand:
   * - Synthesizes ONLY this chapter (max 1 Neural TTS call, never pre-spending credits on later chapters)
   * - Falls back seamlessly to browser speech if Neural TTS hits a transient or quota limit
   * - Returns true if the chapter completed naturally, or false if paused/stopped/interrupted
   */
  public async speakLectureSegment(
    text: string,
    options: { voiceName?: string; language?: string } = {}
  ): Promise<boolean> {
    const cleanSpeech = text
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[*_~`#]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanSpeech) return true;

    this.activeVoiceRate = this.computeEffectiveRate(1.0);
    this.activeVoicePitch = 1.0;
    this.silenceLiveForTts();
    this.stopPlaybackOnly();
    const token = ++this.speakToken;
    this.ttsPlaybackActive = true;

    if (this.isSpeakerMuted) {
      // Visual-reading pace if speaker output is muted: hold briefly then allow manual navigation
      this.callbacks.onStateChange('idle', 'Lecture · Muted');
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(() => {
          if (this.cancelCurrentPlayback === done) this.cancelCurrentPlayback = null;
          resolve();
        }, 12_000);
        const done = () => {
          clearTimeout(timer);
          if (this.cancelCurrentPlayback === done) this.cancelCurrentPlayback = null;
          resolve();
        };
        this.cancelCurrentPlayback = done;
      });
      return this.speakToken === token;
    }

    const voiceName = options.voiceName || 'Puck';
    const language = options.language || 'auto';

    try {
      // Single Neural TTS call for the whole 45-55s chapter (~650-900 chars fits cleanly in 1 request!)
      const audioBase64 = await this.fetchNeuralTtsAudio(cleanSpeech, voiceName, language, token);
      if (this.speakToken !== token || this.isSpeakerMuted) return false;

      if (audioBase64) {
        try {
          await this.playWavWithAnalyser(
            audioBase64,
            false,
            token,
            'Lecture Time',
            voiceName
          );
          return this.speakToken === token && !this.isSpeakerMuted;
        } catch {
          if (this.speakToken !== token || this.isSpeakerMuted) return false;
        }
      }

      // Fallback seamlessly to browser synthesis if Neural TTS had a transient hiccup
      await this.speakWithBrowserSynthesis(
        cleanSpeech,
        language,
        token,
        'Lecture Time',
        voiceName
      );
      return this.speakToken === token && !this.isSpeakerMuted;
    } finally {
      if (this.speakToken === token) {
        this.ttsPlaybackActive = false;
        this.lastOutputEndedAt = Date.now();
        this.callbacks.onStateChange(
          this.isVoiceRunning() ? (this.isMicMuted ? 'muted' : 'listening') : 'idle'
        );
      }
    }
  }

  /**
   * Studio-clean friendly companion robot DSP chain (crisp metallic comb resonator +
   * subtle 54Hz synth ring modulation mixed with dry vocal clarity so every word in
   * English & Tamil stays 100% intelligible).
   */
  private createRobotEffectChain(
    ctx: AudioContext,
    destination: AudioNode
  ): { input: AudioNode; dispose: () => void } {
    const input = ctx.createGain();
    input.gain.value = 1.0;

    // 1. Crisp dry vocal core (high-pass slightly so low rumble stays tight)
    const dryHp = ctx.createBiquadFilter();
    dryHp.type = 'highpass';
    dryHp.frequency.value = 165;
    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.62;
    input.connect(dryHp);
    dryHp.connect(dryGain);
    dryGain.connect(destination);

    // 2. Short metallic comb-resonator (~7.1ms delay -> ~141Hz friendly bot sheen)
    const combDelay = ctx.createDelay(0.05);
    combDelay.delayTime.value = 0.0071;
    const combFeedback = ctx.createGain();
    combFeedback.gain.value = 0.46;
    const combBp = ctx.createBiquadFilter();
    combBp.type = 'bandpass';
    combBp.frequency.value = 1550;
    combBp.Q.value = 0.85;
    const combWet = ctx.createGain();
    combWet.gain.value = 0.52;

    input.connect(combDelay);
    combDelay.connect(combFeedback);
    combFeedback.connect(combDelay);
    combDelay.connect(combBp);
    combBp.connect(combWet);
    combWet.connect(destination);

    // 3. Subtle 54Hz synth ring-modulator sheen
    const ringModGain = ctx.createGain();
    ringModGain.gain.value = 0.0;
    const ringOsc = ctx.createOscillator();
    ringOsc.type = 'sine';
    ringOsc.frequency.value = 54;
    const ringDepth = ctx.createGain();
    ringDepth.gain.value = 0.24;
    const ringOut = ctx.createGain();
    ringOut.gain.value = 0.22;

    ringOsc.connect(ringDepth);
    ringDepth.connect(ringModGain.gain);
    input.connect(ringModGain);
    ringModGain.connect(ringOut);
    ringOut.connect(destination);
    ringOsc.start();

    let disposed = false;
    const dispose = () => {
      if (disposed) return;
      disposed = true;
      try {
        ringOsc.stop();
      } catch {
        // ignore
      }
      try {
        input.disconnect();
        dryHp.disconnect();
        dryGain.disconnect();
        combDelay.disconnect();
        combFeedback.disconnect();
        combBp.disconnect();
        combWet.disconnect();
        ringOsc.disconnect();
        ringDepth.disconnect();
        ringModGain.disconnect();
        ringOut.disconnect();
      } catch {
        // ignore
      }
    };

    return { input, dispose };
  }

  private async playWavWithAnalyser(
    base64Wav: string,
    resetStateOnEnd = true,
    token = this.speakToken,
    speakingDetail?: string,
    voiceName = 'Puck'
  ): Promise<void> {
    if (this.speakToken !== token || this.isSpeakerMuted) return;

    const bin = atob(base64Wav);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

    this.unlockAudio();

    const isRobotVoice = String(voiceName || '').trim().toLowerCase() === 'robot';

    // Prefer direct <audio playsinline> playback for human voices (preservesPitch=true + mobile loudspeaker);
    // for Robot voice, route through Web Audio so our real-time metallic synth-bot DSP applies!
    if (!isRobotVoice) {
      try {
        await this.playWavViaSpeakerElement(bytes, resetStateOnEnd, token, speakingDetail);
        return;
      } catch (err) {
        if (this.speakToken !== token || this.isSpeakerMuted) return;
        console.warn('[HerbaVoice] <audio playsinline> playback fallback to Web Audio:', err);
      }
    }

    const ctx = this.ttsCtx;
    if (ctx) {
      try {
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
      } catch {
        // ignore
      }
    }

    if (ctx && ctx.state === 'running') {
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      const buffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
      if (this.speakToken !== token || this.isSpeakerMuted) return;

      const robotChain = isRobotVoice ? this.createRobotEffectChain(ctx, analyser) : null;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = 1.0;
      src.connect(robotChain ? robotChain.input : analyser);
      analyser.connect(ctx.destination);

      this.activeSources.push(src);
      const dataBuf = new Uint8Array(256);
      let stopped = false;

      const loop = () => {
        if (stopped) return;
        analyser.getByteTimeDomainData(dataBuf);
        let sumSq = 0;
        for (let i = 0; i < dataBuf.length; i++) {
          const v = (dataBuf[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.sqrt(sumSq / dataBuf.length);
        this.audioLevelRef.current = rms < 0.015 ? 0 : Math.min(1, Math.pow(rms * 4.6, 0.85));
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);

      await new Promise<void>((resolve) => {
        let done = false;
        const effectiveDurationMs = Math.ceil((buffer.duration / Math.max(0.5, this.activeVoiceRate)) * 1000);
        const safetyMs = Math.max(4000, effectiveDurationMs + 2500);
        const safetyTimer = window.setTimeout(() => finish(), safetyMs);

        const finish = () => {
          if (done) return;
          done = true;
          clearTimeout(safetyTimer);
          stopped = true;
          src.onended = null;
          try {
            src.stop();
          } catch {
            // ignore
          }
          robotChain?.dispose();
          this.activeSources = this.activeSources.filter((s) => s !== src);
          this.audioLevelRef.current = 0;
          if (this.cancelCurrentPlayback === finish) {
            this.cancelCurrentPlayback = null;
          }
          if (resetStateOnEnd && this.speakToken === token) {
            this.callbacks.onStateChange(
              this.isVoiceRunning() ? (this.isMicMuted ? 'muted' : 'listening') : 'idle'
            );
          }
          resolve();
        };

        this.cancelCurrentPlayback = finish;
        src.onended = finish;
        this.callbacks.onStateChange('speaking', speakingDetail);
        src.start(0);
      });
      return;
    }

    // Desktop fallback when AudioContext is suspended/unavailable
    await this.playWavViaSpeakerElement(bytes, resetStateOnEnd, token, speakingDetail);
  }

  /**
   * Direct <audio playsinline> WAV playback with 60fps real PCM16 lip-sync envelope synced to audio.currentTime.
   * Uses the OS media/loudspeaker pipeline on iPhone & Android so audio never routes to the earpiece.
   */
  private async playWavViaSpeakerElement(
    bytes: Uint8Array,
    resetStateOnEnd: boolean,
    token: number,
    speakingDetail?: string
  ): Promise<void> {
    if (this.speakToken !== token || this.isSpeakerMuted) return;

    const envelope = extractWavRmsEnvelope(bytes, 16);

    await new Promise<void>((resolve, reject) => {
      const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
        type: 'audio/wav',
      });
      const url = URL.createObjectURL(blob);
      const audio = this.ensureSpeakerAudioElement('tts') || new Audio();
      audio.pause();
      audio.srcObject = null;
      audio.src = url;
      audio.setAttribute('playsinline', '');
      (audio as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
      audio.volume = 1;
      audio.muted = this.isSpeakerMuted;
      const effectiveRate =
        Math.abs(this.activeVoiceRate - 1.0) < 0.03 ? 1.0 : this.activeVoiceRate;
      if (effectiveRate !== 1.0) {
        const pitchAudio = audio as HTMLAudioElement & {
          preservesPitch?: boolean;
          webkitPreservesPitch?: boolean;
          mozPreservesPitch?: boolean;
        };
        if ('preservesPitch' in pitchAudio) pitchAudio.preservesPitch = true;
        if ('webkitPreservesPitch' in pitchAudio) pitchAudio.webkitPreservesPitch = true;
        if ('mozPreservesPitch' in pitchAudio) pitchAudio.mozPreservesPitch = true;
      }
      audio.playbackRate = effectiveRate;
      void preferPrimarySpeakerSink(audio);
      this.activeTtsAudio = audio;

      let done = false;
      const safetyTimer = window.setTimeout(() => {
        cleanup();
        resolve();
      }, 90_000);

      // Frame-accurate 60fps rAF lip-sync loop driven strictly by audio.currentTime (zero fake sine wave when paused/buffering)
      const syncEnvelopeFrame = () => {
        if (done) return;
        if (
          envelope &&
          !audio.paused &&
          audio.readyState >= 2 &&
          Number.isFinite(audio.currentTime) &&
          audio.currentTime > 0
        ) {
          const idx = Math.min(
            envelope.samples.length - 1,
            Math.max(0, Math.floor(audio.currentTime / envelope.stepSec))
          );
          this.audioLevelRef.current = envelope.samples[idx] ?? 0;
        } else {
          this.audioLevelRef.current = 0;
        }
        this.synthEnvelopeRaf = requestAnimationFrame(syncEnvelopeFrame);
      };
      this.synthEnvelopeRaf = requestAnimationFrame(syncEnvelopeFrame);

      const cleanup = () => {
        if (done) return;
        done = true;
        clearTimeout(safetyTimer);
        if (this.synthEnvelopeRaf !== null) {
          cancelAnimationFrame(this.synthEnvelopeRaf);
          this.synthEnvelopeRaf = null;
        }
        if (this.synthEnvelopeTimer !== null) {
          clearInterval(this.synthEnvelopeTimer);
          this.synthEnvelopeTimer = null;
        }
        this.audioLevelRef.current = 0;
        audio.onplaying = null;
        audio.onended = null;
        audio.onerror = null;
        try {
          audio.pause();
        } catch {
          // ignore
        }
        if (this.activeTtsAudio === audio) this.activeTtsAudio = null;
        if (this.cancelCurrentPlayback === cancelAndResolve) {
          this.cancelCurrentPlayback = null;
        }
        URL.revokeObjectURL(url);
        if (resetStateOnEnd && this.speakToken === token) {
          this.callbacks.onStateChange(
            this.isVoiceRunning() ? (this.isMicMuted ? 'muted' : 'listening') : 'idle'
          );
        }
      };

      const cancelAndResolve = () => {
        cleanup();
        resolve();
      };

      this.cancelCurrentPlayback = cancelAndResolve;
      audio.onplaying = () => {
        if (!done && this.speakToken === token) {
          this.callbacks.onStateChange('speaking', speakingDetail);
        }
      };
      audio.onended = cancelAndResolve;
      audio.onerror = () => {
        cleanup();
        reject(new Error('HTMLAudioElement playback failed'));
      };
      audio.play().catch((err) => {
        cleanup();
        reject(err);
      });
    });
  }

  private async speakWithBrowserSynthesis(
    text: string,
    language = 'auto',
    token = this.speakToken,
    speakingDetail?: string,
    voiceName = 'Puck'
  ): Promise<void> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.callbacks.onStateChange(
        this.isVoiceRunning() ? (this.isMicMuted ? 'muted' : 'listening') : 'idle'
      );
      return;
    }

    window.speechSynthesis.cancel();
    const cleanedBrowserText = text.replace(/[♪♫🎵🎶]+/g, ' ').replace(/\s+/g, ' ').trim();
    const chunks = this.splitIntoSpeechChunks(cleanedBrowserText, 240);
    // Lock ONE single consistent browser fallback voice per gender so tone never jumps mid-conversation
    const isExplicitTamil = language === 'ta-IN' || language === 'ta';
    const targetLang = isExplicitTamil ? 'ta-IN' : language === 'en-US' ? 'en-US' : 'en-IN';
    const wantsFemale = /^(zephyr|kore|aoede|leda)$/i.test(String(voiceName || '').trim());
    const genderKey = wantsFemale ? 'female' : 'male';
    const voices = window.speechSynthesis.getVoices();
    const cachedVoice =
      this.lockedBrowserVoiceKey && this.lockedBrowserVoiceKey.startsWith(`${genderKey}|`)
        ? voices.find((v) => `${genderKey}|${v.voiceURI}|${v.lang}` === this.lockedBrowserVoiceKey)
        : undefined;
    const femaleHintRe =
      /female|woman|zira|samantha|victoria|karen|veena|heera|neerja|priya|lekha|aria|jenny|sara|sonia|natasha|tessa|fiona|moira|kathy|alice|google.*female|pallavi/i;
    const maleHintRe =
      /\bmale\b|man|david|mark|alex|daniel|rishi|prabhat|madhur|guy|ryan|christopher|george|james|thomas|valluvar/i;
    const langVoices = voices.filter((v) =>
      v.lang.toLowerCase().startsWith(targetLang.split('-')[0].toLowerCase())
    );
    const exactLangVoices = langVoices.filter(
      (v) => v.lang.toLowerCase() === targetLang.toLowerCase()
    );
    const pickByGender = (pool: SpeechSynthesisVoice[]) =>
      pool.find((v) => (wantsFemale ? femaleHintRe.test(v.name) : maleHintRe.test(v.name)));
    const matchedVoice =
      cachedVoice ||
      pickByGender(exactLangVoices) ||
      pickByGender(langVoices) ||
      pickByGender(voices) ||
      exactLangVoices[0] ||
      langVoices[0] ||
      voices[0];
    if (matchedVoice && !isExplicitTamil) {
      this.lockedBrowserVoiceKey = `${genderKey}|${matchedVoice.voiceURI}|${matchedVoice.lang}`;
    }

    let speakingNow = false;
    let sawBoundaryEvents = false;
    let boundaryEnergy = 0;
    let lastBoundaryAt = 0;
    let lastFrameAt = performance.now();

    // Sync lip movement cleanly to utterance onstart/onboundary/onend (closed mouth before start & after end)
    const tickBrowserLipSync = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameAt) / 1000));
      lastFrameAt = now;
      if (!speakingNow) {
        boundaryEnergy = 0;
        this.audioLevelRef.current = 0;
      } else if (sawBoundaryEvents) {
        // Decay smoothly toward 0 between word boundaries so lips close during pauses
        boundaryEnergy = Math.max(0, boundaryEnergy - dt * 3.6);
        const ageSec = (now - lastBoundaryAt) / 1000;
        const microSyll = ageSec < 0.28 ? 0.72 + 0.28 * Math.sin(ageSec * 28) : 0;
        this.audioLevelRef.current = Math.min(1, boundaryEnergy * microSyll);
      } else {
        // Fallback cadence for browsers without onboundary — only active strictly between onstart & onend
        const t = now / 1000;
        const phraseGate = Math.sin(t * 2.1) > -0.78 ? 1 : 0;
        const syll = 0.28 + 0.42 * Math.abs(Math.sin(t * 9.5)) + 0.22 * Math.abs(Math.sin(t * 15.2));
        this.audioLevelRef.current = phraseGate ? Math.min(0.88, syll) : 0;
      }
      this.synthEnvelopeRaf = requestAnimationFrame(tickBrowserLipSync);
    };
    this.synthEnvelopeRaf = requestAnimationFrame(tickBrowserLipSync);

    this.synthKeepAliveTimer = window.setInterval(() => {
      if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
        window.speechSynthesis.pause();
        window.speechSynthesis.resume();
      }
    }, 10_000);

    try {
      for (const chunk of chunks) {
        if (this.speakToken !== token || this.isSpeakerMuted) break;
        await new Promise<void>((resolve) => {
          let settled = false;
          const watchdogMs = Math.max(9000, chunk.length * 140);
          const watchdog = window.setTimeout(() => finish(), watchdogMs);

          const finish = () => {
            if (settled) return;
            settled = true;
            speakingNow = false;
            boundaryEnergy = 0;
            this.audioLevelRef.current = 0;
            clearTimeout(watchdog);
            if (this.cancelCurrentPlayback === finish) {
              this.cancelCurrentPlayback = null;
            }
            resolve();
          };

          this.cancelCurrentPlayback = finish;
          const utter = new SpeechSynthesisUtterance(chunk);
          utter.lang = matchedVoice?.lang || targetLang;
          if (matchedVoice) utter.voice = matchedVoice;
          const isRobotFallback = String(voiceName || '').trim().toLowerCase() === 'robot';
          utter.rate = Math.max(
            0.75,
            Math.min(1.35, (isExplicitTamil ? 0.96 : isRobotFallback ? 1.04 : 1.0) * this.activeVoiceRate)
          );
          utter.pitch = isRobotFallback ? 0.82 : 1.0;
          utter.onstart = () => {
            if (settled || this.speakToken !== token) return;
            speakingNow = true;
            boundaryEnergy = 0.72;
            lastBoundaryAt = performance.now();
            this.callbacks.onStateChange('speaking', speakingDetail);
          };
          utter.onboundary = (ev) => {
            if (settled || this.speakToken !== token) return;
            sawBoundaryEvents = true;
            speakingNow = true;
            const len = typeof ev.charLength === 'number' && ev.charLength > 0 ? ev.charLength : 4;
            boundaryEnergy = Math.min(0.95, 0.52 + Math.min(8, len) * 0.055);
            lastBoundaryAt = performance.now();
          };
          utter.onend = finish;
          utter.onerror = finish;
          window.speechSynthesis.speak(utter);
        });
      }
    } finally {
      speakingNow = false;
      if (this.synthEnvelopeRaf !== null) {
        cancelAnimationFrame(this.synthEnvelopeRaf);
        this.synthEnvelopeRaf = null;
      }
      if (this.synthEnvelopeTimer !== null) {
        clearInterval(this.synthEnvelopeTimer);
        this.synthEnvelopeTimer = null;
      }
      if (this.synthKeepAliveTimer !== null) {
        clearInterval(this.synthKeepAliveTimer);
        this.synthKeepAliveTimer = null;
      }
      this.audioLevelRef.current = 0;
      if (this.speakToken === token) {
        this.callbacks.onStateChange(
          this.isVoiceRunning() ? (this.isMicMuted ? 'muted' : 'listening') : 'idle'
        );
      }
    }
  }

  public stopPlaybackOnly(): void {
    this.speakToken++;
    this.ttsPlaybackActive = false;
    this.songAccompaniment.stop(true);
    if (this.activeTtsFetchAbort) {
      this.activeTtsFetchAbort.abort();
      this.activeTtsFetchAbort = null;
    }
    this.clearAudioQueue();
    if (this.cancelCurrentPlayback) {
      const cancel = this.cancelCurrentPlayback;
      this.cancelCurrentPlayback = null;
      cancel();
    }
    if (this.activeTtsAudio) {
      try {
        this.activeTtsAudio.pause();
      } catch {
        // ignore
      }
      this.activeTtsAudio = null;
    }
    if (this.synthEnvelopeRaf !== null) {
      cancelAnimationFrame(this.synthEnvelopeRaf);
      this.synthEnvelopeRaf = null;
    }
    if (this.synthEnvelopeTimer !== null) {
      clearInterval(this.synthEnvelopeTimer);
      this.synthEnvelopeTimer = null;
    }
    if (this.synthKeepAliveTimer !== null) {
      clearInterval(this.synthKeepAliveTimer);
      this.synthKeepAliveTimer = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.audioLevelRef.current = 0;
  }

  public interrupt(): void {
    this.liveModelTurnActive = false;
    if (this.liveModeActive) {
      this.ignoreLiveAudioUntilNextTurn = true;
      this.interruptedAt = Date.now();
      if (this.outputGain && this.outputCtx) {
        this.outputGain.gain.cancelScheduledValues(this.outputCtx.currentTime);
        this.outputGain.gain.setValueAtTime(0, this.outputCtx.currentTime);
      }
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(JSON.stringify({ type: 'interrupt' }));
        } catch {
          // ignore
        }
      }
    }
    this.stopPlaybackOnly();
    this.lastOutputEndedAt = Date.now();
    if (this.outputTranscriptBuffer.trim()) {
      this.callbacks.onAssistantTranscript(`${this.outputTranscriptBuffer.trim()} —`, true);
      this.outputTranscriptBuffer = '';
    }
    if (this.isVoiceRunning()) {
      this.callbacks.onStateChange(
        this.isMicMuted ? 'muted' : 'listening',
        this.liveModeActive ? 'Live Voice' : 'Voice Mode'
      );
    } else {
      this.callbacks.onStateChange('idle');
    }
  }

  private stopLiveResources(): void {
    this.isLiveConnected = false;
    this.liveModeActive = false;
    this.liveModelTurnActive = false;
    this.ttsPlaybackActive = false;
    this.ignoreLiveAudioUntilNextTurn = false;
    this.silenceFlushFramesRemaining = 0;
    this.stopLiveWatchdogs();
    this.stopAnalyserLoop();
    this.clearAudioQueue();
    if (this.liveRobotChain) {
      this.liveRobotChain.dispose();
      this.liveRobotChain = null;
    }
    if (this.processor) {
      try {
        this.processor.disconnect();
      } catch {
        // ignore
      }
      this.processor = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      this.micStream = null;
    }
    if (this.liveSpeakerEl) {
      try {
        this.liveSpeakerEl.pause();
        this.liveSpeakerEl.srcObject = null;
      } catch {
        // ignore
      }
    }
    this.liveStreamDest = null;
    const inCtx = this.inputCtx;
    const outCtx = this.outputCtx;
    this.inputCtx = null;
    this.outputCtx = null;
    if (inCtx) {
      void inCtx.close();
    }
    if (outCtx && outCtx !== inCtx) {
      void outCtx.close();
    }
    this.outputGain = null;
    this.outputAnalyser = null;
    this.inputAnalyser = null;
    this.useAndroidSpeakerSafeMic = false;
    this.lastOutputEndedAt = 0;
    // Restore iOS AudioSession back to primary-loudspeaker playback mode immediately after Live Voice ends
    setBrowserAudioSessionType('playback');
    if (this.ws) {
      const sock = this.ws;
      this.ws = null;
      sock.onclose = null;
      sock.onerror = null;
      sock.onmessage = null;
      try {
        if (sock.readyState === WebSocket.OPEN) {
          sock.send(JSON.stringify({ type: 'close' }));
        }
        sock.close();
      } catch {
        // ignore
      }
    }
  }

  private stopAllInternal(emitIdle: boolean): void {
    this.userInitiatedStop = true;
    if (this.kidSilenceTimer !== null) {
      clearTimeout(this.kidSilenceTimer);
      this.kidSilenceTimer = null;
    }
    this.stopPlaybackOnly();
    this.stopLiveResources();
    if (this.recognition) {
      const rec = this.recognition as { stop: () => void; onend?: unknown; onerror?: unknown };
      this.recognition = null;
      this.recognitionPausedForTts = false;
      try {
        rec.onend = null;
        rec.onerror = null;
        rec.stop();
      } catch {
        // ignore
      }
    }
    if (emitIdle) {
      this.callbacks.onStateChange('idle');
    }
  }

  public stopAll(): void {
    this.startSeq++;
    this.stopAllInternal(true);
  }
}
