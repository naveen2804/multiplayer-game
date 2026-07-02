import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link, useParams } from 'react-router-dom';
import { getGame } from '@parlor/games';
import { sfx, unlockAudioOnGesture } from '@parlor/games/sfx';
import { api, ApiError, type CloserHistoryDay, type CloserToday, type SpaceInfo } from '../lib/api';
import { loadSpaceIdentity, saveSpaceIdentity } from '../lib/session';
import { Button } from '../components/Button';
import { NameDialog } from '../components/NameDialog';

const POLL_MS = 30_000;

export function SpacePage() {
  const { slug = '' } = useParams();
  const [identity, setIdentity] = useState(() => loadSpaceIdentity(slug));
  const [space, setSpace] = useState<SpaceInfo | null>(null);
  const [today, setToday] = useState<CloserToday | null>(null);
  const [history, setHistory] = useState<CloserHistoryDay[]>([]);
  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [revealedDate, setRevealedDate] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const info = await api.getSpace(slug);
      setSpace(info);
      if (identity) {
        const t = await api.closerToday(slug, identity.playerId);
        setToday((prev) => {
          // Chime exactly once when the reveal happens while we're looking.
          if (t.partnerAnswer && t.yourAnswer && prev && !prev.partnerAnswer) {
            sfx.reveal();
            setRevealedDate(t.date);
          }
          return t;
        });
        const h = await api.closerHistory(slug, identity.playerId);
        setHistory(h.history);
      }
    } catch (e) {
      if (e instanceof ApiError && e.code === 'SPACE_NOT_FOUND') {
        setFatal('This space does not exist (or was retired).');
      } else if (e instanceof ApiError && e.code === 'DB_NOT_CONFIGURED') {
        setFatal('The server has no database configured — see the README to set one up.');
      } else if (e instanceof ApiError && e.code === 'NOT_A_MEMBER') {
        setIdentity(null); // stale identity (e.g. DB was reset) — rejoin
      }
    }
  }, [slug, identity]);

  useEffect(() => {
    void refresh();
    const t = setInterval(() => void refresh(), POLL_MS);
    const removeUnlock = unlockAudioOnGesture();
    return () => {
      clearInterval(t);
      removeUnlock();
    };
  }, [refresh]);

  const join = async (name: string) => {
    setJoinError(null);
    try {
      const res = await api.joinSpace(slug, name);
      const id = { playerId: res.playerId, name };
      saveSpaceIdentity(slug, id);
      setIdentity(id);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'SPACE_FULL') {
        setFatal('Both seats in this space are already taken.');
      } else {
        setJoinError('Could not join — try again?');
      }
    }
  };

  const submit = async () => {
    const text = draft.trim();
    if (!text || !identity || submitting) return;
    setSubmitting(true);
    try {
      await api.closerAnswer(slug, identity.playerId, text);
      sfx.lockIn();
      await refresh();
    } catch {
      // ALREADY_ANSWERED or transient — refresh shows the truth either way.
      await refresh();
    } finally {
      setSubmitting(false);
    }
  };

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* code is visible in the URL anyway */
    }
  };

  const game = getGame('closer');
  const partner = space?.players.find((p) => p.id !== identity?.playerId);
  const bothRevealed = !!today?.yourAnswer && !!today?.partnerAnswer;

  if (fatal) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-6 px-6 text-center">
        <p className="font-display text-3xl">🕯️</p>
        <h1 className="max-w-md font-display text-3xl font-semibold text-balance">{fatal}</h1>
        <Link to="/">
          <Button variant="ghost">← Back to the games</Button>
        </Link>
      </main>
    );
  }

  return (
    <main
      className="accent-scope mx-auto flex min-h-screen max-w-2xl flex-col px-6 py-10"
      style={{ '--hue': game?.hue ?? 258 } as React.CSSProperties}
    >
      <header className="flex items-center justify-between">
        <Link to="/" className="text-sm text-cream-dim transition-colors hover:text-cream">
          ← all games
        </Link>
        {today && (
          <div className="flex items-center gap-1.5 text-sm">
            <motion.span
              key={today.streak}
              initial={{ scale: 1.5 }}
              animate={{ scale: 1 }}
              className="text-lg"
            >
              🔥
            </motion.span>
            <span className="font-semibold">{today.streak}</span>
            <span className="text-cream-dim">day streak</span>
          </div>
        )}
      </header>

      <NameDialog
        open={!identity && !fatal}
        title="Claim your seat"
        subtitle="This space has two seats and belongs to whoever fills them — bookmark it."
        cta="I'm in"
        error={joinError}
        onSubmit={(name) => void join(name)}
        onClose={() => {}}
      />

      <div className="flex flex-1 flex-col items-center gap-8 py-10">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center"
        >
          <p
            className="text-sm font-semibold tracking-[0.3em] uppercase"
            style={{ color: 'var(--accent)' }}
          >
            Closer
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-balance">
            {today ? 'Today’s question' : 'One question a day, answered by both of you'}
          </h1>
          {space && partner === undefined && identity && (
            <button
              onClick={copyInvite}
              className="mt-3 cursor-pointer text-sm text-cream-dim underline-offset-4 transition-colors hover:text-cream hover:underline"
            >
              {copied ? '✓ link copied — send it over' : 'the second seat is empty — tap to copy the invite link'}
            </button>
          )}
        </motion.div>

        {today && (
          <motion.section
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="w-full rounded-3xl border border-ink-700 bg-ink-900/70 p-8 backdrop-blur-md"
          >
            <p className="font-display text-2xl leading-snug font-semibold text-balance">
              {today.question}
            </p>

            <div className="mt-6">
              {!today.yourAnswer ? (
                <div className="flex flex-col gap-3">
                  <textarea
                    rows={3}
                    maxLength={1000}
                    placeholder="Take your time — they only see it once you both answer."
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    className="w-full resize-none rounded-2xl border border-ink-600 bg-ink-950/60 px-5 py-4 text-cream placeholder:text-cream-dim/50 outline-none focus:border-lilac/70"
                  />
                  <Button disabled={!draft.trim() || submitting} onClick={() => void submit()}>
                    {submitting ? 'Sealing…' : 'Seal my answer'}
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  <AnswerBlock label="you" text={today.yourAnswer} />
                  {bothRevealed ? (
                    <motion.div
                      initial={
                        revealedDate === today.date ? { opacity: 0, scale: 0.94 } : false
                      }
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ type: 'spring', stiffness: 180, damping: 20 }}
                    >
                      <AnswerBlock label={partner?.name ?? 'them'} text={today.partnerAnswer!} accent />
                    </motion.div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-ink-600 px-5 py-6 text-center">
                      <motion.p
                        animate={{ opacity: [0.5, 1, 0.5] }}
                        transition={{ duration: 2.4, repeat: Infinity }}
                        className="text-2xl"
                      >
                        ✉️
                      </motion.p>
                      <p className="mt-2 text-sm text-cream-dim">
                        {today.partnerAnswered
                          ? 'Their answer is sealed — it opens the moment you answer.'
                          : `Sealed until ${partner?.name ?? 'the other player'} answers too.`}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.section>
        )}

        {history.length > 0 && (
          <section className="w-full">
            <h2 className="mb-3 text-sm tracking-[0.25em] text-cream-dim uppercase">
              your archive
            </h2>
            <div className="space-y-3">
              <AnimatePresence>
                {history.map((day) => (
                  <motion.details
                    key={day.date}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="group rounded-2xl border border-ink-700 bg-ink-900/50 px-5 py-4"
                  >
                    <summary className="cursor-pointer list-none">
                      <span className="text-xs text-cream-dim">{day.date}</span>
                      <p className="mt-0.5 font-display text-lg">{day.question}</p>
                    </summary>
                    <div className="mt-4 space-y-3">
                      <AnswerBlock label="you" text={day.yours} />
                      <AnswerBlock label={partner?.name ?? 'them'} text={day.partners} accent />
                    </div>
                  </motion.details>
                ))}
              </AnimatePresence>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

function AnswerBlock({ label, text, accent }: { label: string; text: string; accent?: boolean }) {
  return (
    <div
      className={`rounded-2xl px-5 py-4 ${
        accent ? 'border border-lilac/30 bg-lilac/10' : 'bg-ink-950/60'
      }`}
    >
      <p className="text-xs tracking-wider text-cream-dim uppercase">{label}</p>
      <p className="mt-1 leading-relaxed whitespace-pre-wrap">{text}</p>
    </div>
  );
}
