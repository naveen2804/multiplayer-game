import type { GameAction } from '@parlor/shared';
import type { GameSession, GameSessionContext } from '../contract.js';
import { CHAPTER_ONE, type Scene } from './content.js';
import { TWOKEYS_ACTIONS, type TwoKeysRole, type TwoKeysState } from './types.js';

const ROLES: TwoKeysRole[] = ['keeper', 'navigator'];

/**
 * Scenario engine for Two Keys. Walks the chapter's scenes; the content file
 * is the single source of truth for dialogue, puzzles, and solutions. The
 * session is authoritative for progress, roles, hull, and choices.
 */
export class TwoKeysSession implements GameSession {
  private phase: TwoKeysState['phase'] = 'roles';
  private sceneIndex = 0;
  private roles = new Map<string, TwoKeysRole>(); // playerId → role
  private ready = new Set<string>();
  private choices: Record<string, string> = {};
  private hull = 3;
  private attempts = 0;
  private buoyIndex = 0;
  private startedAt = 0;
  private finishedAt: number | null = null;

  constructor(private ctx: GameSessionContext) {}

  private get scene(): Scene | undefined {
    return CHAPTER_ONE.scenes[this.sceneIndex];
  }

  start(): void {
    this.startedAt = Date.now();
    this.broadcast();
  }

  onAction(playerId: string, action: GameAction): void {
    switch (action.type) {
      case TWOKEYS_ACTIONS.claimRole:
        this.claimRole(playerId, (action.payload as { role?: TwoKeysRole })?.role);
        return;
      case TWOKEYS_ACTIONS.ready:
        this.markReady(playerId);
        return;
      case TWOKEYS_ACTIONS.choose:
        this.choose(playerId, String((action.payload as { optionId?: string })?.optionId ?? ''));
        return;
      case TWOKEYS_ACTIONS.solve:
        this.solve(playerId, (action.payload as { answer?: unknown })?.answer);
        return;
      case TWOKEYS_ACTIONS.turn:
        this.turn(playerId, (action.payload as { side?: string })?.side);
        return;
    }
  }

  getStateForPlayer(playerId: string): TwoKeysState {
    const roleNames: TwoKeysState['roleNames'] = {};
    for (const [pid, role] of this.roles) {
      const player = this.ctx.room.players.find((p) => p.id === pid);
      if (player) roleNames[role] = player.name;
    }
    return {
      phase: this.phase,
      sceneIndex: this.sceneIndex,
      yourRole: this.roles.get(playerId) ?? null,
      roleNames,
      rolesTaken: [...this.roles.values()],
      ready: [...this.ready],
      choices: this.choices,
      hull: this.hull,
      attempts: this.attempts,
      buoyIndex: this.buoyIndex,
      startedAt: this.startedAt,
      finishedAt: this.finishedAt,
    };
  }

  destroy(): void {}

  private claimRole(playerId: string, role: TwoKeysRole | undefined): void {
    if (this.phase !== 'roles' || !role || !ROLES.includes(role)) return;
    if (this.roles.get(playerId) === role) return;
    const takenByOther = [...this.roles.entries()].some(([pid, r]) => r === role && pid !== playerId);
    if (takenByOther) return;
    this.roles.set(playerId, role);
    if (this.roles.size === 2) this.phase = 'scene';
    this.broadcast();
  }

  private markReady(playerId: string): void {
    const scene = this.scene;
    if (this.phase !== 'scene' || !scene || scene.type !== 'dialogue') return;
    this.ready.add(playerId);
    if (this.ready.size >= this.ctx.room.players.length) this.advance();
    else this.broadcast();
  }

  private choose(playerId: string, optionId: string): void {
    const scene = this.scene;
    if (this.phase !== 'scene' || !scene || scene.type !== 'choice') return;
    if (this.roles.get(playerId) !== scene.chooser) return;
    if (!scene.options.some((o) => o.id === optionId)) return;
    this.choices[scene.id] = optionId;
    this.advance();
  }

  private solve(playerId: string, answer: unknown): void {
    const scene = this.scene;
    if (this.phase !== 'scene' || !scene || scene.type !== 'puzzle') return;
    // The navigator operates the equipment in every chapter-one puzzle.
    if (this.roles.get(playerId) !== 'navigator') return;

    if (scene.kind === 'signal') {
      if (Number(answer) === scene.solution) this.advance();
      else this.fail();
    } else if (scene.kind === 'dials') {
      const dials = Array.isArray(answer) ? answer.map(Number) : [];
      const right =
        dials.length === scene.solution.length && dials.every((d, i) => d === scene.solution[i]);
      if (right) this.advance();
      else this.fail();
    }
  }

  private turn(playerId: string, side: string | undefined): void {
    const scene = this.scene;
    if (this.phase !== 'scene' || !scene || scene.type !== 'puzzle' || scene.kind !== 'route') return;
    if (this.roles.get(playerId) !== 'navigator') return;
    if (side !== 'port' && side !== 'starboard') return;

    const buoy = scene.buoys[this.buoyIndex];
    if (!buoy) return;
    if (side === buoy.safe) {
      this.buoyIndex += 1;
      if (this.buoyIndex >= scene.buoys.length) {
        // Story flag for the epilogue's narrator line.
        if (this.hull < 3) this.choices['hullScraped'] = 'yes';
        this.advance();
      } else {
        this.broadcast();
      }
    } else {
      // Scrapes sting but never sink the run — this is a kind game.
      this.hull = Math.max(0, this.hull - 1);
      this.attempts += 1;
      this.broadcast();
    }
  }

  private fail(): void {
    this.attempts += 1;
    this.broadcast();
  }

  private advance(): void {
    this.ready.clear();
    this.attempts = 0;
    this.sceneIndex += 1;
    if (this.sceneIndex >= CHAPTER_ONE.scenes.length) {
      this.phase = 'done';
      this.finishedAt = Date.now();
    }
    this.broadcast();
  }

  private broadcast(): void {
    this.ctx.emit((playerId) => this.getStateForPlayer(playerId));
  }
}
