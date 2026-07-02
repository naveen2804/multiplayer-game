/** Shared between Two Keys' server session and client. Type-only + action ids. */

export type TwoKeysRole = 'keeper' | 'navigator';

export type TwoKeysPhase = 'roles' | 'play' | 'done';

export type Facing = 'up' | 'down' | 'left' | 'right';

export interface PlayerSprite {
  role: TwoKeysRole;
  name: string;
  x: number;
  y: number;
  facing: Facing;
  moving: boolean;
  /** Object id of a carried key, if any. */
  carrying: string | null;
}

export interface ObjectStates {
  /** crank id → epoch ms it was last wound (0 = idle). Both within window → gate. */
  cranks: Record<string, number>;
  gateOpen: boolean;
  /** True while someone stands on the plate. */
  plateDown: boolean;
  leverPulled: boolean;
  /** key object id → 'ground' | playerId (carried) | 'used' */
  keys: Record<string, string>;
  /** keyhole id → 'empty' | 'filled' | epoch ms of last turn attempt */
  holes: Record<string, string | number>;
  doorOpen: boolean;
  valveHeld: boolean;
  lampLit: boolean;
}

export interface StoryState {
  /** Active beat id (dialogue/choice overlay showing, movement paused) or null. */
  beat: string | null;
  stage: 'dialogue' | 'choice';
  ready: string[];
  choices: Record<string, string>;
  completed: string[];
}

export interface TwoKeysState {
  phase: TwoKeysPhase;
  yourRole: TwoKeysRole | null;
  rolesTaken: TwoKeysRole[];
  roleNames: Partial<Record<TwoKeysRole, string>>;
  players: Record<string, PlayerSprite>; // by playerId
  objects: ObjectStates;
  story: StoryState;
  startedAt: number;
  finishedAt: number | null;
}

export const TWOKEYS_ACTIONS = {
  claimRole: 'twokeys/claimRole', // { role }
  move: 'twokeys/move', // { x, y, facing, moving } ~12Hz from each client
  interact: 'twokeys/interact', // press E near an object
  hold: 'twokeys/hold', // { on } — valve hold state
  ready: 'twokeys/ready', // dialogue advance
  choose: 'twokeys/choose', // { optionId }
} as const;

/** Both cranks (or both key turns) must land within this window. */
export const SIMUL_WINDOW_MS = 2500;
