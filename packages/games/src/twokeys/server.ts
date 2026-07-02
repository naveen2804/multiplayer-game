import type { GameAction } from '@parlor/shared';
import type { GameSession, GameSessionContext } from '../contract.js';
import { BEATS, BEAT_TRIGGERS } from './content.js';
import { isWalkable, nearestObject, SPAWNS, type WorldFlags } from './world.js';
import {
  SIMUL_WINDOW_MS,
  TWOKEYS_ACTIONS,
  type Facing,
  type ObjectStates,
  type PlayerSprite,
  type StoryState,
  type TwoKeysRole,
  type TwoKeysState,
} from './types.js';

const ROLES: TwoKeysRole[] = ['keeper', 'navigator'];

export class TwoKeysSession implements GameSession {
  private phase: TwoKeysState['phase'] = 'roles';
  private roles = new Map<string, TwoKeysRole>();
  private players = new Map<string, PlayerSprite>();
  private objects: ObjectStates = {
    cranks: { crank_w: 0, crank_e: 0 },
    gateOpen: false,
    plateDown: false,
    leverPulled: false,
    keys: { key_beach: 'ground', key_shed: 'ground' },
    holes: { hole_w: 'empty', hole_e: 'empty' },
    doorOpen: false,
    valveHeld: false,
    lampLit: false,
  };
  private story: StoryState = { beat: null, stage: 'dialogue', ready: [], choices: {}, completed: [] };
  private readySet = new Set<string>();
  private startedAt = 0;
  private finishedAt: number | null = null;
  private crankTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private ctx: GameSessionContext) {}

  start(): void {
    this.startedAt = Date.now();
    this.broadcast();
  }

  destroy(): void {
    clearTimeout(this.crankTimer);
  }

  onAction(playerId: string, action: GameAction): void {
    const p = action.payload as Record<string, unknown> | undefined;
    switch (action.type) {
      case TWOKEYS_ACTIONS.claimRole:
        return this.claimRole(playerId, p?.role as TwoKeysRole);
      case TWOKEYS_ACTIONS.move:
        return this.move(playerId, p);
      case TWOKEYS_ACTIONS.interact:
        return this.interact(playerId);
      case TWOKEYS_ACTIONS.hold:
        return this.hold(playerId, p?.on === true);
      case TWOKEYS_ACTIONS.ready:
        return this.dialogueReady(playerId);
      case TWOKEYS_ACTIONS.choose:
        return this.choose(playerId, String(p?.optionId ?? ''));
    }
  }

  getStateForPlayer(playerId: string): TwoKeysState {
    const roleNames: TwoKeysState['roleNames'] = {};
    const players: Record<string, PlayerSprite> = {};
    for (const [pid, sprite] of this.players) {
      players[pid] = sprite;
      roleNames[sprite.role] = sprite.name;
    }
    return {
      phase: this.phase,
      yourRole: this.roles.get(playerId) ?? null,
      rolesTaken: [...this.roles.values()],
      roleNames,
      players,
      objects: this.objects,
      story: { ...this.story, ready: [...this.readySet] },
      startedAt: this.startedAt,
      finishedAt: this.finishedAt,
    };
  }

  private flags(): WorldFlags {
    return {
      gateOpen: this.objects.gateOpen,
      doorOpen: this.objects.doorOpen,
      stonesRaised: this.objects.plateDown || this.objects.leverPulled,
    };
  }

  /* ── setup ── */

  private claimRole(playerId: string, role: TwoKeysRole | undefined): void {
    if (this.phase !== 'roles' || !role || !ROLES.includes(role)) return;
    const takenByOther = [...this.roles.entries()].some(([pid, r]) => r === role && pid !== playerId);
    if (takenByOther) return;
    this.roles.set(playerId, role);
    const player = this.ctx.room.players.find((pl) => pl.id === playerId);
    this.players.set(playerId, {
      role,
      name: player?.name ?? role,
      x: SPAWNS[role].x,
      y: SPAWNS[role].y,
      facing: 'up',
      moving: false,
      carrying: null,
    });
    if (this.roles.size === 2) {
      this.phase = 'play';
      this.openBeat('opening');
    }
    this.broadcast();
  }

  /* ── movement ── */

  private move(playerId: string, p: Record<string, unknown> | undefined): void {
    if (this.phase !== 'play' || this.story.beat) return; // world paused during beats
    const sprite = this.players.get(playerId);
    if (!sprite || !p) return;
    const x = Number(p.x);
    const y = Number(p.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    // Server sanity check: never accept a position inside a wall, and cap
    // teleports (client is trusted for feel; this just keeps states sane).
    if (!isWalkable(x, y, this.flags())) return;
    if (Math.hypot(x - sprite.x, y - sprite.y) > 3) return;
    sprite.x = x;
    sprite.y = y;
    sprite.facing = (['up', 'down', 'left', 'right'] as Facing[]).includes(p.facing as Facing)
      ? (p.facing as Facing)
      : sprite.facing;
    sprite.moving = p.moving === true;
    this.updatePlate();
    this.broadcast();
  }

  private updatePlate(): void {
    const down = [...this.players.values()].some(
      (s) => Math.floor(s.x) === 20 && Math.floor(s.y) === 16
    );
    this.objects.plateDown = down;
  }

  /* ── interactions ── */

  private interact(playerId: string): void {
    if (this.phase !== 'play' || this.story.beat) return;
    const sprite = this.players.get(playerId);
    if (!sprite) return;
    const obj = nearestObject(sprite.x, sprite.y);
    if (!obj) return;

    switch (obj.kind) {
      case 'crank': {
        if (this.objects.gateOpen) return;
        this.objects.cranks[obj.id] = Date.now();
        const [a, b] = [this.objects.cranks.crank_w, this.objects.cranks.crank_e];
        if (a && b && Math.abs(a - b) <= SIMUL_WINDOW_MS) {
          this.objects.gateOpen = true;
          this.openBeat(BEAT_TRIGGERS.gateOpen);
        } else {
          // A lone crank unwinds after the window passes.
          clearTimeout(this.crankTimer);
          this.crankTimer = setTimeout(() => {
            const now = Date.now();
            for (const id of Object.keys(this.objects.cranks)) {
              if (now - this.objects.cranks[id] >= SIMUL_WINDOW_MS) this.objects.cranks[id] = 0;
            }
            this.broadcast();
          }, SIMUL_WINDOW_MS + 50);
        }
        break;
      }
      case 'lever': {
        if (this.objects.leverPulled) return;
        this.objects.leverPulled = true;
        this.openBeat(BEAT_TRIGGERS.leverPulled);
        break;
      }
      case 'key': {
        if (this.objects.keys[obj.id] !== 'ground' || sprite.carrying) return;
        this.objects.keys[obj.id] = playerId;
        sprite.carrying = obj.id;
        break;
      }
      case 'keyhole': {
        const state = this.objects.holes[obj.id];
        if (state === 'empty' && sprite.carrying) {
          this.objects.keys[sprite.carrying] = 'used';
          sprite.carrying = null;
          this.objects.holes[obj.id] = 'filled';
        } else if (state === 'filled' || typeof state === 'number') {
          if (this.objects.doorOpen) return;
          this.objects.holes[obj.id] = Date.now();
          const [w, h] = [this.objects.holes.hole_w, this.objects.holes.hole_e];
          if (
            typeof w === 'number' &&
            typeof h === 'number' &&
            Math.abs(w - h) <= SIMUL_WINDOW_MS
          ) {
            this.objects.doorOpen = true;
            this.openBeat(BEAT_TRIGGERS.doorOpen);
          }
        }
        break;
      }
      case 'igniter': {
        if (this.objects.lampLit || !this.objects.valveHeld) return;
        this.objects.lampLit = true;
        this.objects.valveHeld = false;
        this.openBeat(BEAT_TRIGGERS.lampLit);
        break;
      }
      case 'valve':
        return; // valve is hold-based, handled below
      case 'plate':
        return; // plate is stand-based
    }
    this.broadcast();
  }

  private hold(playerId: string, on: boolean): void {
    if (this.phase !== 'play' || this.story.beat) return;
    const sprite = this.players.get(playerId);
    if (!sprite) return;
    if (on) {
      const obj = nearestObject(sprite.x, sprite.y);
      if (obj?.kind !== 'valve' || this.objects.lampLit) return;
      this.objects.valveHeld = true;
    } else {
      this.objects.valveHeld = false;
    }
    this.broadcast();
  }

  /* ── story beats ── */

  private openBeat(beatId: string): void {
    if (this.story.completed.includes(beatId) || !BEATS[beatId]) return;
    this.story.beat = beatId;
    this.story.stage = 'dialogue';
    this.readySet.clear();
    // Everyone stops walking when the scene takes over.
    for (const s of this.players.values()) s.moving = false;
    this.broadcast();
  }

  private dialogueReady(playerId: string): void {
    const beat = this.story.beat ? BEATS[this.story.beat] : null;
    if (!beat || this.story.stage !== 'dialogue') return;
    this.readySet.add(playerId);
    if (this.readySet.size < this.ctx.room.players.length) return this.broadcast();
    this.readySet.clear();
    if (beat.choice) {
      this.story.stage = 'choice';
      this.broadcast();
    } else {
      this.closeBeat(beat.id);
    }
  }

  private choose(playerId: string, optionId: string): void {
    const beat = this.story.beat ? BEATS[this.story.beat] : null;
    if (!beat?.choice || this.story.stage !== 'choice') return;
    if (this.roles.get(playerId) !== beat.choice.chooser) return;
    if (!beat.choice.options.some((o) => o.id === optionId)) return;
    this.story.choices[beat.choice.id] = optionId;
    this.closeBeat(beat.id);
  }

  private closeBeat(beatId: string): void {
    this.story.completed.push(beatId);
    this.story.beat = null;
    // The 'lit' beat flows straight into the epilogue, which ends the chapter.
    if (beatId === 'lit') return this.openBeat('epilogue');
    if (beatId === 'epilogue') {
      this.phase = 'done';
      this.finishedAt = Date.now();
    }
    this.broadcast();
  }

  private broadcast(): void {
    this.ctx.emit((playerId) => this.getStateForPlayer(playerId));
  }
}
