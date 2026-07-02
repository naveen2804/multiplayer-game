import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { GameClientProps } from '../client';
import { sfx, unlockAudioOnGesture } from '../sfx';
import { CHAPTER_ONE, type DialogueLine, type Scene } from './content';
import { DialsPuzzle, RoutePuzzle, SignalPuzzle } from './puzzles';
import { TWOKEYS_ACTIONS, type TwoKeysRole, type TwoKeysState } from './types';

const ROLE_META: Record<TwoKeysRole, { title: string; place: string; icon: string; hue: number; blurb: string }> = {
  keeper: {
    title: 'The Lightkeeper',
    place: 'Wickfern Light',
    icon: '🗼',
    hue: 38,
    blurb: 'You hold the codebooks, the manuals, the charts. Your voice is the map.',
  },
  navigator: {
    title: 'The Navigator',
    place: 'aboard the Petrel',
    icon: '⛵',
    hue: 195,
    blurb: 'You see the flags, the dials, the buoys. Your hands are on the wheel.',
  },
};

function resolveLine(line: DialogueLine, choices: Record<string, string>): string {
  for (const v of line.variants ?? []) {
    if (Object.entries(v.when).every(([k, val]) => choices[k] === val)) return v.text;
  }
  return line.text;
}

export default function TwoKeysGame({ socket, room, playerId }: GameClientProps) {
  const [state, setState] = useState<TwoKeysState | null>(null);
  const prevScene = useRef(-1);
  const prevAttempts = useRef(0);

  useEffect(() => {
    const onState = (s: unknown) => setState(s as TwoKeysState);
    socket.on('game:state', onState);
    socket.emit('game:sync');
    const removeUnlock = unlockAudioOnGesture();
    return () => {
      socket.off('game:state', onState);
      removeUnlock();
    };
  }, [socket]);

  // Scene-transition and failure sounds.
  useEffect(() => {
    if (!state) return;
    if (state.phase === 'scene' && prevScene.current === -1) {
      sfx.thunder(); // curtain up on the storm
    }
    if (state.sceneIndex !== prevScene.current && prevScene.current >= 0) {
      const left = CHAPTER_ONE.scenes[prevScene.current] as Scene | undefined;
      if (left?.type === 'puzzle' && left.kind === 'signal') sfx.radio();
      else if (left?.type === 'puzzle' && left.kind === 'dials') sfx.engine();
      else sfx.radio();
    }
    if (state.attempts > prevAttempts.current) {
      const scene = CHAPTER_ONE.scenes[state.sceneIndex] as Scene | undefined;
      if (scene?.type === 'puzzle' && scene.kind === 'route') sfx.scrape();
      else sfx.static_();
    }
    if (state.phase === 'done' && prevScene.current < CHAPTER_ONE.scenes.length) {
      sfx.dawn();
    }
    prevScene.current = state.phase === 'done' ? CHAPTER_ONE.scenes.length : state.sceneIndex;
    prevAttempts.current = state.attempts;
  }, [state]);

  if (!state) {
    return (
      <motion.p animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.6, repeat: Infinity }} className="text-cream-dim">
        raising the storm…
      </motion.p>
    );
  }

  const act = (type: string, payload?: unknown) => socket.emit('game:action', { type, payload });
  const role = state.yourRole;
  const partnerName =
    room.players.find((p) => p.id !== playerId)?.name ?? 'your partner';

  /* ── role select ── */
  if (state.phase === 'roles') {
    return (
      <div className="flex w-full max-w-2xl flex-col items-center gap-6">
        <p className="text-center text-sm leading-relaxed text-cream-dim">
          {CHAPTER_ONE.title} — <span className="italic">{CHAPTER_ONE.subtitle}</span>. Two places,
          one radio. Choose where you stand.
        </p>
        <div className="grid w-full gap-4 sm:grid-cols-2">
          {(Object.keys(ROLE_META) as TwoKeysRole[]).map((r) => {
            const meta = ROLE_META[r];
            const takenBy = state.roleNames[r];
            const isYours = role === r;
            const claimable = !takenBy && !role;
            return (
              <motion.button
                key={r}
                whileHover={claimable ? { y: -4 } : {}}
                whileTap={claimable ? { scale: 0.97 } : {}}
                disabled={!claimable}
                onClick={() => act(TWOKEYS_ACTIONS.claimRole, { role: r })}
                className={`accent-scope rounded-3xl border p-6 text-left transition-colors ${
                  isYours
                    ? 'border-mint/60 bg-mint/10'
                    : takenBy
                      ? 'border-ink-700 bg-ink-900/40 opacity-60'
                      : 'cursor-pointer border-ink-600 bg-ink-900/70 hover:border-ink-600/0 hover:bg-ink-800/80'
                }`}
                style={{ '--hue': meta.hue } as React.CSSProperties}
              >
                <p className="text-3xl">{meta.icon}</p>
                <p className="mt-2 font-display text-2xl font-semibold" style={{ color: 'var(--accent-soft)' }}>
                  {meta.title}
                </p>
                <p className="text-sm text-cream-dim italic">{meta.place}</p>
                <p className="mt-3 text-sm leading-relaxed text-cream-dim">{meta.blurb}</p>
                <p className="mt-3 text-sm font-medium">
                  {isYours ? '✓ you' : takenBy ? `claimed by ${takenBy}` : 'claim this post →'}
                </p>
              </motion.button>
            );
          })}
        </div>
        {role && <p className="text-sm text-cream-dim">waiting for {partnerName} to take their post…</p>}
      </div>
    );
  }

  /* ── epilogue ── */
  if (state.phase === 'done') {
    const mins = state.finishedAt ? Math.max(1, Math.round((state.finishedAt - state.startedAt) / 60000)) : 0;
    return (
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex w-full max-w-lg flex-col items-center gap-6 text-center"
      >
        <motion.p
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 160, damping: 16 }}
          className="text-5xl"
        >
          🌅
        </motion.p>
        <h2 className="font-display text-4xl font-semibold">The light held.</h2>
        <p className="leading-relaxed text-cream-dim">
          {CHAPTER_ONE.title} took the two of you{' '}
          <span className="text-cream">{mins} minute{mins === 1 ? '' : 's'}</span> and the Petrel
          came home{' '}
          <span className="text-cream">
            {state.hull >= 3 ? 'without a scratch' : `with ${3 - state.hull} scrape${3 - state.hull > 1 ? 's' : ''} to brag about`}
          </span>
          {state.choices['anchorage'] === 'cove' ? ' — anchored in the hidden cove.' : ' — tied off at the old pier.'}
        </p>
        <div className="rounded-2xl border border-ink-700 bg-ink-900/60 px-6 py-4">
          <p className="text-xs tracking-[0.3em] text-cream-dim uppercase">next</p>
          <p className="mt-1 font-display text-xl">
            Night Two — <span className="italic">The Fog</span> · coming soon
          </p>
          <p className="mt-1 text-xs text-cream-dim">the story remembers where you anchored.</p>
        </div>
      </motion.div>
    );
  }

  /* ── scenes ── */
  const scene = CHAPTER_ONE.scenes[state.sceneIndex] as Scene | undefined;
  if (!scene || !role) return null;
  const meta = ROLE_META[role];

  return (
    <div
      className="accent-scope flex w-full max-w-2xl flex-col items-center gap-6"
      style={{ '--hue': meta.hue } as React.CSSProperties}
    >
      <div className="flex w-full items-center justify-between text-xs tracking-[0.25em] text-cream-dim uppercase">
        <span style={{ color: 'var(--accent)' }}>
          {meta.icon} {meta.place}
        </span>
        <span>
          scene {state.sceneIndex + 1} / {CHAPTER_ONE.scenes.length}
        </span>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={state.sceneIndex}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          className="w-full"
        >
          {scene.type === 'dialogue' && (
            <DialogueScene
              lines={scene.lines}
              choices={state.choices}
              roleNames={state.roleNames}
              yourRole={role}
              readyCount={state.ready.length}
              youReady={state.ready.includes(playerId)}
              onReady={() => act(TWOKEYS_ACTIONS.ready)}
            />
          )}

          {scene.type === 'choice' &&
            (scene.chooser === role ? (
              <div className="flex flex-col items-center gap-5">
                <p className="text-center font-display text-2xl text-balance">{scene.prompt}</p>
                {scene.options.map((o) => (
                  <motion.button
                    key={o.id}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => act(TWOKEYS_ACTIONS.choose, { optionId: o.id })}
                    className="w-full max-w-md cursor-pointer rounded-2xl border border-ink-600 bg-ink-900/70 px-6 py-4 text-left leading-relaxed transition-colors hover:border-[var(--accent)]"
                  >
                    “{o.text}”
                  </motion.button>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 py-8 text-center">
                <motion.p
                  animate={{ opacity: [0.4, 1, 0.4] }}
                  transition={{ duration: 2, repeat: Infinity }}
                  className="text-2xl"
                >
                  📻
                </motion.p>
                <p className="text-sm text-cream-dim">
                  static… {state.roleNames[scene.chooser] ?? 'they'} is deciding what to say.
                </p>
              </div>
            ))}

          {scene.type === 'puzzle' && scene.kind === 'signal' && (
            <SignalPuzzle scene={scene} role={role} state={state} onSolve={(answer) => act(TWOKEYS_ACTIONS.solve, { answer })} />
          )}
          {scene.type === 'puzzle' && scene.kind === 'dials' && (
            <DialsPuzzle scene={scene} role={role} state={state} onSolve={(answer) => act(TWOKEYS_ACTIONS.solve, { answer })} />
          )}
          {scene.type === 'puzzle' && scene.kind === 'route' && (
            <RoutePuzzle scene={scene} role={role} state={state} onTurn={(side) => act(TWOKEYS_ACTIONS.turn, { side })} />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function DialogueScene({
  lines,
  choices,
  roleNames,
  yourRole,
  readyCount,
  youReady,
  onReady,
}: {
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
    if (shown >= lines.length) return;
    const t = setTimeout(() => setShown((s) => s + 1), 1500);
    return () => clearTimeout(t);
  }, [shown, lines.length]);

  const allShown = shown >= lines.length;

  return (
    <div className="flex w-full flex-col gap-3">
      {lines.slice(0, shown).map((line, i) => {
        const text = resolveLine(line, choices);
        if (line.speaker === 'narrator') {
          return (
            <motion.p
              key={i}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="px-4 py-2 text-center text-sm leading-relaxed text-cream-dim italic"
            >
              {text}
            </motion.p>
          );
        }
        const isYou = line.speaker === yourRole;
        const name = roleNames[line.speaker] ?? line.speaker;
        return (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            className={`max-w-[85%] rounded-2xl border px-4 py-3 ${
              line.speaker === 'keeper'
                ? 'self-start rounded-bl-sm border-[#d9b45a]/30 bg-[#d9b45a]/10'
                : 'self-end rounded-br-sm border-[#4cc3d9]/30 bg-[#4cc3d9]/10'
            }`}
          >
            <p className="text-xs font-semibold tracking-wider text-cream-dim uppercase">
              {ROLE_META[line.speaker].icon} {name}
              {isYou ? ' (you)' : ''}
            </p>
            <p className="mt-1 leading-relaxed">{text}</p>
          </motion.div>
        );
      })}
      {allShown && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-3 flex flex-col items-center gap-2">
          <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.95 }}
            disabled={youReady}
            onClick={onReady}
            className="cursor-pointer rounded-full border border-ink-600 bg-ink-900/70 px-7 py-3 text-sm font-semibold tracking-wide transition-colors hover:border-[var(--accent)] disabled:opacity-50"
          >
            {youReady ? 'standing by…' : '📻 Roger that'}
          </motion.button>
          <p className="text-xs text-cream-dim">{readyCount} / 2 standing by</p>
        </motion.div>
      )}
    </div>
  );
}
