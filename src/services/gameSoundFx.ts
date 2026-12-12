/**
 * Lightweight, zero-dependency Web Audio synthesizer for warm tactile Game Time sound effects.
 * Plays gentle marimba/woodblock chimes for countdowns, board moves, thinking hums, laughs, and wins.
 */

let fxCtx: AudioContext | null = null;

function getFxAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!fxCtx || fxCtx.state === 'closed') {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      fxCtx = new Ctor();
    }
    if (fxCtx.state === 'suspended') {
      void fxCtx.resume();
    }
    return fxCtx;
  } catch {
    return null;
  }
}

function playTone(
  freq: number,
  durationSec: number,
  opts: {
    type?: OscillatorType;
    gain?: number;
    delaySec?: number;
    endFreq?: number;
  } = {}
): void {
  const ctx = getFxAudioContext();
  if (!ctx) return;

  try {
    const start = ctx.currentTime + (opts.delaySec ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, start);
    if (opts.endFreq) {
      osc.frequency.exponentialRampToValueAtTime(opts.endFreq, start + durationSec);
    }

    const peak = opts.gain ?? 0.08;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak, start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  } catch {
    // ignore restricted audio environments
  }
}

export const gameSoundFx = {
  /** Soft tactile tap when placing a tile or submitting a move */
  tap(): void {
    playTone(520, 0.08, { type: 'triangle', gain: 0.06, endFreq: 420 });
  },

  /** Warm pondering hum when Anbu is thinking ("Mmm...") */
  think(): void {
    playTone(330, 0.14, { type: 'sine', gain: 0.045, endFreq: 365 });
    playTone(392, 0.16, { type: 'sine', gain: 0.04, delaySec: 0.14, endFreq: 370 });
  },

  /** Stone-Paper-Scissors 3 -> 2 -> 1 escalating wooden beat */
  countdown(step: 3 | 2 | 1): void {
    const freq = step === 3 ? 420 : step === 2 ? 520 : 640;
    playTone(freq, 0.13, { type: 'triangle', gain: 0.09, endFreq: freq * 0.92 });
  },

  /** Snappy SHOOT! pop when hands reveal */
  shoot(): void {
    playTone(587.33, 0.11, { type: 'triangle', gain: 0.11, endFreq: 880 });
    playTone(880, 0.16, { type: 'sine', gain: 0.08, delaySec: 0.06 });
  },

  /** Bright friendly victory arpeggio */
  win(): void {
    playTone(523.25, 0.13, { type: 'triangle', gain: 0.08, delaySec: 0 });
    playTone(659.25, 0.13, { type: 'triangle', gain: 0.08, delaySec: 0.09 });
    playTone(783.99, 0.22, { type: 'sine', gain: 0.09, delaySec: 0.18 });
  },

  /** Playful chuckle / tease chime when Anbu takes a round */
  tease(): void {
    playTone(494, 0.1, { type: 'triangle', gain: 0.075, delaySec: 0, endFreq: 540 });
    playTone(415, 0.14, { type: 'triangle', gain: 0.075, delaySec: 0.1, endFreq: 340 });
  },

  /** Warm encouraging nudge on a close miss or draw */
  nudge(): void {
    playTone(440, 0.11, { type: 'sine', gain: 0.06, delaySec: 0 });
    playTone(493.88, 0.14, { type: 'sine', gain: 0.06, delaySec: 0.09 });
  },
};
