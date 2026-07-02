import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { GameClientProps } from '../client';
import { sfx, unlockAudioOnGesture } from '../sfx';
import { BEATS, CHAPTER_SUBTITLE, CHAPTER_TITLE, type DialogueLine } from './content';
import { drawFrame, type Camera } from './renderer';
import { isWalkable, nearestObject, type WorldFlags } from './world';
import { TWOKEYS_ACTIONS, type Facing, type PlayerSprite, type TwoKeysRole, type TwoKeysState } from './types';

const SPEED = 4.5; // tiles/sec
const VIEW_TILES_X = 15;
const SEND_MS = 80;

const ROLE_META: Record<TwoKeysRole, { title: string; icon: string; hue: number; blurb: string }> = {
  keeper: {
    title: 'The Lightkeeper',
    icon: '🔦',
    hue: 38,
    blurb: 'Knows the island. Wears the amber coat.',
  },
  navigator: {
    title: 'The Navigator',
    icon: '⛵',
    hue: 195,
    blurb: 'Washed in with the Petrel. Wears the storm-blue coat.',
  },
};

function resolveLine(line: DialogueLine, choices: Record<string, string>): string {
  for (const v of line.variants ?? []) {
    if (Object.entries(v.when).every(([k, val]) => choices[k] === val)) return v.text;
  }
  return line.text;
}

function objective(s: TwoKeysState): string {
  const o = s.objects;
  if (!o.gateOpen) return 'Open the storm gate — wind both cranks together.';
  if (!o.leverPulled) return 'Cross the channel — the plate raises the stones; the lever locks them.';
  if (!o.doorOpen) return 'Find both keys, set them in the tower door, and turn together.';
  if (!o.lampLit) return 'Relight the lamp — one holds the valve, the other strikes the igniter.';
  return 'The light holds.';
}

export default function TwoKeysGame({ socket, room, playerId }: GameClientProps) {
  const [state, setState] = useState<TwoKeysState | null>(null);
  const stateRef = useRef<TwoKeysState | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const local = useRef({ x: 0, y: 0, facing: 'up' as Facing, moving: false, spawned: false });
  const keys = useRef(new Set<string>());
  const joy = useRef({ active: false, dx: 0, dy: 0 });
  const holding = useRef(false);
  const remote = useRef(new Map<string, { x: number; y: number }>());
  const cam = useRef<Camera>({ x: 21, y: 22, scale: 40 });
  const prev = useRef<{ beat: string | null; gate: boolean; door: boolean; lamp: boolean; carry: boolean }>({
    beat: null,
    gate: false,
    door: false,
    lamp: false,
    carry: false,
  });
  const [, forceHud] = useState(0);

  /* ── socket ── */
  useEffect(() => {
    const onState = (raw: unknown) => {
      const s = raw as TwoKeysState;
      stateRef.current = s;
      setState(s);
      const me = s.players[playerId];
      if (me && !local.current.spawned) {
        local.current = { x: me.x, y: me.y, facing: me.facing, moving: false, spawned: true };
      }
      // one-shot sounds on world changes
      if (s.story.beat && s.story.beat !== prev.current.beat) sfx.radio();
      if (s.objects.gateOpen && !prev.current.gate) sfx.engine();
      if (s.objects.doorOpen && !prev.current.door) sfx.reveal();
      if (s.objects.lampLit && !prev.current.lamp) sfx.dawn();
      const carrying = !!me?.carrying;
      if (carrying && !prev.current.carry) sfx.lockIn();
      prev.current = {
        beat: s.story.beat,
        gate: s.objects.gateOpen,
        door: s.objects.doorOpen,
        lamp: s.objects.lampLit,
        carry: carrying,
      };
    };
    socket.on('game:state', onState);
    socket.emit('game:sync');
    const removeUnlock = unlockAudioOnGesture();
    return () => {
      socket.off('game:state', onState);
      removeUnlock();
    };
  }, [socket, playerId]);

  /* ── input ── */
  useEffect(() => {
    const actDown = () => {
      const s = stateRef.current;
      if (!s || s.phase !== 'play' || s.story.beat) return;
      const obj = nearestObject(local.current.x, local.current.y);
      if (obj?.kind === 'valve') {
        holding.current = true;
        socket.emit('game:action', { type: TWOKEYS_ACTIONS.hold, payload: { on: true } });
      } else {
        socket.emit('game:action', { type: TWOKEYS_ACTIONS.interact });
      }
    };
    const actUp = () => {
      if (!holding.current) return;
      holding.current = false;
      socket.emit('game:action', { type: TWOKEYS_ACTIONS.hold, payload: { on: false } });
    };
    const down = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (e.repeat) return;
      if (e.key === 'e' || e.key === 'E' || e.key === ' ' || e.key === 'Enter') return actDown();
      keys.current.add(e.key.toLowerCase());
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'e' || e.key === 'E' || e.key === ' ' || e.key === 'Enter') return actUp();
      keys.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    (window as unknown as Record<string, unknown>).__twokeysAct = { actDown, actUp }; // shared with touch button
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      delete (window as unknown as Record<string, unknown>).__twokeysAct;
    };
  }, [socket]);

  /* ── game loop ── */
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastSend = 0;
    let lastHud = 0;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      const canvas = canvasRef.current;
      const wrap = wrapRef.current;
      if (!s || !canvas || !wrap || s.phase !== 'play') return;

      const flags: WorldFlags = {
        gateOpen: s.objects.gateOpen,
        doorOpen: s.objects.doorOpen,
        stonesRaised: s.objects.plateDown || s.objects.leverPulled,
      };

      // movement (paused during story beats)
      const L = local.current;
      if (!s.story.beat && L.spawned) {
        let dx = (keys.current.has('d') || keys.current.has('arrowright') ? 1 : 0) - (keys.current.has('a') || keys.current.has('arrowleft') ? 1 : 0);
        let dy = (keys.current.has('s') || keys.current.has('arrowdown') ? 1 : 0) - (keys.current.has('w') || keys.current.has('arrowup') ? 1 : 0);
        if (joy.current.active) {
          dx = joy.current.dx;
          dy = joy.current.dy;
        }
        const len = Math.hypot(dx, dy);
        const wasMoving = L.moving;
        L.moving = len > 0.15;
        if (L.moving) {
          const nx = L.x + (dx / len) * SPEED * dt;
          const ny = L.y + (dy / len) * SPEED * dt;
          if (isWalkable(nx, L.y, flags)) L.x = nx;
          if (isWalkable(L.x, ny, flags)) L.y = ny;
          L.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
        }
        if (now - lastSend > SEND_MS && (L.moving || wasMoving)) {
          lastSend = now;
          socket.emit('game:action', {
            type: TWOKEYS_ACTIONS.move,
            payload: { x: L.x, y: L.y, facing: L.facing, moving: L.moving },
          });
        }
      }

      // camera follows you
      cam.current.x += (L.x - cam.current.x) * Math.min(1, dt * 5);
      cam.current.y += (L.y - cam.current.y) * Math.min(1, dt * 5);

      // canvas sizing
      const cssW = wrap.clientWidth;
      const cssH = Math.round(cssW * 0.68);
      const dpr = window.devicePixelRatio || 1;
      if (canvas.width !== cssW * dpr) {
        canvas.width = cssW * dpr;
        canvas.height = cssH * dpr;
        canvas.style.height = `${cssH}px`;
      }
      cam.current.scale = cssW / VIEW_TILES_X;

      // assemble sprites: you = local position, others = lerped server position
      const ids = Object.keys(s.players);
      const sprites: PlayerSprite[] = ids.map((id) => {
        const sp = s.players[id];
        if (id === playerId) return { ...sp, x: L.x, y: L.y, facing: L.facing, moving: L.moving };
        let r = remote.current.get(id);
        if (!r) {
          r = { x: sp.x, y: sp.y };
          remote.current.set(id, r);
        }
        r.x += (sp.x - r.x) * Math.min(1, dt * 12);
        r.y += (sp.y - r.y) * Math.min(1, dt * 12);
        return { ...sp, x: r.x, y: r.y };
      });

      const g = canvas.getContext('2d');
      if (g) {
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawFrame(g, cssW, cssH, cam.current, sprites, playerId, ids, s.objects, now);
      }
      if (now - lastHud > 250) {
        lastHud = now;
        forceHud((n) => n + 1); // refresh the "press E" hint
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [socket, playerId]);

  if (!state) {
    return (
      <motion.p animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.6, repeat: Infinity }} className="text-cream-dim">
        raising the storm…
      </motion.p>
    );
  }

  const act = (type: string, payload?: unknown) => socket.emit('game:action', { type, payload });

  /* ── role select ── */
  if (state.phase === 'roles') {
    const partnerName = room.players.find((p) => p.id !== playerId)?.name ?? 'the other player';
    return (
      <div className="flex w-full max-w-2xl flex-col items-center gap-6">
        <p className="text-center text-sm leading-relaxed text-cream-dim">
          {CHAPTER_TITLE} — <span className="italic">{CHAPTER_SUBTITLE}</span>. A real island, two
          characters, one dark lamp. Choose your coat.
        </p>
        <div className="grid w-full gap-4 sm:grid-cols-2">
          {(Object.keys(ROLE_META) as TwoKeysRole[]).map((r) => {
            const meta = ROLE_META[r];
            const takenBy = state.roleNames[r];
            const isYours = state.yourRole === r;
            const claimable = !takenBy && !state.yourRole;
            return (
              <motion.button
                key={r}
                whileHover={claimable ? { y: -4 } : {}}
                whileTap={claimable ? { scale: 0.97 } : {}}
                disabled={!claimable}
                onClick={() => act(TWOKEYS_ACTIONS.claimRole, { role: r })}
                className={`accent-scope rounded-3xl border p-6 text-left ${
                  isYours
                    ? 'border-mint/60 bg-mint/10'
                    : takenBy
                      ? 'border-ink-700 bg-ink-900/40 opacity-60'
                      : 'cursor-pointer border-ink-600 bg-ink-900/70 hover:bg-ink-800/80'
                }`}
                style={{ '--hue': meta.hue } as React.CSSProperties}
              >
                <p className="text-3xl">{meta.icon}</p>
                <p className="mt-2 font-display text-2xl font-semibold" style={{ color: 'var(--accent-soft)' }}>
                  {meta.title}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-cream-dim">{meta.blurb}</p>
                <p className="mt-3 text-sm font-medium">
                  {isYours ? '✓ you' : takenBy ? `claimed by ${takenBy}` : 'claim →'}
                </p>
              </motion.button>
            );
          })}
        </div>
        {state.yourRole && <p className="text-sm text-cream-dim">waiting for {partnerName}…</p>}
        <p className="text-xs text-cream-dim/70">move: WASD / arrows / touch stick · act: E / tap ACT</p>
      </div>
    );
  }

  /* ── epilogue ── */
  if (state.phase === 'done') {
    const mins = state.finishedAt ? Math.max(1, Math.round((state.finishedAt - state.startedAt) / 60000)) : 0;
    return (
      <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} className="flex w-full max-w-lg flex-col items-center gap-6 text-center">
        <motion.p initial={{ scale: 0.7 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 16 }} className="text-5xl">
          🌅
        </motion.p>
        <h2 className="font-display text-4xl font-semibold">The light held.</h2>
        <p className="leading-relaxed text-cream-dim">
          {CHAPTER_TITLE} took you both {mins} minute{mins === 1 ? '' : 's'} — gate, channel, two keys,
          and one relit lamp
          {state.story.choices['dawn-spot'] === 'cove' ? '. Dawn from the hidden cove.' : '. Dawn from the old pier.'}
        </p>
        <div className="rounded-2xl border border-ink-700 bg-ink-900/60 px-6 py-4">
          <p className="text-xs tracking-[0.3em] text-cream-dim uppercase">next</p>
          <p className="mt-1 font-display text-xl">
            Night Two — <span className="italic">The Fog</span> · coming soon
          </p>
          <p className="mt-1 text-xs text-cream-dim">the story remembers your choices.</p>
        </div>
      </motion.div>
    );
  }

  /* ── play ── */
  const beat = state.story.beat ? BEATS[state.story.beat] : null;
  const near = nearestObject(local.current.x, local.current.y);
  const actApi = (window as unknown as Record<string, { actDown: () => void; actUp: () => void }>).__twokeysAct;

  return (
    <div ref={wrapRef} className="relative w-full max-w-3xl select-none">
      <div className="mb-2 flex items-center justify-between text-xs text-cream-dim">
        <span className="tracking-[0.2em] uppercase">
          {CHAPTER_TITLE} · {CHAPTER_SUBTITLE}
        </span>
        <span>{objective(state)}</span>
      </div>
      <canvas ref={canvasRef} className="w-full rounded-2xl border border-ink-700" />

      {/* interact hint */}
      {!beat && near && (
        <div className="pointer-events-none absolute right-3 bottom-20 rounded-full bg-ink-950/80 px-4 py-2 text-sm sm:bottom-3">
          <span className="font-semibold text-mint">E</span> · {near.label}
        </div>
      )}

      {/* touch controls */}
      <div
        className="absolute bottom-3 left-3 h-24 w-24 touch-none rounded-full border border-ink-600/60 bg-ink-950/40 sm:hidden"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          joy.current.active = true;
        }}
        onPointerMove={(e) => {
          if (!joy.current.active) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const dx = (e.clientX - rect.left - rect.width / 2) / (rect.width / 2);
          const dy = (e.clientY - rect.top - rect.height / 2) / (rect.height / 2);
          const len = Math.hypot(dx, dy) || 1;
          joy.current.dx = len > 1 ? dx / len : dx;
          joy.current.dy = len > 1 ? dy / len : dy;
        }}
        onPointerUp={() => {
          joy.current = { active: false, dx: 0, dy: 0 };
        }}
      >
        <div className="absolute inset-0 flex items-center justify-center text-xs text-cream-dim/50">move</div>
      </div>
      <button
        className="absolute right-3 bottom-3 h-16 w-16 touch-none rounded-full border border-mint/40 bg-mint/15 font-bold text-mint sm:hidden"
        onPointerDown={() => actApi?.actDown()}
        onPointerUp={() => actApi?.actUp()}
      >
        ACT
      </button>

      {/* story overlay */}
      <AnimatePresence>
        {beat && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 flex items-end justify-center rounded-2xl bg-ink-950/70 p-4 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              className="max-h-full w-full max-w-lg overflow-y-auto rounded-2xl border border-ink-700 bg-ink-900/95 p-5"
            >
              {state.story.stage === 'dialogue' && (
                <BeatDialogue
                  beat={beat.id}
                  lines={beat.lines}
                  choices={state.story.choices}
                  roleNames={state.roleNames}
                  yourRole={state.yourRole!}
                  readyCount={state.story.ready.length}
                  youReady={state.story.ready.includes(playerId)}
                  onReady={() => act(TWOKEYS_ACTIONS.ready)}
                />
              )}
              {state.story.stage === 'choice' && beat.choice && (
                <div className="flex flex-col gap-3">
                  <p className="font-display text-xl text-balance">{beat.choice.prompt}</p>
                  {state.yourRole === beat.choice.chooser ? (
                    beat.choice.options.map((o) => (
                      <button
                        key={o.id}
                        onClick={() => act(TWOKEYS_ACTIONS.choose, { optionId: o.id })}
                        className="cursor-pointer rounded-xl border border-ink-600 bg-ink-950/60 px-4 py-3 text-left text-sm leading-relaxed transition-colors hover:border-mint/50"
                      >
                        “{o.text}”
                      </button>
                    ))
                  ) : (
                    <p className="text-sm text-cream-dim">
                      {state.roleNames[beat.choice.chooser] ?? 'they'} is choosing…
                    </p>
                  )}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function BeatDialogue({
  beat,
  lines,
  choices,
  roleNames,
  yourRole,
  readyCount,
  youReady,
  onReady,
}: {
  beat: string;
  lines: DialogueLine[];
  choices: Record<string, string>;
  roleNames: Partial<Record<TwoKeysRole, string>>;
  yourRole: TwoKeysRole;
  readyCount: number;
  youReady: boolean;
  onReady: () => void;
}) {
  const [shown, setShown] = useState(1);
  useEffect(() => {
    setShown(1);
  }, [beat]);
  useEffect(() => {
    if (shown >= lines.length) return;
    const t = setTimeout(() => setShown((s) => s + 1), 1300);
    return () => clearTimeout(t);
  }, [shown, lines.length]);

  return (
    <div className="flex flex-col gap-2.5">
      {lines.slice(0, shown).map((line, i) => {
        const text = resolveLine(line, choices);
        if (line.speaker === 'narrator') {
          return (
            <motion.p key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center text-sm leading-relaxed text-cream-dim italic">
              {text}
            </motion.p>
          );
        }
        const isYou = line.speaker === yourRole;
        return (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`max-w-[88%] rounded-xl border px-3.5 py-2.5 text-sm ${
              line.speaker === 'keeper'
                ? 'self-start border-[#d9b45a]/30 bg-[#d9b45a]/10'
                : 'self-end border-[#4cc3d9]/30 bg-[#4cc3d9]/10'
            }`}
          >
            <p className="text-xs font-semibold tracking-wider text-cream-dim uppercase">
              {roleNames[line.speaker] ?? line.speaker}
              {isYou ? ' (you)' : ''}
            </p>
            <p className="mt-0.5 leading-relaxed">{text}</p>
          </motion.div>
        );
      })}
      {shown >= lines.length && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-2 flex flex-col items-center gap-1.5">
          <button
            disabled={youReady}
            onClick={onReady}
            className="cursor-pointer rounded-full border border-ink-600 bg-ink-950/60 px-6 py-2.5 text-sm font-semibold transition-colors hover:border-mint/50 disabled:opacity-50"
          >
            {youReady ? 'standing by…' : '▶ Continue'}
          </button>
          <p className="text-xs text-cream-dim">{readyCount} / 2</p>
        </motion.div>
      )}
    </div>
  );
}
