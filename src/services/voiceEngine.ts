import type { HerbaState, MicInputMode } from '../types';

export interface VoiceCallbacks {
  onStateChange: (state: HerbaState, detail?: string) => void;
  onUserTranscript: (text: string) => void;
  onAssistantTranscript: (text: string, isFinal: boolean) => void;
  onLiveToolCall: (
    calls: Array<{ id?: string; name: string; args?: Record<string, unknown> }>
  ) => Promise<Array<{ id?: string; name: string; response: Record<string, unknown> }>>;
  onFallbackUserUtterance: (text: string) => void;
  onError: (message: string) => void;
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
}

function isSmartTvOrAndroidTvBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /(Android.*TV|GoogleTV|BRAVIA|AFT[A-Z0-9]|Tizen|Web0S|SmartTV|CrKey|MiTV)/i.test(
    navigator.userAgent || ''
  );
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
  private ttsCtx: AudioContext | null = null;
  private outputAnalyser: AnalyserNode | null = null;
  private inputAnalyser: AnalyserNode | null = null;
  private micStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private nextStartTime = 0;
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
  private ignoreLiveAudioUntilNextTurn = false;
  private interruptedAt = 0;
  private userInitiatedStop = false;
  private hasAutoReconnected = false;
  private startSeq = 0;
  private lastStartOptions: VoiceStartOptions | null = null;
  private useTvSafeMic = false;
  private outputTranscriptBuffer = '';
  private userVoiceActive = false;
  private userSilenceFrames = 0;
  private speakToken = 0;
  private synthKeepAliveTimer: number | null = null;
  private callbacks: VoiceCallbacks;

  private static readonly SPEECH_CHUNK_CHARS = 460;
  private static readonly MAX_SPEECH_CHUNKS = 12;
  private static readonly TTS_FETCH_TIMEOUT_MS = 14_000;

  constructor(callbacks: VoiceCallbacks) {
    this.callbacks = callbacks;
  }

  /** Unlock and resume shared Web Audio contexts synchronously inside a user gesture */
  public unlockAudio(): void {
    try {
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
        level = Math.min(1, Math.sqrt(sumSq / dataBuf.length) * 3.8);
      } else if (!this.isMicMuted && this.inputAnalyser && this.liveModeActive) {
        this.inputAnalyser.getByteTimeDomainData(dataBuf);
        let sumSq = 0;
        for (let i = 0; i < dataBuf.length; i++) {
          const v = (dataBuf[i] - 128) / 128;
          sumSq += v * v;
        }
        level = Math.min(1, Math.sqrt(sumSq / dataBuf.length) * 3.2);
      }
      if (this.synthEnvelopeTimer === null) {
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
        this.clearAudioQueue();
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

    // TV-Safe Mic Mode disables WebRTC voice-communication processing so Android & Smart TV
    // browsers keep normal media audio routing instead of switching into phone-call/SCO mode.
    const tvSafe =
      options.micInputMode === 'tv_safe' ||
      (options.micInputMode !== 'auto' ? false : isSmartTvOrAndroidTvBrowser());
    this.useTvSafeMic = tvSafe;

    const audioConstraints: MediaTrackConstraints = tvSafe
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
    if (tvSafe) {
      // Use native hardware sample rate in TV-Safe mode to avoid Android/Smart TV resampler conflicts
      inputCtx = new AudioCtxCtor();
    } else {
      try {
        inputCtx = new AudioCtxCtor({ sampleRate: 16000 });
      } catch {
        inputCtx = new AudioCtxCtor();
      }
    }

    let outputCtx: AudioContext;
    if (tvSafe) {
      outputCtx = new AudioCtxCtor();
    } else {
      try {
        outputCtx = new AudioCtxCtor({ sampleRate: 24000 });
      } catch {
        outputCtx = new AudioCtxCtor();
      }
    }

    await Promise.allSettled([inputCtx.resume(), outputCtx.resume()]);

    if (this.startSeq !== mySeq) {
      void inputCtx.close();
      void outputCtx.close();
      throw new Error('Voice start superseded');
    }

    this.inputCtx = inputCtx;
    this.outputCtx = outputCtx;

    const outGain = outputCtx.createGain();
    outGain.gain.value = this.isSpeakerMuted ? 0 : 1;
    outGain.connect(outputCtx.destination);
    this.outputGain = outGain;

    const outAnalyser = outputCtx.createAnalyser();
    outAnalyser.fftSize = 256;
    outAnalyser.connect(outGain);
    this.outputAnalyser = outAnalyser;

    const inAnalyser = inputCtx.createAnalyser();
    inAnalyser.fftSize = 256;
    this.inputAnalyser = inAnalyser;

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
            systemInstruction: options.systemInstruction,
            voiceName: options.voiceName || 'Zephyr',
            isCustomerIntroMode: options.isCustomerIntroMode,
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
          data?: string;
          text?: string;
          message?: string;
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
          if (!this.isLiveConnected) {
            finishReject(new Error(msg.message || 'Live session error'));
          } else {
            this.callbacks.onError(msg.message || 'Live voice error');
          }
          return;
        }

        if (msg.type === 'audio' && msg.data) {
          if (this.ignoreLiveAudioUntilNextTurn) {
            return;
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
          // New user speech unlocks audio for the upcoming response
          this.ignoreLiveAudioUntilNextTurn = false;
          this.callbacks.onUserTranscript(msg.text);
          return;
        }

        if (msg.type === 'output_transcript' && msg.text) {
          if (this.ignoreLiveAudioUntilNextTurn) return;
          this.outputTranscriptBuffer += msg.text;
          this.callbacks.onAssistantTranscript(this.outputTranscriptBuffer, false);
          return;
        }

        if (msg.type === 'turn_complete') {
          this.ignoreLiveAudioUntilNextTurn = false;
          if (this.outputTranscriptBuffer.trim()) {
            this.callbacks.onAssistantTranscript(this.outputTranscriptBuffer.trim(), true);
            this.outputTranscriptBuffer = '';
          }
          if (this.activeSources.length === 0) {
            this.callbacks.onStateChange(this.isMicMuted ? 'muted' : 'listening', 'Live Voice');
          }
          return;
        }

        if (msg.type === 'interrupted') {
          this.ignoreLiveAudioUntilNextTurn = false;
          this.clearAudioQueue();
          this.outputTranscriptBuffer = '';
          this.callbacks.onStateChange(this.isMicMuted ? 'muted' : 'listening', 'Live Voice');
          return;
        }

        if (msg.type === 'tool_call' && msg.functionCalls?.length) {
          this.ignoreLiveAudioUntilNextTurn = false;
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

  private startMicCapture(): void {
    if (!this.inputCtx || !this.micStream || !this.inputAnalyser) return;
    const source = this.inputCtx.createMediaStreamSource(this.micStream);
    const processor = this.inputCtx.createScriptProcessor(4096, 1, 1);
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

      let sumSq = 0;
      for (let i = 0; i < float32.length; i++) {
        sumSq += float32[i] * float32[i];
      }
      const rms = Math.sqrt(sumSq / float32.length);

      // Echo gate while Anbu is speaking (slightly firmer in TV-Safe mode since hardware AEC is off)
      const echoGate = this.useTvSafeMic ? 0.055 : 0.028;
      if (this.activeSources.length > 0 && !this.isSpeakerMuted && rms < echoGate) {
        if (this.userVoiceActive) {
          this.userVoiceActive = false;
          this.callbacks.onUserSpeechActivity?.(false);
        }
        return;
      }

      // Automatic lightweight client-side Voice Activity Detection (VAD) for live UI feedback
      const vadThreshold = this.useTvSafeMic ? 0.032 : 0.018;
      if (rms >= vadThreshold) {
        this.userSilenceFrames = 0;
        if (!this.userVoiceActive) {
          this.userVoiceActive = true;
          this.callbacks.onUserSpeechActivity?.(true);
        }
      } else if (this.userVoiceActive) {
        this.userSilenceFrames++;
        if (this.userSilenceFrames >= 6) {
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
    const floats = pcm16Base64ToFloat32(base64);
    const audioBuf = this.outputCtx.createBuffer(1, floats.length, 24000);
    audioBuf.copyToChannel(floats, 0);

    const src = this.outputCtx.createBufferSource();
    src.buffer = audioBuf;
    src.connect(this.outputAnalyser);

    const now = this.outputCtx.currentTime;
    if (this.nextStartTime < now) this.nextStartTime = now + 0.035;
    src.start(this.nextStartTime);
    this.nextStartTime += audioBuf.duration;

    this.activeSources.push(src);
    src.onended = () => {
      this.activeSources = this.activeSources.filter((s) => s !== src);
      if (this.activeSources.length === 0 && this.liveModeActive) {
        this.callbacks.onStateChange(this.isMicMuted ? 'muted' : 'listening', 'Live Voice');
      }
    };
  }

  private clearAudioQueue(): void {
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

  private startWebSpeechRecognition(speechLanguage = 'auto'): boolean {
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
    rec.interimResults = false;
    rec.lang = speechLanguage && speechLanguage !== 'auto' ? speechLanguage : 'en-IN';

    let fatalError = false;
    let rapidRestarts = 0;
    let lastStartAt = Date.now();

    const FATAL_ERRORS = new Set([
      'not-allowed',
      'service-not-allowed',
      'audio-capture',
      'language-not-supported',
    ]);

    rec.onresult = (event) => {
      rapidRestarts = 0;
      if (this.isMicMuted) return;
      const last = event.results[event.results.length - 1];
      if (last && last.isFinal) {
        const transcript = last[0]?.transcript?.trim();
        if (transcript) {
          this.callbacks.onFallbackUserUtterance(transcript);
        }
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
    token: number
  ): Promise<string | null> {
    const controller = new AbortController();
    this.activeTtsFetchAbort = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), HerbaVoiceEngine.TTS_FETCH_TIMEOUT_MS);

    try {
      const res = await fetch('/api/sivam/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: chunkText, voiceName, language }),
        signal: controller.signal,
      });
      if (this.speakToken !== token || !res.ok) return null;
      const data = (await res.json()) as { audioBase64?: string };
      return data.audioBase64 || null;
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        console.warn('[HerbaVoice] Neural TTS chunk error:', err);
      }
      return null;
    } finally {
      clearTimeout(timeoutId);
      if (this.activeTtsFetchAbort === controller) {
        this.activeTtsFetchAbort = null;
      }
    }
  }

  private activeVoiceRate = 1.0;
  private activeVoicePitch = 1.0;

  /**
   * Speak text seamlessly using pipelined Gemini 3.8 Neural TTS (/api/herba/tts)
   * with full timeout/cancel watchdogs so playback can never freeze.
   */
  public async speakText(
    text: string,
    voiceName = 'Zephyr',
    language = 'auto',
    opts?: { rate?: number; pitch?: number }
  ): Promise<void> {
    this.activeVoiceRate =
      typeof opts?.rate === 'number' && Number.isFinite(opts.rate)
        ? Math.max(0.75, Math.min(1.35, opts.rate))
        : 1.0;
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
    if (this.liveModeActive) {
      this.ignoreLiveAudioUntilNextTurn = true;
      this.interruptedAt = Date.now();
    }

    this.stopPlaybackOnly();
    const token = ++this.speakToken;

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
          window.setTimeout(() => {
            if (!this.recognitionPausedForTts && this.recognition === activeRec && !this.isMicMuted) {
              try {
                activeRec.start?.();
              } catch {
                // ignore restart collision
              }
            }
          }, 180);
        }
      }
    };

    try {
      const chunks = this.splitIntoSpeechChunks(cleanSpeech);
      if (chunks.length === 0) return;

      let usedNeuralTts = false;
      let nextAudioPromise: Promise<string | null> | null = this.fetchNeuralTtsAudio(
        chunks[0],
        voiceName,
        language,
        token
      );

      for (let i = 0; i < chunks.length; i++) {
        if (this.speakToken !== token || this.isSpeakerMuted) return;
        this.callbacks.onStateChange('speaking');

        const audioBase64 = nextAudioPromise ? await nextAudioPromise : null;
        if (this.speakToken !== token || this.isSpeakerMuted) return;

        nextAudioPromise =
          i + 1 < chunks.length
            ? this.fetchNeuralTtsAudio(chunks[i + 1], voiceName, language, token)
            : null;

        if (audioBase64) {
          usedNeuralTts = true;
          const hasMoreChunks = i + 1 < chunks.length;
          try {
            await this.playWavWithAnalyser(audioBase64, !hasMoreChunks, token);
          } catch {
            // If WAV decode/playback failed, finish seamlessly via browser synthesis
            if (this.speakToken === token && !this.isSpeakerMuted) {
              await this.speakWithBrowserSynthesis(chunks.slice(i).join(' '), language, token);
            }
            return;
          }
        } else if (!usedNeuralTts) {
          break;
        } else {
          const remainingText = chunks.slice(i).join(' ');
          await this.speakWithBrowserSynthesis(remainingText, language, token);
          return;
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
      await this.speakWithBrowserSynthesis(cleanSpeech, language, token);
    } finally {
      if (this.speakToken === token) {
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

    this.stopPlaybackOnly();
    const token = ++this.speakToken;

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

    const voiceName = options.voiceName || 'Zephyr';
    const language = options.language || 'auto';

    try {
      this.callbacks.onStateChange('speaking', 'Lecture Time');

      // Single Neural TTS call for the whole 45-55s chapter (~650-900 chars fits cleanly in 1 request!)
      const audioBase64 = await this.fetchNeuralTtsAudio(cleanSpeech, voiceName, language, token);
      if (this.speakToken !== token || this.isSpeakerMuted) return false;

      if (audioBase64) {
        try {
          await this.playWavWithAnalyser(audioBase64, false, token);
          return this.speakToken === token && !this.isSpeakerMuted;
        } catch {
          if (this.speakToken !== token || this.isSpeakerMuted) return false;
        }
      }

      // Fallback seamlessly to browser synthesis if Neural TTS had a transient hiccup
      await this.speakWithBrowserSynthesis(cleanSpeech, language, token);
      return this.speakToken === token && !this.isSpeakerMuted;
    } finally {
      if (this.speakToken === token) {
        this.callbacks.onStateChange(
          this.isVoiceRunning() ? (this.isMicMuted ? 'muted' : 'listening') : 'idle'
        );
      }
    }
  }

  private async playWavWithAnalyser(
    base64Wav: string,
    resetStateOnEnd = true,
    token = this.speakToken
  ): Promise<void> {
    if (this.speakToken !== token || this.isSpeakerMuted) return;

    const bin = atob(base64Wav);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

    this.unlockAudio();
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

      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = this.activeVoiceRate;
      src.connect(analyser);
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
        this.audioLevelRef.current = Math.min(1, Math.sqrt(sumSq / dataBuf.length) * 4.2);
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);

      await new Promise<void>((resolve) => {
        let done = false;
        const safetyMs = Math.max(4000, Math.ceil(buffer.duration * 1000) + 2500);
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
        src.start(0);
      });
      return;
    }

    // Fallback: HTMLAudioElement playback with animated lip-sync envelope & guaranteed cancel/watchdog cleanup
    await new Promise<void>((resolve, reject) => {
      const blob = new Blob([bytes], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      this.activeTtsAudio = audio;

      let done = false;
      const safetyTimer = window.setTimeout(() => {
        cleanup();
        resolve();
      }, 45_000);

      const startTime = performance.now();
      this.synthEnvelopeTimer = window.setInterval(() => {
        const t = (performance.now() - startTime) / 1000;
        const env =
          0.32 +
          0.34 * Math.abs(Math.sin(t * 7.8)) +
          0.22 * Math.abs(Math.sin(t * 13.4 + 0.9));
        this.audioLevelRef.current = Math.min(1, env);
      }, 33);

      const cleanup = () => {
        if (done) return;
        done = true;
        clearTimeout(safetyTimer);
        if (this.synthEnvelopeTimer !== null) {
          clearInterval(this.synthEnvelopeTimer);
          this.synthEnvelopeTimer = null;
        }
        this.audioLevelRef.current = 0;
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
    token = this.speakToken
  ): Promise<void> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.callbacks.onStateChange(
        this.isVoiceRunning() ? (this.isMicMuted ? 'muted' : 'listening') : 'idle'
      );
      return;
    }

    window.speechSynthesis.cancel();
    const chunks = this.splitIntoSpeechChunks(text, 240);
    const isTamil = /[\u0B80-\u0BFF]/.test(text) || language === 'ta-IN';
    const targetLang = isTamil ? 'ta-IN' : language !== 'auto' ? language : 'en-IN';
    const voices = window.speechSynthesis.getVoices();
    const matchedVoice =
      voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.split('-')[0].toLowerCase()));

    const startTime = performance.now();
    this.synthEnvelopeTimer = window.setInterval(() => {
      const t = (performance.now() - startTime) / 1000;
      const env =
        0.32 +
        0.34 * Math.abs(Math.sin(t * 7.8)) +
        0.22 * Math.abs(Math.sin(t * 13.4 + 0.9));
      this.audioLevelRef.current = Math.min(1, env);
    }, 33);

    this.synthKeepAliveTimer = window.setInterval(() => {
      if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
        window.speechSynthesis.pause();
        window.speechSynthesis.resume();
      }
    }, 10_000);

    try {
      this.callbacks.onStateChange('speaking');
      for (const chunk of chunks) {
        if (this.speakToken !== token || this.isSpeakerMuted) break;
        await new Promise<void>((resolve) => {
          let settled = false;
          // Chrome/Android speechSynthesis can occasionally drop onend — guard with generous duration timeout
          const watchdogMs = Math.max(9000, chunk.length * 140);
          const watchdog = window.setTimeout(() => finish(), watchdogMs);

          const finish = () => {
            if (settled) return;
            settled = true;
            clearTimeout(watchdog);
            if (this.cancelCurrentPlayback === finish) {
              this.cancelCurrentPlayback = null;
            }
            resolve();
          };

          this.cancelCurrentPlayback = finish;
          const utter = new SpeechSynthesisUtterance(chunk);
          utter.lang = targetLang;
          if (matchedVoice) utter.voice = matchedVoice;
          utter.rate = Math.max(0.75, Math.min(1.35, (isTamil ? 0.96 : 1.0) * this.activeVoiceRate));
          utter.pitch = this.activeVoicePitch;
          utter.onend = finish;
          utter.onerror = finish;
          window.speechSynthesis.speak(utter);
        });
      }
    } finally {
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
    this.ignoreLiveAudioUntilNextTurn = false;
    this.stopLiveWatchdogs();
    this.stopAnalyserLoop();
    this.clearAudioQueue();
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
    if (this.inputCtx) {
      void this.inputCtx.close();
      this.inputCtx = null;
    }
    if (this.outputCtx) {
      void this.outputCtx.close();
      this.outputCtx = null;
    }
    this.outputGain = null;
    this.outputAnalyser = null;
    this.inputAnalyser = null;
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
