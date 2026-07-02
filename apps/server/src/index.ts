import './env.js'; // must stay first — see env.ts
import { createServer } from 'node:http';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import type {
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketData,
} from '@parlor/shared';
import { GAMES } from '@parlor/games';
import { getSessionFactory, type GameSession } from '@parlor/games/server';
import { closerRouter } from './closer.js';
import { migrate, sql } from './db.js';
import { RoomManager } from './roomManager.js';

const PORT = Number(process.env.PORT ?? 3001);
const CORS_ORIGIN = process.env.CORS_ORIGIN ?? '*';

const app = express();
app.use(cors({ origin: CORS_ORIGIN }));
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.roomCount, db: sql !== null, uptime: process.uptime() });
});

app.get('/api/games', (_req, res) => {
  res.json(GAMES);
});

app.use('/api', closerRouter);

// JSON error responses for anything the async route wrapper catches.
app.use(
  (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[parlor] api error:', err);
    res.status(500).json({ error: 'INTERNAL' });
  }
);

const httpServer = createServer(app);
const io = new Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>(httpServer, {
  cors: { origin: CORS_ORIGIN },
});

/** Live game sessions by room code; created on room:start, destroyed with the room. */
const sessions = new Map<string, GameSession>();
/** playerId → current socket id, for per-player (filtered) game state emits. */
const socketsByPlayer = new Map<string, string>();

const rooms = new RoomManager((code) => {
  sessions.get(code)?.destroy();
  sessions.delete(code);
});

function emitGameState(code: string, getState: (playerId: string) => unknown) {
  const room = rooms.get(code);
  if (!room) return;
  for (const player of room.players) {
    const socketId = socketsByPlayer.get(player.id);
    if (socketId) io.to(socketId).emit('game:state', getState(player.id));
  }
}

io.on('connection', (socket) => {
  const broadcastRoom = (code: string) => {
    const room = rooms.get(code);
    if (room) io.to(code).emit('room:state', room);
  };

  const bind = (code: string, playerId: string) => {
    socket.data.roomCode = code;
    socket.data.playerId = playerId;
    socketsByPlayer.set(playerId, socket.id);
    socket.join(code);
  };

  socket.on('room:create', ({ gameId, name }, ack) => {
    const result = rooms.create(gameId, name);
    if (!result.ok) return ack({ ok: false, error: result.error });
    bind(result.room.code, result.player.id);
    ack({ ok: true, room: result.room, playerId: result.player.id });
  });

  socket.on('room:join', ({ code, name, playerId }, ack) => {
    const result = rooms.join(code, name, playerId);
    if (!result.ok) return ack({ ok: false, error: result.error });
    bind(result.room.code, result.player.id);
    ack({ ok: true, room: result.room, playerId: result.player.id });
    broadcastRoom(result.room.code);
    // Mid-game reconnect: catch the returning player up immediately.
    const session = sessions.get(result.room.code);
    if (session) socket.emit('game:state', session.getStateForPlayer(result.player.id));
  });

  socket.on('room:start', (ack) => {
    const { roomCode, playerId } = socket.data;
    if (!roomCode || !playerId) return ack({ ok: false, error: 'ROOM_NOT_FOUND' });
    const result = rooms.start(roomCode, playerId);
    if (!result.ok) return ack({ ok: false, error: result.error });
    ack({ ok: true, room: result.room });
    broadcastRoom(roomCode);

    if (!sessions.has(roomCode)) {
      const factory = getSessionFactory(result.room.gameId);
      if (factory) {
        const session = factory({
          room: result.room,
          emit: (getState) => emitGameState(roomCode, getState),
        });
        sessions.set(roomCode, session);
        session.start();
      }
    }
  });

  socket.on('game:action', (action) => {
    const { roomCode, playerId } = socket.data;
    if (!roomCode || !playerId) return;
    sessions.get(roomCode)?.onAction(playerId, action);
  });

  socket.on('game:sync', () => {
    const { roomCode, playerId } = socket.data;
    if (!roomCode || !playerId) return;
    const session = sessions.get(roomCode);
    if (session) socket.emit('game:state', session.getStateForPlayer(playerId));
  });

  socket.on('room:leave', () => {
    const { roomCode, playerId } = socket.data;
    if (!roomCode || !playerId) return;
    socket.leave(roomCode);
    if (socketsByPlayer.get(playerId) === socket.id) socketsByPlayer.delete(playerId);
    rooms.leave(roomCode, playerId);
    broadcastRoom(roomCode);
    socket.data.roomCode = undefined;
    socket.data.playerId = undefined;
  });

  socket.on('disconnect', () => {
    const { roomCode, playerId } = socket.data;
    if (!roomCode || !playerId) return;
    // A newer socket may have already reclaimed this seat — don't clobber it.
    if (socketsByPlayer.get(playerId) !== socket.id) return;
    socketsByPlayer.delete(playerId);
    rooms.markDisconnected(roomCode, playerId);
    broadcastRoom(roomCode);
  });
});

migrate()
  .then(() => {
    if (sql) console.log('[parlor] database connected, schema ready');
    else console.log('[parlor] no DATABASE_URL — async games (Closer) disabled');
    httpServer.listen(PORT, () => {
      console.log(`[parlor] server listening on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('[parlor] database migration failed:', err);
    process.exit(1);
  });
