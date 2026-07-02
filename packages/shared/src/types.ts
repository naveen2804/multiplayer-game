/** Working title for the platform — swap in one place when branding lands. */
export const APP_NAME = 'Parlor';

export type GameMode = 'realtime' | 'async';

export type GameTag = 'couple-friendly' | 'party' | 'quick' | 'creative' | 'deep';

export type GameAvailability = 'available' | 'coming-soon';

export interface GameManifest {
  id: string;
  name: string;
  tagline: string;
  description: string;
  mode: GameMode;
  minPlayers: number;
  maxPlayers: number;
  tags: GameTag[];
  availability: GameAvailability;
  /** Accent hue (0-360) used by the UI to theme this game's card and room. */
  hue: number;
}

export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface Player {
  id: string;
  name: string;
  connected: boolean;
  joinedAt: number;
}

export interface Room {
  code: string;
  gameId: string;
  status: RoomStatus;
  hostId: string;
  players: Player[];
  minPlayers: number;
  maxPlayers: number;
  createdAt: number;
}

/** Generic envelope for in-game actions; each game defines its own payload types. */
export interface GameAction {
  type: string;
  payload?: unknown;
}
