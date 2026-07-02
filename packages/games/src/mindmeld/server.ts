import type { GameAction } from '@parlor/shared';
import type { GameSession, GameSessionContext } from '../contract.js';
import { MINDMELD_PROMPTS } from './prompts.js';
import {
  MINDMELD_ACTIONS,
  MINDMELD_TIMINGS,
  type MindmeldAnswerPayload,
  type MindmeldPhase,
  type MindmeldRoundResult,
  type MindmeldState,
} from './types.js';

const TOTAL_ROUNDS = 7;

/**
 * Generous answer matching: lowercase, strip punctuation/diacritics and
 * leading articles, collapse whitespace, fold naive plurals ("cats" == "cat").
 */
export function normalizeAnswer(raw: string): string {
  let s = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  s = s.replace(/^(the|a|an) /, '');
  if (s.length > 3 && s.endsWith('s')) s = s.slice(0, -1);
  return s;
}

export function answersMatch(a: string, b: string): boolean {
  const na = normalizeAnswer(a);
  const nb = normalizeAnswer(b);
  return na.length > 0 && na === nb;
}

function shuffled<T>(pool: readonly T[]): T[] {
  const arr = [...pool];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export class MindmeldSession implements GameSession {
  private phase: MindmeldPhase = 'countdown';
  private round = 0;
  private prompts: string[] = [];
  private answers = new Map<string, string>();
  private score = 0;
  private history: MindmeldRoundResult[] = [];
  private current: MindmeldRoundResult | null = null;
  private phaseEndsAt = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private ctx: GameSessionContext) {}

  start(): void {
    this.prompts = shuffled(MINDMELD_PROMPTS).slice(0, TOTAL_ROUNDS);
    this.score = 0;
    this.history = [];
    this.round = 0;
    this.nextRound();
  }

  onAction(playerId: string, action: GameAction): void {
    switch (action.type) {
      case MINDMELD_ACTIONS.answer: {
        if (this.phase !== 'answering') return;
        if (this.answers.has(playerId)) return; // locked in
        const text = String((action.payload as MindmeldAnswerPayload)?.text ?? '')
          .slice(0, 60)
          .trim();
        if (!text) return;
        this.answers.set(playerId, text);
        if (this.answers.size >= this.ctx.room.players.length) {
          this.reveal(); // everyone locked in early — don't make them wait
        } else {
          this.broadcast();
        }
        return;
      }
      case MINDMELD_ACTIONS.playAgain: {
        if (this.phase !== 'gameover') return;
        if (playerId !== this.ctx.room.hostId) return;
        this.start();
        return;
      }
    }
  }

  getStateForPlayer(playerId: string): MindmeldState {
    return {
      phase: this.phase,
      round: this.round,
      totalRounds: TOTAL_ROUNDS,
      prompt: this.phase === 'countdown' ? null : (this.prompts[this.round - 1] ?? null),
      phaseEndsAt: this.phaseEndsAt,
      submitted: [...this.answers.keys()],
      score: this.score,
      current: this.phase === 'reveal' ? this.current : null,
      history: this.phase === 'gameover' ? this.history : [],
      yourAnswer: this.answers.get(playerId) ?? '',
    };
  }

  destroy(): void {
    clearTimeout(this.timer);
  }

  private setPhase(phase: MindmeldPhase, durationMs: number, onElapse?: () => void): void {
    clearTimeout(this.timer);
    this.phase = phase;
    this.phaseEndsAt = Date.now() + durationMs;
    if (onElapse) this.timer = setTimeout(onElapse, durationMs);
    this.broadcast();
  }

  private nextRound(): void {
    this.round += 1;
    this.answers.clear();
    this.current = null;
    this.setPhase('countdown', MINDMELD_TIMINGS.countdown, () => {
      this.setPhase('answering', MINDMELD_TIMINGS.answering, () => this.reveal());
    });
  }

  private reveal(): void {
    const prompt = this.prompts[this.round - 1];
    const answers: Record<string, string> = {};
    for (const p of this.ctx.room.players) answers[p.id] = this.answers.get(p.id) ?? '';
    const values = Object.values(answers);
    const matched = values.length >= 2 && values.every((v) => answersMatch(v, values[0]));
    if (matched) this.score += 1;
    this.current = { round: this.round, prompt, answers, matched };
    this.history.push(this.current);

    this.setPhase('reveal', MINDMELD_TIMINGS.reveal, () => {
      if (this.round >= TOTAL_ROUNDS) {
        this.setPhase('gameover', 0);
      } else {
        this.nextRound();
      }
    });
  }

  private broadcast(): void {
    this.ctx.emit((playerId) => this.getStateForPlayer(playerId));
  }
}
