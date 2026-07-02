import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@parlor/shared';

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const SERVER_URL: string = import.meta.env.VITE_SERVER_URL ?? 'http://localhost:3001';

let socket: AppSocket | null = null;

/** Lazily-created singleton socket, shared across pages. */
export function getSocket(): AppSocket {
  if (!socket) {
    socket = io(SERVER_URL, {
      transports: ['websocket'],
      reconnectionDelayMax: 5000,
    });
  }
  return socket;
}
