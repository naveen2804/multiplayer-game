import { useState } from 'react';
import { motion } from 'framer-motion';
import type { Scene, FlagSpec } from './content';
import type { TwoKeysRole, TwoKeysState } from './types';

type SignalScene = Extract<Scene, { kind: 'signal' }>;
type DialsScene = Extract<Scene, { kind: 'dials' }>;
type RouteScene = Extract<Scene, { kind: 'route' }>;

/* ── shared bits ─────────────────────────────────────────────── */

function Brief({ text }: { text: string }) {
  return <p className="text-center text-sm leading-relaxed text-cream-dim">{text}</p>;
}

function Paper({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="w-full rounded-2xl border border-[#8a7a5c]/40 bg-[#f0e6cf]/95 p-5 text-[#3a3226] shadow-[0_12px_40px_-16px_rgba(0,0,0,0.7)]">
      <p className="font-display text-xs font-semibold tracking-[0.25em] uppercase opacity-60">
        {title}
      </p>
      <div className="mt-3 space-y-2 font-display">{children}</div>
    </div>
  );
}

function BrassButton({
  children,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <motion.button
      whileHover={{ scale: 1.04 }}
      whileTap={{ scale: 0.95 }}
      disabled={disabled}
      onClick={onClick}
      className="cursor-pointer rounded-full bg-gradient-to-br from-[#d9b45a] to-[#a9812f] px-7 py-3 font-semibold text-[#241d0e] shadow-[0_8px_24px_-8px_rgba(217,180,90,0.6)] disabled:opacity-40"
    >
      {children}
    </motion.button>
  );
}

export function HullBar({ hull }: { hull: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs tracking-widest text-cream-dim uppercase">hull</span>
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          animate={i < hull ? { opacity: 1 } : { opacity: 0.25, scale: [1.4, 1] }}
          className={`h-2.5 w-6 rounded-sm ${i < hull ? 'bg-mint' : 'bg-ember'}`}
        />
      ))}
    </div>
  );
}

/* ── signal flags ─────────────────────────────────────────────── */

function Flag({ flag }: { flag: FlagSpec }) {
  const shape =
    flag.shape === 'bar' ? (
      <rect x="6" y="16" width="44" height="12" rx="2" fill={flag.color} />
    ) : flag.shape === 'diamond' ? (
      <rect x="17" y="11" width="22" height="22" rx="3" fill={flag.color} transform="rotate(45 28 22)" />
    ) : (
      <circle cx="28" cy="22" r="12" fill={flag.color} />
    );
  return (
    <motion.svg
      viewBox="0 0 56 44"
      className="h-16 w-20 rounded-md border border-ink-600 bg-[#dfe5ea]"
      animate={{ skewY: [0, 2.5, -1.5, 0] }}
      transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
    >
      {shape}
    </motion.svg>
  );
}

export function SignalPuzzle({
  scene,
  role,
  state,
  onSolve,
}: {
  scene: SignalScene;
  role: TwoKeysRole;
  state: TwoKeysState;
  onSolve: (answer: number) => void;
}) {
  const [channel, setChannel] = useState(10);
  const bump = (d: number) => setChannel((c) => Math.min(99, Math.max(0, c + d)));

  if (role === 'keeper') {
    return (
      <div className="flex w-full flex-col items-center gap-5">
        <Brief text={scene.keeperBrief} />
        <Paper title="Harbor codebook — storm channels">
          {scene.codebook.map((row) => (
            <div key={row.channel} className="flex items-baseline justify-between gap-4 text-sm">
              <span>{row.sequence}</span>
              <span className="font-bold whitespace-nowrap">Ch. {row.channel}</span>
            </div>
          ))}
        </Paper>
        <p className="text-xs text-cream-dim">
          {state.attempts > 0 ? `${state.attempts} mistune${state.attempts > 1 ? 's' : ''} — read it again, slower.` : 'Ask them what flies on the mast, top to bottom.'}
        </p>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col items-center gap-6">
      <Brief text={scene.navigatorBrief} />
      <div className="flex items-end gap-3">
        <div className="h-28 w-1 rounded bg-ink-600" />
        <div className="flex flex-col gap-2">
          {scene.mastFlags.map((f, i) => (
            <Flag key={i} flag={f} />
          ))}
        </div>
      </div>
      <motion.div
        key={state.attempts}
        animate={state.attempts > 0 ? { x: [0, -8, 8, -5, 0] } : {}}
        className="flex items-center gap-3"
      >
        <BrassButton onClick={() => bump(-10)}>−10</BrassButton>
        <BrassButton onClick={() => bump(-1)}>−1</BrassButton>
        <div className="w-24 rounded-xl border border-ink-600 bg-ink-950 py-3 text-center font-display text-3xl font-bold text-mint">
          {String(channel).padStart(2, '0')}
        </div>
        <BrassButton onClick={() => bump(1)}>+1</BrassButton>
        <BrassButton onClick={() => bump(10)}>+10</BrassButton>
      </motion.div>
      <BrassButton onClick={() => onSolve(channel)}>Tune the radio</BrassButton>
    </div>
  );
}

/* ── engine dials ─────────────────────────────────────────────── */

export function DialsPuzzle({
  scene,
  role,
  state,
  onSolve,
}: {
  scene: DialsScene;
  role: TwoKeysRole;
  state: TwoKeysState;
  onSolve: (answer: number[]) => void;
}) {
  const [values, setValues] = useState(() => scene.dials.map(() => 0));
  const bump = (i: number, d: number) =>
    setValues((v) => v.map((x, j) => (j === i ? (x + d + 10) % 10 : x)));

  if (role === 'keeper') {
    return (
      <div className="flex w-full flex-col items-center gap-5">
        <Brief text={scene.keeperBrief} />
        <Paper title="Petrel engine manual — cold restart">
          {scene.manual.map((line, i) => (
            <p key={i} className="text-sm leading-relaxed">
              {line}
            </p>
          ))}
        </Paper>
        <p className="text-xs text-cream-dim">
          {state.attempts > 0
            ? `${state.attempts} failed start${state.attempts > 1 ? 's' : ''} — check the symptoms again.`
            : 'Ask what the engine is doing: smoke, needle, flame.'}
        </p>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col items-center gap-6">
      <Brief text={scene.navigatorBrief} />
      <div className="flex flex-wrap justify-center gap-3">
        {scene.symptoms.map((s) => (
          <div key={s.label} className="rounded-xl border border-ink-600 bg-ink-900/70 px-4 py-2 text-center">
            <p className="text-xs tracking-wider text-cream-dim uppercase">{s.label}</p>
            <p className="font-display text-lg font-semibold text-ember-soft">{s.value}</p>
          </div>
        ))}
      </div>
      <motion.div
        key={state.attempts}
        animate={state.attempts > 0 ? { x: [0, -8, 8, -5, 0] } : {}}
        className="flex flex-wrap justify-center gap-6"
      >
        {scene.dials.map((label, i) => (
          <div key={label} className="flex flex-col items-center gap-2">
            <p className="text-xs tracking-[0.2em] text-[#d9b45a] uppercase">{label}</p>
            <div className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-[#a9812f] bg-gradient-to-br from-[#3a3226] to-[#241d0e] font-display text-4xl font-bold text-[#f0e6cf] shadow-inner">
              {values[i]}
            </div>
            <div className="flex gap-2">
              <BrassButton onClick={() => bump(i, -1)}>−</BrassButton>
              <BrassButton onClick={() => bump(i, 1)}>+</BrassButton>
            </div>
          </div>
        ))}
      </motion.div>
      <BrassButton onClick={() => onSolve(values)}>Start her up</BrassButton>
    </div>
  );
}

/* ── the reef ─────────────────────────────────────────────────── */

export function RoutePuzzle({
  scene,
  role,
  state,
  onTurn,
}: {
  scene: RouteScene;
  role: TwoKeysRole;
  state: TwoKeysState;
  onTurn: (side: 'port' | 'starboard') => void;
}) {
  const buoy = scene.buoys[state.buoyIndex];
  const progress = `${Math.min(state.buoyIndex + 1, scene.buoys.length)} of ${scene.buoys.length}`;

  if (role === 'keeper') {
    return (
      <div className="flex w-full flex-col items-center gap-5">
        <Brief text={scene.keeperBrief} />
        <Paper title="Reef chart — margin notes">
          {scene.chart.map((line, i) => (
            <p key={i} className="text-sm leading-relaxed">
              ✦ {line}
            </p>
          ))}
        </Paper>
        <div className="flex items-center gap-6">
          <p className="text-sm text-cream-dim">
            The Petrel is at buoy <span className="font-semibold text-cream">{progress}</span>
          </p>
          <HullBar hull={state.hull} />
        </div>
      </div>
    );
  }

  if (!buoy) return null;
  return (
    <div className="flex w-full flex-col items-center gap-6">
      <Brief text={scene.navigatorBrief} />
      <motion.div
        key={state.buoyIndex}
        initial={{ opacity: 0, y: 30, scale: 0.92 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 200, damping: 20 }}
        className="w-full max-w-sm rounded-2xl border border-ink-600 bg-ink-900/80 p-6 text-center"
      >
        <p className="text-xs tracking-[0.25em] text-cream-dim uppercase">buoy {progress}</p>
        <motion.p
          className="mt-3 font-display text-2xl font-semibold text-balance"
          animate={{ y: [0, -4, 0] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
        >
          {buoy.look}
        </motion.p>
      </motion.div>
      <motion.div
        key={`h-${state.attempts}`}
        animate={state.attempts > 0 ? { x: [0, -10, 10, -6, 0] } : {}}
        className="flex gap-4"
      >
        <BrassButton onClick={() => onTurn('port')}>⬅ Port</BrassButton>
        <BrassButton onClick={() => onTurn('starboard')}>Starboard ➡</BrassButton>
      </motion.div>
      <HullBar hull={state.hull} />
    </div>
  );
}
