/** Server-side game registry: game id → session factory. Node-safe (no React). */
import type { GameSessionFactory } from './contract.js';
import { MindmeldSession } from './mindmeld/server.js';

export type { GameSession, GameSessionContext, GameSessionFactory } from './contract.js';

const SERVER_HANDLERS: Record<string, GameSessionFactory> = {
  mindmeld: (ctx) => new MindmeldSession(ctx),
};

export function getSessionFactory(gameId: string): GameSessionFactory | undefined {
  return SERVER_HANDLERS[gameId];
}
