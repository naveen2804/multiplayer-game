/**
 * Tiny synthesized sound-effects module (Web Audio, no asset files).
 * Any game can import { sfx } and fire named cues; everything degrades
 * silently if audio is unavailable or not yet unlocked by a user gesture.
 */

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Browsers keep audio suspended until a user gesture; call this once on mount. */
export function unlockAudioOnGesture(): () => void {
  const unlock = () => getCtx();
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
  return () => {
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
}

interface ToneOpts {
  /** Seconds from now to start. */
  at?: number;
  duration?: number;
  type?: OscillatorType;
  gain?: number;
  /** Glide to this frequency over the duration. */
  glideTo?: number;
}

function tone(freq: number, { at = 0, duration = 0.15, type = 'triangle', gain = 0.08, glideTo }: ToneOpts = {}) {
  const ac = getCtx();
  if (!ac || ac.state !== 'running') return;
  const t0 = ac.currentTime + at;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + duration);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

export const sfx = {
  /** Soft pop when you lock in an answer. */
  lockIn() {
    tone(620, { duration: 0.09, gain: 0.07, glideTo: 950, type: 'sine' });
  },
  /** Quiet tick for each countdown beat. */
  tick() {
    tone(1150, { duration: 0.045, gain: 0.035, type: 'sine' });
  },
  /** The payoff: a bright rising arpeggio when answers match. */
  meld() {
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    notes.forEach((f, i) => tone(f, { at: i * 0.085, duration: 0.35, gain: 0.09 }));
    tone(1568, { at: 0.34, duration: 0.5, gain: 0.045, type: 'sine' }); // shimmer on top
  },
  /** Gentle descending "aww" for a miss — sympathetic, not punishing. */
  noMatch() {
    tone(330, { duration: 0.22, gain: 0.05, glideTo: 262 });
    tone(262, { at: 0.16, duration: 0.3, gain: 0.045, glideTo: 220 });
  },
  /** Little closing jingle at game over. */
  gameOver() {
    const notes = [392, 523.25, 659.25];
    notes.forEach((f, i) => tone(f, { at: i * 0.13, duration: 0.4, gain: 0.07 }));
  },
  /** Daily-game reveal: warm two-note chime. */
  reveal() {
    tone(659.25, { duration: 0.3, gain: 0.07 });
    tone(880, { at: 0.12, duration: 0.45, gain: 0.06, type: 'sine' });
  },
};
