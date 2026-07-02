import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { JoinErrorCode, Room } from '@parlor/shared';
import { getGame } from '@parlor/games';
import { getGameComponent } from '@parlor/games/client';
import { Button } from '../components/Button';
import { CodeTiles } from '../components/CodeTiles';
import { NameDialog } from '../components/NameDialog';
import { EmptySeat, PlayerBadge } from '../components/PlayerBadge';
import { clearSession, loadSession, saveSession } from '../lib/session';
import { getSocket } from '../lib/socket';

function GameSurface({
  gameId,
  room,
  playerId,
}: {
  gameId: string;
  room: Room;
  playerId: string;
}) {
  const GameComponent = getGameComponent(gameId);
  if (!GameComponent) {
    return <p className="text-cream-dim">This game has no client yet — coming soon.</p>;
  }
  return (
    <Suspense
      fallback={
        <motion.p
          animate={{ opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 1.6, repeat: Infinity }}
          className="text-cream-dim"
        >
          loading the game…
        </motion.p>
      }
    >
      <GameComponent socket={getSocket()} room={room} playerId={playerId} />
    </Suspense>
  );
}

const JOIN_ERRORS: Record<JoinErrorCode, string> = {
  ROOM_NOT_FOUND: 'That room does not exist (or has closed).',
  ROOM_FULL: 'This room is already full.',
  GAME_IN_PROGRESS: 'The game already started without you 😢',
  NAME_TAKEN: 'Someone in the room already has that name.',
  UNKNOWN_GAME: 'Unknown game.',
  INVALID_NAME: 'That name will not work — try another.',
};

export function RoomPage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const roomCode = code.toUpperCase();

  const [room, setRoom] = useState<Room | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [needsName, setNeedsName] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const attempted = useRef(false);

  const join = useCallback(
    (name: string, existingPlayerId?: string) => {
      setJoining(true);
      setJoinError(null);
      getSocket().emit('room:join', { code: roomCode, name, playerId: existingPlayerId }, (res) => {
        setJoining(false);
        if (res.ok && res.room && res.playerId) {
          saveSession(roomCode, { playerId: res.playerId, name });
          setPlayerId(res.playerId);
          setRoom(res.room);
          setNeedsName(false);
        } else {
          const message = JOIN_ERRORS[res.error ?? 'ROOM_NOT_FOUND'];
          if (res.error === 'NAME_TAKEN' || res.error === 'INVALID_NAME') {
            setJoinError(message);
            setNeedsName(true);
          } else {
            setFatalError(message);
          }
        }
      });
    },
    [roomCode]
  );

  useEffect(() => {
    const socket = getSocket();
    const onState = (r: Room) => {
      if (r.code === roomCode) setRoom(r);
    };
    socket.on('room:state', onState);

    // First entry: reclaim an existing seat or ask for a name.
    if (!attempted.current) {
      attempted.current = true;
      const session = loadSession(roomCode);
      if (session) {
        join(session.name, session.playerId);
      } else {
        setNeedsName(true);
      }
    }

    // If the socket drops and reconnects, quietly re-attach to our seat.
    const onReconnect = () => {
      const session = loadSession(roomCode);
      if (session) join(session.name, session.playerId);
    };
    socket.io.on('reconnect', onReconnect);

    return () => {
      socket.off('room:state', onState);
      socket.io.off('reconnect', onReconnect);
    };
  }, [roomCode, join]);

  const game = useMemo(() => (room ? getGame(room.gameId) : undefined), [room]);
  const isHost = room !== null && playerId === room.hostId;
  const canStart = room !== null && room.players.length >= room.minPlayers;

  const startGame = () => {
    getSocket().emit('room:start', () => {});
  };

  const leaveRoom = () => {
    getSocket().emit('room:leave');
    clearSession(roomCode);
    navigate('/');
  };

  if (fatalError) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-6 px-6 text-center">
        <p className="font-display text-3xl">🚪</p>
        <h1 className="font-display text-3xl font-semibold">{fatalError}</h1>
        <Link to="/">
          <Button variant="ghost">← Back to the games</Button>
        </Link>
      </main>
    );
  }

  return (
    <main
      className="accent-scope mx-auto flex min-h-screen max-w-3xl flex-col px-6 py-10"
      style={{ '--hue': game?.hue ?? 8 } as React.CSSProperties}
    >
      <header className="flex items-center justify-between">
        <Link to="/" className="text-sm text-cream-dim transition-colors hover:text-cream">
          ← all games
        </Link>
        {room && (
          <button
            onClick={leaveRoom}
            className="cursor-pointer text-sm text-cream-dim transition-colors hover:text-ember"
          >
            leave room
          </button>
        )}
      </header>

      <NameDialog
        open={needsName}
        title="Joining the room"
        subtitle={`Room ${roomCode}`}
        cta="Join"
        busy={joining}
        error={joinError}
        onSubmit={(name) => join(name)}
        onClose={() => navigate('/')}
      />

      {room && game && (
        <div className="flex flex-1 flex-col items-center justify-center gap-10 py-10 text-center">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
            <p
              className="text-sm font-semibold tracking-[0.3em] uppercase"
              style={{ color: 'var(--accent)' }}
            >
              {game.name}
            </p>
            <h1 className="mt-2 font-display text-4xl font-semibold text-balance">
              {room.status === 'lobby' ? game.tagline : 'Game on.'}
            </h1>
          </motion.div>

          {room.status === 'lobby' && (
            <>
              <CodeTiles code={room.code} />

              <div className="flex flex-wrap items-start justify-center gap-8">
                <AnimatePresence mode="popLayout">
                  {room.players.map((p) => (
                    <PlayerBadge
                      key={p.id}
                      player={p}
                      isHost={p.id === room.hostId}
                      isYou={p.id === playerId}
                    />
                  ))}
                </AnimatePresence>
                {Array.from({ length: room.maxPlayers - room.players.length }).map((_, i) => (
                  <EmptySeat key={`empty-${i}`} />
                ))}
              </div>

              {isHost ? (
                <div className="flex flex-col items-center gap-2">
                  <Button disabled={!canStart} onClick={startGame}>
                    {canStart ? `Start ${game.name}` : 'Waiting for your person…'}
                  </Button>
                  {!canStart && (
                    <p className="text-xs text-cream-dim">
                      send them the invite link — the room fills in live
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-cream-dim">
                  waiting for <span className="text-cream">the host</span> to start…
                </p>
              )}
            </>
          )}

          {room.status === 'playing' && playerId && (
            <GameSurface gameId={room.gameId} room={room} playerId={playerId} />
          )}
        </div>
      )}

      {!room && !needsName && !fatalError && (
        <div className="flex flex-1 items-center justify-center">
          <motion.p
            animate={{ opacity: [0.4, 1, 0.4] }}
            transition={{ duration: 1.6, repeat: Infinity }}
            className="text-cream-dim"
          >
            finding your room…
          </motion.p>
        </div>
      )}
    </main>
  );
}
