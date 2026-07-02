/** Shared between Two Keys' server session and client. Type-only + action ids. */

export type TwoKeysRole = 'keeper' | 'navigator';

export type TwoKeysPhase = 'roles' | 'scene' | 'done';

export interface TwoKeysState {
  phase: TwoKeysPhase;
  sceneIndex: number;
  /** Your assigned role (null until claimed). Content is rendered role-side. */
  yourRole: TwoKeysRole | null;
  /** Display names by role, once claimed — used for radio callsigns. */
  roleNames: Partial<Record<TwoKeysRole, string>>;
  /** Which roles are already taken (for the claim screen). */
  rolesTaken: TwoKeysRole[];
  /** Player ids that pressed ready at the current gate. */
  ready: string[];
  /** Story memory: choiceId → optionId. Persisted across chapters later. */
  choices: Record<string, string>;
  /** Boat integrity, 3 → 0. Wrong reef turns scrape it. Affects the ending. */
  hull: number;
  /** Wrong attempts on the current puzzle (client shakes/plays static on change). */
  attempts: number;
  /** Route puzzle: which buoy the Petrel is approaching (0-based). */
  buoyIndex: number;
  startedAt: number;
  finishedAt: number | null;
}

export const TWOKEYS_ACTIONS = {
  claimRole: 'twokeys/claimRole', // { role }
  ready: 'twokeys/ready',
  choose: 'twokeys/choose', // { optionId }
  solve: 'twokeys/solve', // { answer } — puzzle-specific shape
  turn: 'twokeys/turn', // { side: 'port' | 'starboard' }
} as const;
