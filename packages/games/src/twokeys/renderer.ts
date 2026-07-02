/**
 * Canvas renderer for the island. Pure drawing — no game logic. Everything is
 * drawn procedurally (no image assets): tiles, weather, mechanisms, and two
 * little hooded characters.
 */

import { LAMP_POS, MAP, MAP_H, MAP_W, OBJECTS, WRECK_POS, type WorldObject } from './world.js';
import type { ObjectStates, PlayerSprite } from './types.js';

export interface Camera {
  x: number; // tile coords of view center
  y: number;
  scale: number; // px per tile
}

const COLORS = {
  grass: '#1d2b23',
  grassDot: '#27392c',
  sand: '#3a3527',
  sandDot: '#46402e',
  water: '#12202e',
  waterLight: '#1b3247',
  wood: '#3b2f22',
  woodLine: '#2c2318',
  rock: '#232331',
  rockLight: '#2e2e40',
  stone: '#4a4a58',
  stoneDown: '#20303e',
};

export function drawFrame(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  cam: Camera,
  players: PlayerSprite[],
  yourId: string | null,
  ids: string[],
  objects: ObjectStates,
  t: number
): void {
  g.save();
  g.fillStyle = '#0a0913';
  g.fillRect(0, 0, w, h);

  const s = cam.scale;
  const px = (tx: number) => (tx - cam.x) * s + w / 2;
  const py = (ty: number) => (ty - cam.y) * s + h / 2;

  const col0 = Math.max(0, Math.floor(cam.x - w / 2 / s) - 1);
  const col1 = Math.min(MAP_W, Math.ceil(cam.x + w / 2 / s) + 1);
  const row0 = Math.max(0, Math.floor(cam.y - h / 2 / s) - 1);
  const row1 = Math.min(MAP_H, Math.ceil(cam.y + h / 2 / s) + 1);

  /* tiles */
  for (let r = row0; r < row1; r++) {
    for (let c = col0; c < col1; c++) {
      const x = px(c);
      const y = py(r);
      drawTile(g, MAP[r][c], x, y, s, c, r, objects, t);
    }
  }

  /* the wreck (decor) */
  drawWreck(g, px(WRECK_POS.x), py(WRECK_POS.y), s);

  /* objects */
  for (const o of OBJECTS) drawObject(g, o, px(o.x + 0.5), py(o.y + 0.5), s, objects, t);

  /* players (draw lower one first for overlap) */
  const order = [...ids].sort((a, b) => (players[ids.indexOf(a)]?.y ?? 0) - (players[ids.indexOf(b)]?.y ?? 0));
  for (const id of order) {
    const sp = players[ids.indexOf(id)];
    if (sp) drawCharacter(g, sp, px(sp.x), py(sp.y), s, id === yourId, t);
  }

  /* lamp + beam */
  drawLamp(g, px(LAMP_POS.x), py(LAMP_POS.y), s, objects.lampLit, t);

  /* weather */
  drawRain(g, w, h, t, objects.lampLit ? 0.35 : 0.75);
  g.restore();
}

function drawTile(
  g: CanvasRenderingContext2D,
  tile: string,
  x: number,
  y: number,
  s: number,
  c: number,
  r: number,
  o: ObjectStates,
  t: number
): void {
  const seed = ((c * 73856093) ^ (r * 19349663)) >>> 0;
  switch (tile) {
    case ',':
      g.fillStyle = COLORS.grass;
      g.fillRect(x, y, s + 1, s + 1);
      if (seed % 3 === 0) {
        g.fillStyle = COLORS.grassDot;
        g.fillRect(x + (seed % 20) / 20 * s * 0.7 + s * 0.1, y + ((seed >> 3) % 20) / 20 * s * 0.7 + s * 0.1, s * 0.12, s * 0.12);
      }
      break;
    case '.':
      g.fillStyle = COLORS.sand;
      g.fillRect(x, y, s + 1, s + 1);
      if (seed % 4 === 0) {
        g.fillStyle = COLORS.sandDot;
        g.fillRect(x + (seed % 17) / 17 * s * 0.8, y + ((seed >> 2) % 17) / 17 * s * 0.8, s * 0.08, s * 0.08);
      }
      break;
    case '~': {
      g.fillStyle = COLORS.water;
      g.fillRect(x, y, s + 1, s + 1);
      const ph = Math.sin(t / 700 + c * 0.9 + r * 1.7);
      if (ph > 0.55) {
        g.fillStyle = COLORS.waterLight;
        g.fillRect(x + s * 0.15, y + s * 0.45, s * 0.5, s * 0.08);
      }
      break;
    }
    case '=':
      g.fillStyle = COLORS.wood;
      g.fillRect(x, y, s + 1, s + 1);
      g.fillStyle = COLORS.woodLine;
      g.fillRect(x, y + s * 0.48, s, s * 0.06);
      break;
    case '#':
      g.fillStyle = COLORS.rock;
      g.fillRect(x, y, s + 1, s + 1);
      g.fillStyle = COLORS.rockLight;
      g.fillRect(x + s * 0.08, y + s * 0.08, s * 0.35, s * 0.2);
      break;
    case 's': {
      const raised = o.plateDown || o.leverPulled;
      g.fillStyle = COLORS.water;
      g.fillRect(x, y, s + 1, s + 1);
      g.fillStyle = raised ? COLORS.stone : COLORS.stoneDown;
      const inset = raised ? 0.12 : 0.28;
      g.beginPath();
      g.roundRect(x + s * inset, y + s * inset, s * (1 - inset * 2), s * (1 - inset * 2), s * 0.18);
      g.fill();
      if (raised) {
        g.fillStyle = 'rgba(110,231,199,0.25)';
        g.fillRect(x + s * 0.2, y + s * 0.2, s * 0.6, s * 0.08);
      }
      break;
    }
    case 'G': {
      g.fillStyle = COLORS.sand;
      g.fillRect(x, y, s + 1, s + 1);
      if (!o.gateOpen) {
        g.fillStyle = '#4b3a20';
        g.fillRect(x, y + s * 0.08, s, s * 0.84);
        g.fillStyle = '#2c2213';
        for (let i = 0; i < 3; i++) g.fillRect(x + s * (0.12 + i * 0.32), y + s * 0.08, s * 0.1, s * 0.84);
      }
      break;
    }
    case 'D': {
      g.fillStyle = COLORS.wood;
      g.fillRect(x, y, s + 1, s + 1);
      if (!o.doorOpen) {
        g.fillStyle = '#5a4326';
        g.fillRect(x + s * 0.05, y, s * 0.9, s);
        g.fillStyle = '#d9b45a';
        g.beginPath();
        g.arc(x + s * 0.5, y + s * 0.55, s * 0.07, 0, Math.PI * 2);
        g.fill();
      }
      break;
    }
  }
}

function drawObject(
  g: CanvasRenderingContext2D,
  o: WorldObject,
  x: number,
  y: number,
  s: number,
  st: ObjectStates,
  t: number
): void {
  switch (o.kind) {
    case 'crank': {
      const wound = st.cranks[o.id] > 0 || st.gateOpen;
      g.fillStyle = '#6b5636';
      g.fillRect(x - s * 0.18, y - s * 0.1, s * 0.36, s * 0.35);
      g.strokeStyle = wound ? '#6ee7c7' : '#d9b45a';
      g.lineWidth = s * 0.09;
      g.beginPath();
      const a = wound ? t / 150 : Math.PI / 3;
      g.moveTo(x, y - s * 0.05);
      g.lineTo(x + Math.cos(a) * s * 0.32, y - s * 0.05 + Math.sin(a) * s * 0.32);
      g.stroke();
      break;
    }
    case 'plate': {
      g.fillStyle = st.plateDown ? '#6ee7c7' : '#4a4a58';
      g.globalAlpha = st.plateDown ? 0.9 : 0.7;
      g.beginPath();
      g.roundRect(x - s * 0.34, y - s * 0.34, s * 0.68, s * 0.68, s * 0.12);
      g.fill();
      g.globalAlpha = 1;
      break;
    }
    case 'lever': {
      g.fillStyle = '#4a4a58';
      g.fillRect(x - s * 0.16, y + s * 0.05, s * 0.32, s * 0.18);
      g.strokeStyle = st.leverPulled ? '#6ee7c7' : '#e5484d';
      g.lineWidth = s * 0.08;
      g.beginPath();
      g.moveTo(x, y + s * 0.1);
      g.lineTo(x + (st.leverPulled ? s * 0.24 : -s * 0.24), y - s * 0.25);
      g.stroke();
      break;
    }
    case 'key': {
      if (st.keys[o.id] !== 'ground') return;
      const bob = Math.sin(t / 400) * s * 0.06;
      drawKey(g, x, y + bob, s * 0.9, o.id === 'key_beach' ? '#d9b45a' : '#9aa5b1');
      const glow = g.createRadialGradient(x, y, 0, x, y, s * 0.7);
      glow.addColorStop(0, 'rgba(217,180,90,0.25)');
      glow.addColorStop(1, 'rgba(217,180,90,0)');
      g.fillStyle = glow;
      g.fillRect(x - s * 0.7, y - s * 0.7, s * 1.4, s * 1.4);
      break;
    }
    case 'keyhole': {
      const state = st.holes[o.id];
      g.fillStyle = st.doorOpen ? '#6ee7c7' : state === 'empty' ? '#2e2e40' : '#d9b45a';
      g.beginPath();
      g.roundRect(x - s * 0.2, y - s * 0.28, s * 0.4, s * 0.5, s * 0.08);
      g.fill();
      g.fillStyle = '#0a0913';
      g.beginPath();
      g.arc(x, y - s * 0.1, s * 0.07, 0, Math.PI * 2);
      g.fill();
      g.fillRect(x - s * 0.025, y - s * 0.08, s * 0.05, s * 0.16);
      break;
    }
    case 'valve': {
      g.strokeStyle = st.valveHeld ? '#6ee7c7' : '#a9812f';
      g.lineWidth = s * 0.1;
      g.beginPath();
      g.arc(x, y, s * 0.26, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.moveTo(x - s * 0.26, y);
      g.lineTo(x + s * 0.26, y);
      g.moveTo(x, y - s * 0.26);
      g.lineTo(x, y + s * 0.26);
      g.stroke();
      break;
    }
    case 'igniter': {
      g.fillStyle = '#5a4326';
      g.fillRect(x - s * 0.2, y - s * 0.05, s * 0.4, s * 0.3);
      g.fillStyle = st.lampLit ? '#6ee7c7' : '#e5484d';
      g.beginPath();
      g.arc(x, y - s * 0.12, s * 0.1, 0, Math.PI * 2);
      g.fill();
      break;
    }
  }
}

function drawKey(g: CanvasRenderingContext2D, x: number, y: number, s: number, color: string): void {
  g.strokeStyle = color;
  g.lineWidth = s * 0.12;
  g.beginPath();
  g.arc(x - s * 0.15, y, s * 0.14, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.moveTo(x - s * 0.02, y);
  g.lineTo(x + s * 0.3, y);
  g.moveTo(x + s * 0.18, y);
  g.lineTo(x + s * 0.18, y + s * 0.12);
  g.moveTo(x + s * 0.3, y);
  g.lineTo(x + s * 0.3, y + s * 0.14);
  g.stroke();
}

function drawWreck(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  g.save();
  g.translate(x + s * 0.5, y + s * 0.6);
  g.rotate(-0.18);
  g.fillStyle = '#4c3826';
  g.beginPath();
  g.moveTo(-s * 1.1, 0);
  g.quadraticCurveTo(0, s * 0.75, s * 1.1, 0);
  g.lineTo(s * 0.8, -s * 0.28);
  g.lineTo(-s * 0.8, -s * 0.28);
  g.closePath();
  g.fill();
  g.fillStyle = '#2c2213';
  g.fillRect(-s * 0.06, -s * 1.05, s * 0.12, s * 0.8);
  g.fillStyle = '#8fa3b3';
  g.beginPath();
  g.moveTo(s * 0.06, -s * 1.0);
  g.lineTo(s * 0.55, -s * 0.55);
  g.lineTo(s * 0.06, -s * 0.5);
  g.closePath();
  g.fill();
  g.restore();
}

function drawCharacter(
  g: CanvasRenderingContext2D,
  sp: PlayerSprite,
  x: number,
  y: number,
  s: number,
  isYou: boolean,
  t: number
): void {
  const bob = sp.moving ? Math.abs(Math.sin(t / 110)) * s * 0.09 : Math.sin(t / 900) * s * 0.03;
  const body = sp.role === 'keeper' ? '#d9a13f' : '#4cc3d9';
  const hood = sp.role === 'keeper' ? '#a9741f' : '#2d94a8';
  const r = s * 0.34;

  // shadow
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath();
  g.ellipse(x, y + r * 0.9, r * 0.8, r * 0.32, 0, 0, Math.PI * 2);
  g.fill();

  // body blob
  g.fillStyle = body;
  g.beginPath();
  g.ellipse(x, y - bob, r * 0.85, r, 0, 0, Math.PI * 2);
  g.fill();
  // hood
  g.fillStyle = hood;
  g.beginPath();
  g.arc(x, y - r * 0.55 - bob, r * 0.62, Math.PI, 0);
  g.fill();

  // eyes look where you're going
  const dx = sp.facing === 'left' ? -1 : sp.facing === 'right' ? 1 : 0;
  const dy = sp.facing === 'up' ? -0.6 : sp.facing === 'down' ? 0.6 : 0;
  g.fillStyle = '#0a0913';
  g.beginPath();
  g.arc(x - r * 0.24 + dx * r * 0.12, y - r * 0.32 - bob + dy * r * 0.12, r * 0.09, 0, Math.PI * 2);
  g.arc(x + r * 0.24 + dx * r * 0.12, y - r * 0.32 - bob + dy * r * 0.12, r * 0.09, 0, Math.PI * 2);
  g.fill();

  // carried key floats overhead
  if (sp.carrying) drawKey(g, x, y - r * 1.9 - bob, s * 0.7, sp.carrying === 'key_beach' ? '#d9b45a' : '#9aa5b1');

  // name tag
  g.font = `600 ${Math.max(10, s * 0.32)}px Outfit, sans-serif`;
  g.textAlign = 'center';
  g.fillStyle = isYou ? '#6ee7c7' : 'rgba(246,241,231,0.85)';
  g.fillText(sp.name, x, y - r * 1.45 - bob - (sp.carrying ? s * 0.55 : 0));
}

function drawLamp(g: CanvasRenderingContext2D, x: number, y: number, s: number, lit: boolean, t: number): void {
  if (!lit) {
    g.fillStyle = '#2e2e40';
    g.beginPath();
    g.arc(x, y, s * 0.3, 0, Math.PI * 2);
    g.fill();
    return;
  }
  const ang = t / 900;
  const grad = g.createRadialGradient(x, y, 0, x, y, s * 9);
  grad.addColorStop(0, 'rgba(255,214,120,0.5)');
  grad.addColorStop(1, 'rgba(255,214,120,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(x, y);
  g.arc(x, y, s * 9, ang - 0.3, ang + 0.3);
  g.closePath();
  g.fill();
  g.fillStyle = '#ffd678';
  g.beginPath();
  g.arc(x, y, s * 0.34, 0, Math.PI * 2);
  g.fill();
}

function drawRain(g: CanvasRenderingContext2D, w: number, h: number, t: number, intensity: number): void {
  g.strokeStyle = `rgba(160,190,220,${0.16 * intensity})`;
  g.lineWidth = 1;
  g.beginPath();
  const n = Math.floor(70 * intensity);
  for (let i = 0; i < n; i++) {
    const seed = i * 127.3;
    const speed = 500 + (i % 5) * 90;
    const rx = ((seed * 61 + t * 0.25) % (w + 80)) - 40;
    const ry = ((seed * 97 + t * (speed / 1000)) % (h + 60)) - 30;
    g.moveTo(rx, ry);
    g.lineTo(rx - 5, ry + 13);
  }
  g.stroke();
}
