import { randomUUID } from 'node:crypto';
import type { JoinErrorCode, Player, Room } from '@parlor/shared';
import { getGame } from '@parlor/games';

/** Unambiguous alphabet: no 0/O, 1/I/L, or vowels that spell accidental words. */
const CODE_ALPHABET = 'BCDFGHJKMNPQRSTVWXYZ23456789';
const CODE_LENGTH = 5;

/** Rooms where every player has been disconnected longer than this get swept. */
const ABANDONED_ROOM_TTL_MS = 30 * 60 * 1000;
const SWEEP_INTERVAL_MS = 5 * 60 * 1000;

type JoinResult =
  | { ok: true; room: Room; player: Player }
  | { ok: false; error: JoinErrorCode };

/**
 * In-memory room store. Deliberately shaped like a plain CRUD-ish service so a
 * Redis-backed implementation can replace it without touching socket handlers.
 */
export class RoomManager {
  private rooms = new Map<string, Room>();
  private lastSeenAllDisconnected = new Map<string, number>();

  /** Fires whenever a room ceases to exist, so callers can clean up sessions. */
  constructor(private onRoomRemoved?: (code: string) => void) {
    setInterval(() => this.sweepAbandoned(), SWEEP_INTERVAL_MS).unref();
  }

  private generateCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < CODE_LENGTH; i++) {
        code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
  }

  create(gameId: string, hostName: string): JoinResult {
    const game = getGame(gameId);
    if (!game) return { ok: false, error: 'UNKNOWN_GAME' };
    const name = hostName.trim();
    if (!name || name.length > 24) return { ok: false, error: 'INVALID_NAME' };

    const player: Player = {
      id: randomUUID(),
      name,
      connected: true,
      joinedAt: Date.now(),
    };
    const room: Room = {
      code: this.generateCode(),
      gameId,
      status: 'lobby',
      hostId: player.id,
      players: [player],
      minPlayers: game.minPlayers,
      maxPlayers: game.maxPlayers,
      createdAt: Date.now(),
    };
    this.rooms.set(room.code, room);
    return { ok: true, room, player };
  }

  join(code: string, rawName: string, existingPlayerId?: string): JoinResult {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };

    // Reconnect path: reclaim an existing seat (page refresh, dropped socket).
    if (existingPlayerId) {
      const seat = room.players.find((p) => p.id === existingPlayerId);
      if (seat) {
        seat.connected = true;
        this.lastSeenAllDisconnected.delete(room.code);
        return { ok: true, room, player: seat };
      }
    }

    if (room.status !== 'lobby') return { ok: false, error: 'GAME_IN_PROGRESS' };
    if (room.players.length >= room.maxPlayers) return { ok: false, error: 'ROOM_FULL' };

    const name = rawName.trim();
    if (!name || name.length > 24) return { ok: false, error: 'INVALID_NAME' };
    if (room.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      return { ok: false, error: 'NAME_TAKEN' };
    }

    const player: Player = {
      id: randomUUID(),
      name,
      connected: true,
      joinedAt: Date.now(),
    };
    room.players.push(player);
    return { ok: true, room, player };
  }

  get(code: string): Room | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  start(code: string, playerId: string): JoinResult {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };
    if (room.hostId !== playerId || room.players.length < room.minPlayers) {
      return { ok: false, error: 'GAME_IN_PROGRESS' };
    }
    room.status = 'playing';
    const player = room.players.find((p) => p.id === playerId)!;
    return { ok: true, room, player };
  }

  /** Explicit leave: remove the seat. In the lobby the host role passes on. */
  leave(code: string, playerId: string): Room | undefined {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return undefined;
    room.players = room.players.filter((p) => p.id !== playerId);
    if (room.players.length === 0) {
      this.rooms.delete(room.code);
      this.lastSeenAllDisconnected.delete(room.code);
      this.onRoomRemoved?.(room.code);
      return undefined;
    }
    if (room.hostId === playerId) room.hostId = room.players[0].id;
    return room;
  }

  /** Socket drop: keep the seat so the player can reconnect. */
  markDisconnected(code: string, playerId: string): Room | undefined {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return undefined;
    const player = room.players.find((p) => p.id === playerId);
    if (player) player.connected = false;
    if (room.players.every((p) => !p.connected)) {
      this.lastSeenAllDisconnected.set(room.code, Date.now());
    }
    return room;
  }

  private sweepAbandoned() {
    const now = Date.now();
    for (const [code, since] of this.lastSeenAllDisconnected) {
      if (now - since > ABANDONED_ROOM_TTL_MS) {
        this.rooms.delete(code);
        this.lastSeenAllDisconnected.delete(code);
        this.onRoomRemoved?.(code);
      }
    }
  }

  get roomCount(): number {
    return this.rooms.size;
  }
}
