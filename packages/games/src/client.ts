/** Client-side game registry: game id → lazily-loaded React component. */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { Socket } from 'socket.io-client';
import type { ClientToServerEvents, Room, ServerToClientEvents } from '@parlor/shared';

/** Every game component receives exactly this — the platform knows nothing else. */
export interface GameClientProps {
  socket: Socket<ServerToClientEvents, ClientToServerEvents>;
  room: Room;
  playerId: string;
}

const CLIENT_COMPONENTS: Record<string, LazyExoticComponent<ComponentType<GameClientProps>>> = {
  mindmeld: lazy(() => import('./mindmeld/MindmeldGame')),
  twokeys: lazy(() => import('./twokeys/TwoKeysGame')),
};

export function getGameComponent(
  gameId: string
): LazyExoticComponent<ComponentType<GameClientProps>> | undefined {
  return CLIENT_COMPONENTS[gameId];
}
