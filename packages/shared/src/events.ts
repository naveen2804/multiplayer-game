import type { GameAction, Room } from './types.js';

export type JoinErrorCode =
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'GAME_IN_PROGRESS'
  | 'NAME_TAKEN'
  | 'UNKNOWN_GAME'
  | 'INVALID_NAME';

export interface RoomAck {
  ok: boolean;
  error?: JoinErrorCode;
  room?: Room;
  /** The id assigned (or re-confirmed) for this client's player. */
  playerId?: string;
}

export interface ClientToServerEvents {
  'room:create': (
    args: { gameId: string; name: string },
    ack: (res: RoomAck) => void
  ) => void;
  'room:join': (
    args: { code: string; name: string; playerId?: string },
    ack: (res: RoomAck) => void
  ) => void;
  'room:leave': () => void;
  'room:start': (ack: (res: RoomAck) => void) => void;
  'game:action': (action: GameAction) => void;
  /** Ask the server to re-send this player's current game state (e.g. on mount). */
  'game:sync': () => void;
}

export interface ServerToClientEvents {
  'room:state': (room: Room) => void;
  /** Per-player view of game state; filtered server-side for hidden info. */
  'game:state': (state: unknown) => void;
  'room:closed': (reason: string) => void;
}

export interface InterServerEvents {}

export interface SocketData {
  roomCode?: string;
  playerId?: string;
}
