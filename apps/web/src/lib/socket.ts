import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@parlor/shared';
import { SERVER_URL } from './api';

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: AppSocket | null = null;

/** Lazily-created singleton socket, shared across pages. */
export function getSocket(): AppSocket {
  if (!socket) {
    const opts = { transports: ['websocket'] as ['websocket'], reconnectionDelayMax: 5000 };
    // Empty SERVER_URL = connect to the page's own origin (dev proxy).
    socket = SERVER_URL ? io(SERVER_URL, opts) : io(opts);
  }
  return socket;
}
