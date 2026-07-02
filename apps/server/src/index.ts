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
import { RoomManager } from './roomManager.js';

const PORT = Number(process.env.PORT ?? 3001);
const CORS_ORIGIN = process.env.CORS_ORIGIN ?? '*';

const app = express();
app.use(cors({ origin: CORS_ORIGIN }));
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.roomCount, uptime: process.uptime() });
});

app.get('/api/games', (_req, res) => {
  res.json(GAMES);
});

const httpServer = createServer(app);
const io = new Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>(httpServer, {
  cors: { origin: CORS_ORIGIN },
});

const rooms = new RoomManager();

io.on('connection', (socket) => {
  const broadcastRoom = (code: string) => {
    const room = rooms.get(code);
    if (room) io.to(code).emit('room:state', room);
  };

  socket.on('room:create', ({ gameId, name }, ack) => {
    const result = rooms.create(gameId, name);
    if (!result.ok) return ack({ ok: false, error: result.error });
    socket.data.roomCode = result.room.code;
    socket.data.playerId = result.player.id;
    socket.join(result.room.code);
    ack({ ok: true, room: result.room, playerId: result.player.id });
  });

  socket.on('room:join', ({ code, name, playerId }, ack) => {
    const result = rooms.join(code, name, playerId);
    if (!result.ok) return ack({ ok: false, error: result.error });
    socket.data.roomCode = result.room.code;
    socket.data.playerId = result.player.id;
    socket.join(result.room.code);
    ack({ ok: true, room: result.room, playerId: result.player.id });
    broadcastRoom(result.room.code);
  });

  socket.on('room:start', (ack) => {
    const { roomCode, playerId } = socket.data;
    if (!roomCode || !playerId) return ack({ ok: false, error: 'ROOM_NOT_FOUND' });
    const result = rooms.start(roomCode, playerId);
    if (!result.ok) return ack({ ok: false, error: result.error });
    ack({ ok: true, room: result.room });
    broadcastRoom(roomCode);
  });

  socket.on('room:leave', () => {
    const { roomCode, playerId } = socket.data;
    if (!roomCode || !playerId) return;
    socket.leave(roomCode);
    rooms.leave(roomCode, playerId);
    broadcastRoom(roomCode);
    socket.data.roomCode = undefined;
    socket.data.playerId = undefined;
  });

  socket.on('disconnect', () => {
    const { roomCode, playerId } = socket.data;
    if (!roomCode || !playerId) return;
    rooms.markDisconnected(roomCode, playerId);
    broadcastRoom(roomCode);
  });
});

httpServer.listen(PORT, () => {
  console.log(`[parlor] server listening on http://localhost:${PORT}`);
});
