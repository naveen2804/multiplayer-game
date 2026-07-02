/**
 * The island: a tile map plus interactive objects. Shared by server (collision,
 * proximity, puzzle logic) and client (rendering). Positions are in tile units;
 * players are points that move freely between tile centers.
 *
 * Legend: # rock/wall · , grass · . sand · = wood floor · ~ water
 *         s stepping stone (walkable only while raised)
 *         G storm gate (walkable once opened) · D lighthouse door (same)
 */

export const TILE = 32; // px at zoom 1
export const MAP_W = 40;
export const MAP_H = 28;

// prettier-ignore
export const MAP: string[] = [
  '########################################', // 0
  '########################################', // 1
  '#,,,,,,,,,,,,,,,,,#######,,,,,,,,,,,,,,#', // 2  tower cols 18-24
  '#,,,,,,,,,,,,,,,,,#=====#,,,,,,,,,,,,,,#', // 3
  '#,,,,,,,,,,,,,,,,,#=====#,,,,,,,,,,,,,,#', // 4  valve(19,4) igniter(23,4)
  '#,,,#####,,,,,,,,,#=====#,,,,,,,,,,,,,,#', // 5  shed cols 4-8
  '#,,,#===#,,,,,,,,,#=====#,,,,,,,,,,,,,,#', // 6  key_shed(6,6)
  '#,,,#===#,,,,,,,,,##DDD##,,,,,,,,,,,,,,#', // 7  door cols 20-22
  '#,,,##=##,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,#', // 8  keyholes (20,8)(22,8)
  '#,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,#', // 9
  '#,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,#', // 10
  '#,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,#', // 11
  '#,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,#', // 12 lever(18,12)
  '#~~~~~~~~~~~~~~~~~~~s~~~~~~~~~~~~~~~~~~#', // 13 stones col 20
  '#~~~~~~~~~~~~~~~~~~~s~~~~~~~~~~~~~~~~~~#', // 14
  '#~~~~~~~~~~~~~~~~~~~s~~~~~~~~~~~~~~~~~~#', // 15
  '#...................................,..#', // 16 plate(20,16)
  '#......................................#', // 17
  '#......................................#', // 18
  '###################GGG##################', // 19 gate cols 19-21
  '#......................................#', // 20 cranks (16,20)(24,20)
  '#......................................#', // 21
  '#......................................#', // 22 wreck(29,22) key_beach(30,22)
  '#......................................#', // 23 starts (19,22)(23,22)
  '#......................................#', // 24
  '#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~#', // 25
  '#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~#', // 26
  '########################################', // 27
];

export type ObjectKind = 'crank' | 'plate' | 'lever' | 'key' | 'keyhole' | 'valve' | 'igniter';

export interface WorldObject {
  id: string;
  kind: ObjectKind;
  x: number;
  y: number;
  label: string;
}

export const OBJECTS: WorldObject[] = [
  { id: 'crank_w', kind: 'crank', x: 16, y: 20, label: 'west crank' },
  { id: 'crank_e', kind: 'crank', x: 24, y: 20, label: 'east crank' },
  { id: 'plate', kind: 'plate', x: 20, y: 16, label: 'pressure plate' },
  { id: 'lever', kind: 'lever', x: 18, y: 12, label: 'rusty lever' },
  { id: 'key_beach', kind: 'key', x: 30, y: 22, label: 'brass key' },
  { id: 'key_shed', kind: 'key', x: 6, y: 6, label: 'iron key' },
  { id: 'hole_w', kind: 'keyhole', x: 20, y: 8, label: 'left lock' },
  { id: 'hole_e', kind: 'keyhole', x: 22, y: 8, label: 'right lock' },
  { id: 'valve', kind: 'valve', x: 19, y: 4, label: 'fuel valve' },
  { id: 'igniter', kind: 'igniter', x: 23, y: 4, label: 'igniter' },
];

export const SPAWNS = {
  keeper: { x: 19.5, y: 22.5 },
  navigator: { x: 23.5, y: 22.5 },
};

export const LAMP_POS = { x: 21.5, y: 2.5 }; // visual: top of the tower
export const WRECK_POS = { x: 29, y: 22 }; // visual: the Petrel, aground

export const INTERACT_RADIUS = 1.4; // tiles

/** Dynamic flags that change what is walkable, provided by the game session. */
export interface WorldFlags {
  gateOpen: boolean;
  doorOpen: boolean;
  stonesRaised: boolean;
}

export function tileAt(x: number, y: number): string {
  const col = Math.floor(x);
  const row = Math.floor(y);
  if (row < 0 || row >= MAP_H || col < 0 || col >= MAP_W) return '#';
  return MAP[row][col];
}

export function isWalkable(x: number, y: number, flags: WorldFlags): boolean {
  const t = tileAt(x, y);
  switch (t) {
    case ',':
    case '.':
    case '=':
      return true;
    case 's':
      return flags.stonesRaised;
    case 'G':
      return flags.gateOpen;
    case 'D':
      return flags.doorOpen;
    default:
      return false;
  }
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

/** Nearest interactable object within reach of (x, y), if any. */
export function nearestObject(x: number, y: number): WorldObject | undefined {
  let best: WorldObject | undefined;
  let bestD = INTERACT_RADIUS;
  for (const o of OBJECTS) {
    const d = dist(x, y, o.x + 0.5, o.y + 0.5);
    if (d <= bestD) {
      best = o;
      bestD = d;
    }
  }
  return best;
}
