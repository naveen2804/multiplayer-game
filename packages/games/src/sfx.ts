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

/** Filtered white-noise burst — the building block for static, thunder, waves. */
function noise({
  at = 0,
  duration = 0.3,
  gain = 0.05,
  cutoff = 1000,
  rise = 0.02,
}: {
  at?: number;
  duration?: number;
  gain?: number;
  cutoff?: number;
  rise?: number;
} = {}) {
  const ac = getCtx();
  if (!ac || ac.state !== 'running') return;
  const t0 = ac.currentTime + at;
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * duration), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoff, t0);
  const amp = ac.createGain();
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + rise);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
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

  // ── Two Keys: storm & radio ──────────────────────────────────────
  /** Radio squelch — a burst of static with a confirmation beep. */
  radio() {
    noise({ duration: 0.18, gain: 0.05, cutoff: 2400, rise: 0.005 });
    tone(880, { at: 0.16, duration: 0.09, gain: 0.05, type: 'sine' });
  },
  /** Harsh static — wrong answer on the equipment. */
  static_() {
    noise({ duration: 0.35, gain: 0.07, cutoff: 3200, rise: 0.005 });
  },
  /** Distant thunder — scene-setting rumble. */
  thunder() {
    noise({ duration: 1.6, gain: 0.06, cutoff: 160, rise: 0.25 });
    noise({ at: 0.4, duration: 1.2, gain: 0.04, cutoff: 90, rise: 0.1 });
  },
  /** Hull scrape — low groan sliding down. */
  scrape() {
    tone(140, { duration: 0.5, gain: 0.07, type: 'sawtooth', glideTo: 65 });
    noise({ duration: 0.45, gain: 0.045, cutoff: 500, rise: 0.03 });
  },
  /** The engine sputters, catches, and settles into a purr. */
  engine() {
    tone(70, { duration: 0.12, gain: 0.07, type: 'sawtooth' });
    tone(70, { at: 0.22, duration: 0.12, gain: 0.07, type: 'sawtooth' });
    tone(75, { at: 0.46, duration: 0.9, gain: 0.06, type: 'sawtooth', glideTo: 110 });
  },
  /** Dawn — the chapter-complete resolution. */
  dawn() {
    const notes = [261.63, 329.63, 392, 523.25]; // C4 E4 G4 C5
    notes.forEach((f, i) => tone(f, { at: i * 0.16, duration: 0.7, gain: 0.06 }));
    tone(783.99, { at: 0.7, duration: 1.1, gain: 0.04, type: 'sine' });
  },
};
