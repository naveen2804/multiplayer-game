import { useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import type { GameManifest } from '@parlor/shared';
import { APP_NAME } from '@parlor/shared';
import { GAMES } from '@parlor/games';
import { api, ApiError } from '../lib/api';
import { Button } from '../components/Button';
import { GameCard } from '../components/GameCard';
import { NameDialog } from '../components/NameDialog';
import { TextInput } from '../components/TextInput';
import { loadLastSpace, saveSession } from '../lib/session';
import { getSocket } from '../lib/socket';

export function HomePage() {
  const navigate = useNavigate();
  const [selectedGame, setSelectedGame] = useState<GameManifest | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [asyncError, setAsyncError] = useState<string | null>(null);

  const createRoom = (name: string) => {
    if (!selectedGame) return;
    setCreating(true);
    setCreateError(null);
    getSocket().emit('room:create', { gameId: selectedGame.id, name }, (res) => {
      setCreating(false);
      if (res.ok && res.room && res.playerId) {
        saveSession(res.room.code, { playerId: res.playerId, name });
        navigate(`/room/${res.room.code}`);
      } else {
        setCreateError('Could not reach the server — is it running?');
      }
    });
  };

  const onPlay = async (game: GameManifest) => {
    if (game.mode === 'realtime') {
      setSelectedGame(game);
      return;
    }
    // Async games live in a Duo Space: reuse this browser's space, else create.
    setAsyncError(null);
    const existing = loadLastSpace();
    if (existing) {
      navigate(`/space/${existing}`);
      return;
    }
    try {
      const { slug } = await api.createSpace();
      navigate(`/space/${slug}`);
    } catch (e) {
      setAsyncError(
        e instanceof ApiError && e.code === 'DB_NOT_CONFIGURED'
          ? 'Closer needs the database set up — see the README (DATABASE_URL).'
          : 'Could not reach the server — is it running?'
      );
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-6 pt-16 pb-24 sm:pt-24">
      <motion.header
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 100, damping: 18 }}
        className="text-center"
      >
        <p className="text-sm tracking-[0.35em] text-cream-dim uppercase">{APP_NAME}</p>
        <h1 className="mx-auto mt-4 max-w-2xl font-display text-5xl leading-tight font-semibold text-balance sm:text-6xl">
          Little games to play{' '}
          <span className="bg-gradient-to-r from-ember via-[hsl(28,95%,62%)] to-lilac bg-clip-text text-transparent italic">
            together
          </span>
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-lg text-cream-dim">
          Pick a game, share one link — a friend, a partner, soon a whole group. Across the room
          or across the world. No accounts, no installs.
        </p>
      </motion.header>

      <motion.section
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.35 }}
        className="mx-auto mt-10 flex max-w-md items-center gap-3"
      >
        <TextInput
          placeholder="Have a code? Enter it"
          value={joinCode}
          maxLength={5}
          onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && joinCode.length === 5) navigate(`/room/${joinCode}`);
          }}
          className="text-center font-display text-xl tracking-[0.4em] uppercase"
        />
        <Button
          variant="ghost"
          disabled={joinCode.length !== 5}
          onClick={() => navigate(`/room/${joinCode}`)}
        >
          Join
        </Button>
      </motion.section>

      <section className="mt-16 grid gap-6 sm:grid-cols-2">
        {GAMES.map((game, i) => (
          <GameCard key={game.id} game={game} index={i} onPlay={(g) => void onPlay(g)} />
        ))}
      </section>
      {asyncError && <p className="mt-4 text-center text-sm text-ember">{asyncError}</p>}

      <NameDialog
        open={selectedGame !== null}
        title={selectedGame ? `Host ${selectedGame.name}` : ''}
        subtitle="You'll get a code the other player can join with."
        cta="Create room"
        busy={creating}
        error={createError}
        onSubmit={createRoom}
        onClose={() => setSelectedGame(null)}
      />
    </main>
  );
}
