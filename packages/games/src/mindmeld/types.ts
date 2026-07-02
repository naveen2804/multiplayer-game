/** Shared between Mindmeld's server session and client component. Type-only. */

export type MindmeldPhase = 'countdown' | 'answering' | 'reveal' | 'gameover';

export interface MindmeldRoundResult {
  round: number;
  prompt: string;
  /** playerId → answer ('' if they never submitted). Only present from reveal on. */
  answers: Record<string, string>;
  matched: boolean;
}

export interface MindmeldState {
  phase: MindmeldPhase;
  round: number;
  totalRounds: number;
  /** Hidden during countdown to build anticipation; set from answering on. */
  prompt: string | null;
  /** Epoch ms when the current phase auto-advances; clients render timers off this. */
  phaseEndsAt: number;
  /** Player ids that have locked in an answer this round (answers stay hidden). */
  submitted: string[];
  /** Shared score — you match together or not at all. */
  score: number;
  /** The round being revealed (phase === 'reveal'). */
  current: MindmeldRoundResult | null;
  /** All completed rounds, for the game-over summary. */
  history: MindmeldRoundResult[];
  /** Per-player enrichment: what you yourself typed (echoed for reconnects). */
  yourAnswer: string;
}

/** Phase durations (ms) — mirrored by the client to size timer bars. */
export const MINDMELD_TIMINGS: Record<MindmeldPhase, number> = {
  countdown: 3_000,
  answering: 25_000,
  reveal: 6_000,
  gameover: 0,
};

export const MINDMELD_ACTIONS = {
  answer: 'mindmeld/answer',
  playAgain: 'mindmeld/playAgain',
} as const;

export interface MindmeldAnswerPayload {
  text: string;
}
