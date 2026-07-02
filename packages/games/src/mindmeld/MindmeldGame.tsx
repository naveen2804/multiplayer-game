import { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { AnimatePresence, motion } from 'framer-motion';
import type { GameClientProps } from '../client';
import { MINDMELD_ACTIONS, MINDMELD_TIMINGS, type MindmeldState } from './types';

/** Ticks while `active`, so countdowns/timers re-render smoothly. */
function useNow(active: boolean, intervalMs = 100): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [active, intervalMs]);
  return now;
}

function TimerBar({ endsAt, durationMs }: { endsAt: number; durationMs: number }) {
  const now = useNow(true, 100);
  const remaining = Math.max(0, endsAt - now);
  const fraction = durationMs > 0 ? remaining / durationMs : 0;
  const urgent = remaining < 6000;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink-700">
      <div
        className={`h-full rounded-full transition-colors ${urgent ? 'bg-ember' : 'bg-mint'}`}
        style={{ width: `${fraction * 100}%`, transition: 'width 100ms linear' }}
      />
    </div>
  );
}

function AnswerCard({
  label,
  answer,
  matched,
  delay,
}: {
  label: string;
  answer: string;
  matched: boolean;
  delay: number;
}) {
  return (
    <motion.div
      initial={{ rotateY: 90, opacity: 0 }}
      animate={{ rotateY: 0, opacity: 1 }}
      transition={{ delay, type: 'spring', stiffness: 200, damping: 20 }}
      className={`min-w-40 flex-1 rounded-2xl border p-5 text-center ${
        matched
          ? 'border-mint/60 bg-mint/10 shadow-[0_0_40px_-10px_rgba(110,231,199,0.5)]'
          : 'border-ink-600 bg-ink-800/80'
      }`}
    >
      <p className="text-xs tracking-wider text-cream-dim uppercase">{label}</p>
      <p className="mt-2 font-display text-2xl font-semibold break-words">
        {answer || <span className="text-cream-dim/50 italic">said nothing…</span>}
      </p>
    </motion.div>
  );
}

export default function MindmeldGame({ socket, room, playerId }: GameClientProps) {
  const [state, setState] = useState<MindmeldState | null>(null);
  const [draft, setDraft] = useState('');
  const [locked, setLocked] = useState(false);
  const confettiRound = useRef(0);

  const partner = room.players.find((p) => p.id !== playerId);

  useEffect(() => {
    const onState = (s: unknown) => setState(s as MindmeldState);
    socket.on('game:state', onState);
    socket.emit('game:sync'); // catch up if the start broadcast beat the mount
    return () => {
      socket.off('game:state', onState);
    };
  }, [socket]);

  // Reset local input at the start of each round; fire confetti on a match.
  useEffect(() => {
    if (!state) return;
    if (state.phase === 'countdown') {
      setDraft('');
      setLocked(false);
    }
    if (state.phase === 'reveal' && state.current?.matched && confettiRound.current !== state.round) {
      confettiRound.current = state.round;
      confetti({
        particleCount: 90,
        spread: 75,
        origin: { y: 0.6 },
        colors: ['#6ee7c7', '#ff5d4d', '#a78bfa', '#f6f1e7'],
      });
    }
  }, [state]);

  const now = useNow(state?.phase === 'countdown');

  if (!state) {
    return (
      <motion.p
        animate={{ opacity: [0.4, 1, 0.4] }}
        transition={{ duration: 1.6, repeat: Infinity }}
        className="text-cream-dim"
      >
        syncing minds…
      </motion.p>
    );
  }

  const submit = () => {
    const text = draft.trim();
    if (!text || locked) return;
    setLocked(true);
    socket.emit('game:action', { type: MINDMELD_ACTIONS.answer, payload: { text } });
  };

  const partnerLocked = partner ? state.submitted.includes(partner.id) : false;
  const youLocked = locked || state.submitted.includes(playerId);

  return (
    <div className="flex w-full max-w-xl flex-col items-center gap-6">
      {/* Score strip */}
      <div className="flex w-full items-center justify-between text-sm text-cream-dim">
        <span>
          round <span className="font-semibold text-cream">{state.round}</span> / {state.totalRounds}
        </span>
        <motion.span
          key={state.score}
          initial={{ scale: 1.6, color: '#6ee7c7' }}
          animate={{ scale: 1, color: '#b9b2a8' }}
          transition={{ type: 'spring', stiffness: 300, damping: 16 }}
        >
          melds <span className="font-semibold">{state.score}</span>
        </motion.span>
      </div>

      <AnimatePresence mode="wait">
        {state.phase === 'countdown' && (
          <motion.div
            key="countdown"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 1.4 }}
            className="flex flex-col items-center gap-4 py-12"
          >
            <p className="text-sm tracking-[0.3em] text-cream-dim uppercase">get in sync</p>
            <motion.p
              key={Math.ceil(Math.max(0, state.phaseEndsAt - now) / 1000)}
              initial={{ scale: 2.2, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="font-display text-8xl font-bold text-ember"
            >
              {Math.max(1, Math.ceil((state.phaseEndsAt - now) / 1000))}
            </motion.p>
          </motion.div>
        )}

        {state.phase === 'answering' && (
          <motion.div
            key={`answering-${state.round}`}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="flex w-full flex-col items-center gap-6"
          >
            <h2 className="text-center font-display text-4xl font-semibold text-balance">
              {state.prompt}
            </h2>
            <TimerBar endsAt={state.phaseEndsAt} durationMs={MINDMELD_TIMINGS.answering} />
            {!youLocked ? (
              <form
                className="flex w-full gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  submit();
                }}
              >
                <input
                  autoFocus
                  maxLength={60}
                  placeholder="What are they thinking too?"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  className="w-full rounded-2xl border border-ink-600 bg-ink-900/70 px-5 py-3.5 text-cream placeholder:text-cream-dim/60 outline-none focus:border-ember/70"
                />
                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.95 }}
                  disabled={!draft.trim()}
                  className="cursor-pointer rounded-2xl bg-gradient-to-br from-ember to-[hsl(28,95%,58%)] px-6 font-semibold text-ink-950 disabled:opacity-40"
                >
                  Lock in
                </motion.button>
              </form>
            ) : (
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="rounded-2xl border border-mint/40 bg-mint/10 px-6 py-4 text-center"
              >
                <p className="font-display text-xl">“{state.yourAnswer || draft}”</p>
                <p className="mt-1 text-sm text-cream-dim">locked in ✓</p>
              </motion.div>
            )}
            <p className="text-sm text-cream-dim">
              {partnerLocked
                ? `${partner?.name ?? 'Partner'} is locked in…`
                : `${partner?.name ?? 'Partner'} is thinking…`}
            </p>
          </motion.div>
        )}

        {state.phase === 'reveal' && state.current && (
          <motion.div
            key={`reveal-${state.round}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex w-full flex-col items-center gap-6"
          >
            <p className="text-center text-sm text-cream-dim">{state.current.prompt}</p>
            <div className="flex w-full flex-wrap gap-4" style={{ perspective: 800 }}>
              <AnswerCard
                label="you"
                answer={state.current.answers[playerId] ?? ''}
                matched={state.current.matched}
                delay={0.2}
              />
              <AnswerCard
                label={partner?.name ?? 'partner'}
                answer={partner ? (state.current.answers[partner.id] ?? '') : ''}
                matched={state.current.matched}
                delay={0.55}
              />
            </div>
            <motion.p
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.9, type: 'spring', stiffness: 260, damping: 14 }}
              className={`font-display text-3xl font-bold ${
                state.current.matched ? 'text-mint' : 'text-cream-dim'
              }`}
            >
              {state.current.matched ? 'MINDMELD! ✦' : 'not this time'}
            </motion.p>
          </motion.div>
        )}

        {state.phase === 'gameover' && (
          <motion.div
            key="gameover"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex w-full flex-col items-center gap-6"
          >
            <div className="text-center">
              <p className="text-sm tracking-[0.3em] text-cream-dim uppercase">final sync</p>
              <p className="mt-2 font-display text-6xl font-bold text-ember">
                {state.score}<span className="text-3xl text-cream-dim"> / {state.totalRounds}</span>
              </p>
              <p className="mt-2 text-cream-dim">
                {state.score >= 6
                  ? 'one brain, two bodies 🧠'
                  : state.score >= 4
                    ? 'dangerously in sync'
                    : state.score >= 2
                      ? 'getting there — rematch?'
                      : 'beautiful strangers ✨'}
              </p>
            </div>

            <div className="w-full space-y-2">
              {state.history.map((r) => (
                <div
                  key={r.round}
                  className="flex items-center gap-3 rounded-xl border border-ink-700 bg-ink-900/60 px-4 py-2.5 text-sm"
                >
                  <span className={r.matched ? 'text-mint' : 'text-cream-dim/50'}>
                    {r.matched ? '✦' : '·'}
                  </span>
                  <span className="flex-1 truncate text-cream-dim">{r.prompt}</span>
                  <span className="truncate font-medium">
                    {Object.values(r.answers)
                      .map((a) => a || '—')
                      .join('  /  ')}
                  </span>
                </div>
              ))}
            </div>

            {playerId === room.hostId ? (
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => socket.emit('game:action', { type: MINDMELD_ACTIONS.playAgain })}
                className="cursor-pointer rounded-full bg-gradient-to-br from-ember to-[hsl(28,95%,58%)] px-8 py-3 font-semibold text-ink-950"
              >
                Play again
              </motion.button>
            ) : (
              <p className="text-sm text-cream-dim">the host can start a rematch…</p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
