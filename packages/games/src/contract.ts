import type { GameAction, Room } from '@parlor/shared';

/**
 * Server-side plugin contract. The platform core (apps/server) drives games
 * exclusively through this interface — it never knows game rules.
 */
export interface GameSession {
  /** Called once when the host starts the game. */
  start(): void;
  /** An in-game action from a player (already scoped to this room). */
  onAction(playerId: string, action: GameAction): void;
  /** Per-player snapshot, used to catch up (re)connecting players. */
  getStateForPlayer(playerId: string): unknown;
  /** Room is closing; clear timers and resources. */
  destroy(): void;
}

export interface GameSessionContext {
  room: Room;
  /**
   * Push fresh state to every player in the room. The platform calls
   * `getState(playerId)` per player, so games can filter hidden info.
   */
  emit(getState: (playerId: string) => unknown): void;
}

export type GameSessionFactory = (ctx: GameSessionContext) => GameSession;
