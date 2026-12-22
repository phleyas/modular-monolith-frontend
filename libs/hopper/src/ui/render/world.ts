import { GROUND, LEVEL_W } from '../../data/level';
import { BODY } from './body';
import { BLADE, bladeY, KOIGUCHI, SHOULDER, solveArm, swordPose } from './sword';
import { armPose, gait, solveLeg, strideLength } from './gait';
import { CLIMB_FRAMES, overlaps } from '../../data/game';
import type { Box, Coin, Cube, Enemy, GameState, Platform, Player } from '../../data/types';

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

const STYLE = {
  ground: { top: '#5a5a82', bottom: '#2c2c48', edge: '#7de2d1' },
  stone: { top: '#5a5a82', bottom: '#2c2c48', edge: '#7de2d1' },
  slab: { top: '#6b5b7b', bottom: '#352a45', edge: '#e8a0bf' },
  ledge: { top: '#8a93a8', bottom: '#4a5068', edge: '#e6f6ff' },
  pillar: { top: '#7a5a4a', bottom: '#3a2a24', edge: '#ffd166' },
  moss: { top: '#3f6b4a', bottom: '#22392a', edge: '#6ee06e' },
  ice: { top: '#9fd8f0', bottom: '#4a86b0', edge: '#ffffff' },
} as const;

function drawPlatform(g: CanvasRenderingContext2D, b: Platform, t: number) {
  const { x, y, w, h, kind } = b;
  const c = STYLE[kind];
  const fill = g.createLinearGradient(0, y, 0, y + h);
  fill.addColorStop(0, c.top);
  fill.addColorStop(1, c.bottom);
  g.fillStyle = fill;
  g.fillRect(x, y, w, h);

  g.fillStyle = 'rgba(0,0,0,0.25)';
  if (kind === 'ice') {
    g.fillStyle = 'rgba(255,255,255,0.3)';
    for (let bx = 10; bx < w; bx += 22) g.fillRect(x + bx, y + 3, 2, h - 5);
  } else if (kind === 'pillar') {
    for (let by = 12; by < h; by += 14) g.fillRect(x, y + by, w, 2);
  } else if (kind !== 'ledge') {
    for (let bx = 24; bx < w; bx += 24) g.fillRect(x + bx, y + 6, 2, h - 6);
  }

  g.fillStyle = c.edge;
  g.fillRect(x, y, w, kind === 'ledge' ? 2 : 4);
  if (kind === 'moss') {
    g.fillStyle = c.edge;
    for (let bx = 4; bx < w; bx += 11) g.fillRect(x + bx, y + 4, 3, 4 + ((bx * 7) % 5));
  }
  if (kind === 'ice') {
    g.fillStyle = 'rgba(255,255,255,0.8)';
    g.fillRect(x + ((t * 1.5) % (w + 20)) - 10, y, 6, 3);
  }
  if (kind === 'ground') return;
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.fillRect(x, y, w, 1);
  // underside shadow so floating platforms read as separate from the background
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.fillRect(x + 2, y + h, w - 4, 3);
}

export function drawPlatforms(g: CanvasRenderingContext2D, platforms: Platform[], t: number) {
  for (const b of platforms) drawPlatform(g, b, t);
}

export function drawGems(g: CanvasRenderingContext2D, coins: Coin[], t: number) {
  for (const c of coins) {
    if (c.got) continue;
    // bob, and spin about the vertical axis (width follows |cos|) with a glint as it turns face-on
    const spin = Math.cos(t / 18 + c.x * 0.05);
    const r = 7;
    const rx = r * (0.25 + 0.75 * Math.abs(spin));
    const cx = c.x + 8;
    const cy = c.y + 8 + Math.sin(t / 14 + c.x) * 2;
    g.fillStyle = spin > 0 ? '#7de2d1' : '#4fb8a8';
    g.shadowColor = '#7de2d1';
    g.shadowBlur = 12;
    g.beginPath();
    g.moveTo(cx, cy - r - 2);
    g.lineTo(cx + rx, cy);
    g.lineTo(cx, cy + r + 2);
    g.lineTo(cx - rx, cy);
    g.closePath();
    g.fill();
    g.shadowBlur = 0;
    g.fillStyle = `rgba(216,255,248,${0.4 + 0.6 * Math.abs(spin)})`;
    g.fillRect(cx - rx / 3 - 1, cy - r / 2, 2.5, 3);
  }
}

// crouch while winding up, stretch while lunging, droop while dazed; eased so mode changes don't snap
const squishes = new WeakMap<Enemy, number>();
function slimeSquish(e: Enemy, t: number) {
  const fixed = { windup: -7, lunge: 5, recover: -3 }[e.mode as 'windup' | 'lunge' | 'recover'];
  const target = fixed ?? Math.sin(t / 8 + e.x) * 2;
  const s = lerp(squishes.get(e) ?? target, target, 0.25);
  squishes.set(e, s);
  return s;
}

function drawSlimeMarks(g: CanvasRenderingContext2D, e: Enemy, cx: number, top: number, t: number) {
  if (e.mode === 'chase' && e.alert > 80) {
    g.fillStyle = '#ffd166';
    g.font = 'bold 16px monospace';
    g.fillText('!', cx - 3, top - 12);
  }
  if (e.mode === 'recover') {
    g.fillStyle = '#ffd166';
    g.font = 'bold 12px monospace';
    g.fillText('*', cx - 12 + Math.sin(t / 4) * 8, top - 6);
    g.fillText('*', cx + 4 - Math.sin(t / 4) * 8, top - 8);
  }
}

export function drawSlimes(g: CanvasRenderingContext2D, enemies: Enemy[], t: number) {
  for (const e of enemies) {
    if (e.dead) continue;
    const squish = slimeSquish(e, t);
    const dir = e.dir;
    const cx = e.x + e.w / 2 + (e.mode === 'windup' ? Math.sin(t * 2.3) * 1.2 : 0);
    const base = e.y + e.h;
    const top = base - 22 - squish;
    const hw = 14 - squish * 0.6; // squash wider, stretch thinner

    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath();
    g.ellipse(cx, base, hw, 3, 0, 0, Math.PI * 2);
    g.fill();

    const body = g.createLinearGradient(0, top, 0, base);
    body.addColorStop(0, '#c084fc');
    body.addColorStop(1, '#6d28d9');
    g.fillStyle = body;
    g.shadowColor = '#9b5de5';
    g.shadowBlur = 10;
    g.beginPath();
    g.moveTo(cx - hw, base);
    g.bezierCurveTo(cx - hw - 2, top + 6, cx - 8, top, cx, top);
    g.bezierCurveTo(cx + 8, top, cx + hw + 2, top + 6, cx + hw, base);
    g.closePath();
    g.fill();
    g.shadowBlur = 0;

    g.fillStyle = e.mode === 'windup' || e.mode === 'lunge' ? '#ff3b5c' : '#f15bb5';
    for (let i = -1; i <= 1; i++) {
      g.beginPath();
      g.moveTo(cx + i * 8 - 3, top + 3);
      g.lineTo(cx + i * 8, top - 6 - squish);
      g.lineTo(cx + i * 8 + 3, top + 3);
      g.fill();
    }

    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.beginPath();
    g.ellipse(cx - 6, top + 7, 3, 2, -0.5, 0, Math.PI * 2);
    g.fill();

    // angry eyes shifted toward the walking direction, slanted brows, little fangs
    const ex = cx + dir * 2;
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(ex - 5, top + 12, 4, 0, Math.PI * 2);
    g.arc(ex + 5, top + 12, 4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#10142c';
    g.beginPath();
    g.arc(ex - 5 + dir * 1.5, top + 12, 2, 0, Math.PI * 2);
    g.arc(ex + 5 + dir * 1.5, top + 12, 2, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#10142c';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(ex - 9, top + 6);
    g.lineTo(ex - 2, top + 9);
    g.moveTo(ex + 9, top + 6);
    g.lineTo(ex + 2, top + 9);
    g.stroke();
    drawSlimeMarks(g, e, cx, top, t);
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(ex - 4, top + 17);
    g.lineTo(ex - 2, top + 21);
    g.lineTo(ex, top + 17);
    g.moveTo(ex, top + 17);
    g.lineTo(ex + 2, top + 21);
    g.lineTo(ex + 4, top + 17);
    g.fill();
  }
}

function drawCube(g: CanvasRenderingContext2D, c: Box, color: string, t: number) {
  const y = c.y + Number((c as Cube).held) * Math.sin(t / 8) * 1.5;
  g.fillStyle = '#4a4f57';
  g.fillRect(c.x, y, c.w, c.h);
  g.fillStyle = '#2c3036';
  g.fillRect(c.x + 3, y + 3, c.w - 6, c.h - 6);
  g.strokeStyle = '#8b929c';
  g.lineWidth = 2;
  g.strokeRect(c.x + 1, y + 1, c.w - 2, c.h - 2);
  g.fillStyle = color;
  g.shadowColor = color;
  g.shadowBlur = 8;
  g.beginPath();
  g.arc(c.x + c.w / 2, y + c.h / 2, 4, 0, Math.PI * 2);
  g.fill();
  g.shadowBlur = 0;
}

export function drawPuzzle(g: CanvasRenderingContext2D, s: GameState, t: number) {
  const { plates, gate, cubes, open } = s;
  const color = open ? '#7de2d1' : '#ff9d3d';
  drawPlatform(g, s.shelf, t);
  plates.forEach(pl => {
    const pressed = cubes.some(c => !c.held && overlaps(c, pl));
    g.fillStyle = '#23262b';
    g.fillRect(pl.x - 4, pl.y + 2, pl.w + 8, 4);
    g.fillStyle = pressed ? '#7de2d1' : '#c9731f';
    g.shadowColor = g.fillStyle;
    g.shadowBlur = pressed ? 12 : 0;
    g.fillRect(pl.x, pl.y + (pressed ? 3 : 0), pl.w, pressed ? 3 : 4);
    g.shadowBlur = 0;
  });
  // glowing wire from each plate to the gate
  g.strokeStyle = color;
  g.globalAlpha = open ? 0.9 : 0.35;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(plates[0].x + plates[0].w, GROUND - 1);
  g.lineTo(gate.x + gate.w / 2, GROUND - 1);
  g.moveTo(plates[1].x + plates[1].w, plates[1].y + 6);
  g.lineTo(s.shelf.x + s.shelf.w - 4, plates[1].y + 6);
  g.lineTo(s.shelf.x + s.shelf.w - 4, s.shelf.y + s.shelf.h);
  g.moveTo(s.shelf.x + s.shelf.w - 4, GROUND - 1);
  g.lineTo(gate.x + gate.w / 2, GROUND - 1);
  g.stroke();
  g.globalAlpha = 1;
  g.fillStyle = '#33383e';
  g.fillRect(gate.x - 4, gate.y, gate.w + 8, 8);
  g.fillRect(gate.x - 4, GROUND - 6, gate.w + 8, 6);
  if (!open) {
    g.fillStyle = `rgba(255,157,61,${0.35 + Math.sin(t / 5) * 0.1})`;
    g.shadowColor = '#ff9d3d';
    g.shadowBlur = 14;
    g.fillRect(gate.x + 3, gate.y + 8, gate.w - 6, gate.h - 14);
    g.shadowBlur = 0;
    g.fillStyle = 'rgba(255,230,180,0.8)';
    for (let y = gate.y + ((t * 2) % 24); y < GROUND - 8; y += 24) g.fillRect(gate.x + 3, y, gate.w - 6, 2);
  }
  for (const c of cubes) drawCube(g, c, color, t);
}

export function drawKeyGem(g: CanvasRenderingContext2D, key: Coin, t: number) {
  if (key.got) return;
  const cx = key.x + 10;
  const cy = key.y + 10 + Math.sin(t / 15) * 3;
  const r = 10 + Math.sin(t / 8) * 1.5;
  g.save();
  g.translate(cx, cy);
  g.rotate(t / 40);
  g.fillStyle = '#ffd166';
  g.shadowColor = '#ffd166';
  g.shadowBlur = 24;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rad = i % 2 ? r * 0.55 : r + 3;
    g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  g.closePath();
  g.fill();
  g.shadowBlur = 0;
  g.fillStyle = '#fff6d6';
  g.beginPath();
  g.arc(0, 0, 3, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

export function drawPortal(g: CanvasRenderingContext2D, t: number, open: boolean) {
  const px = LEVEL_W - 90;
  const color = open ? '#7de2d1' : '#e0566b';
  g.strokeStyle = color;
  g.lineWidth = 5;
  g.fillStyle = open ? `rgba(125,226,209,${0.25 + Math.sin(t / 15) * 0.1})` : 'rgba(224,86,107,0.18)';
  g.beginPath();
  g.ellipse(px, GROUND - 40, 22, 40, 0, 0, Math.PI * 2);
  g.shadowColor = color;
  g.shadowBlur = open ? 20 : 8;
  g.fill();
  g.stroke();
  g.shadowBlur = 0;
  if (open) {
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(px, GROUND - 40, 12, 26, 0, t / 20, t / 20 + Math.PI * 1.4);
    g.stroke();
    g.globalAlpha = 0.5;
    g.beginPath();
    g.ellipse(px, GROUND - 40, 17, 34, 0, -t / 14, -t / 14 + Math.PI);
    g.stroke();
    g.globalAlpha = 1;
    // motes drawn inward toward the centre
    g.fillStyle = '#d8fff8';
    for (let i = 0; i < 6; i++) {
      const k = 1 - ((t / 60 + i / 6) % 1);
      const a = i * 2.4 + t / 50;
      g.globalAlpha = 1 - k;
      g.fillRect(px + Math.cos(a) * 30 * k - 1, GROUND - 40 + Math.sin(a) * 50 * k - 1, 2, 2);
    }
    g.globalAlpha = 1;
    return;
  }
  // padlock
  g.fillStyle = color;
  g.fillRect(px - 8, GROUND - 42, 16, 12);
  g.lineWidth = 3;
  g.beginPath();
  g.arc(px, GROUND - 42, 5, Math.PI, 0);
  g.stroke();
}

function poly(g: CanvasRenderingContext2D, pts: number[][]) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

// Wraith: a hunched, forward-leaning figure. Knee-bent legs keep a foot planted, the upper body hunches
// over the hips (more when running, tilting back when rising), and long cloth strips stream behind.
// Two-segment arm from the shoulder (sx, sy); angles are from straight down, positive forward.
// Bony hand pointing along `dir` (from straight down): a small palm, four tapering fingers that curl at the
// tip and fan out as `open` goes 0 -> 1, and a thumb on the side facing forward.
function drawHand(g: CanvasRenderingContext2D, x: number, y: number, dir: number, open: number) {
  g.save();
  g.translate(x, y);
  g.rotate(-dir);
  g.fillStyle = '#c9cdbd';
  poly(g, [
    [-1.6, -0.5],
    [1.6, -0.5],
    [1.3, 2.2],
    [-1.3, 2.2],
  ]);
  g.fill();
  g.strokeStyle = '#c9cdbd';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const lengths = [3.2, 4, 3.8, 3];
  lengths.forEach((len, i) => {
    const base = ((i - 1.5) / 1.5) * (0.12 + open * 0.4);
    const curl = 0.55 * (1 - open) + 0.15;
    const bx = (i - 1.5) * 0.85;
    g.lineWidth = 0.75;
    g.beginPath();
    g.moveTo(bx, 2);
    const mx = bx + Math.sin(base) * len * 0.6;
    const my = 2 + Math.cos(base) * len * 0.6;
    g.lineTo(mx, my);
    g.lineTo(mx + Math.sin(base + curl) * len * 0.5, my + Math.cos(base + curl) * len * 0.5);
    g.stroke();
  });
  // thumb
  g.lineWidth = 0.9;
  g.beginPath();
  g.moveTo(1.4, 0.3);
  g.lineTo(1.4 + Math.sin(0.9 + open * 0.5) * 2.4, 0.3 + Math.cos(0.9 + open * 0.5) * 2.4);
  g.stroke();
  g.restore();
}

function drawArm(
  g: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  upper: number,
  lower: number,
  color: string,
  open = 0.3
) {
  const ex = sx + Math.sin(upper) * BODY.upperArm;
  const ey = sy + Math.cos(upper) * BODY.upperArm;
  const hx = ex + Math.sin(lower) * BODY.foreArm;
  const hy = ey + Math.cos(lower) * BODY.foreArm;
  g.lineCap = 'round';
  g.strokeStyle = color;
  // deltoid cap, then a thick upper arm with a bicep bulge and a slimmer forearm
  g.fillStyle = color;
  g.beginPath();
  g.arc(sx, sy, 2.7, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 4.8;
  g.beginPath();
  g.moveTo(sx, sy);
  g.lineTo(ex, ey);
  g.stroke();
  g.lineWidth = 4.2;
  g.beginPath();
  g.moveTo(sx + (ex - sx) * 0.3, sy + (ey - sy) * 0.3);
  g.lineTo(sx + (ex - sx) * 0.65, sy + (ey - sy) * 0.65);
  g.stroke();
  g.lineWidth = 3.4;
  g.beginPath();
  g.moveTo(ex, ey);
  g.lineTo(hx, hy);
  g.stroke();
  // cuff: a light band just above the wrist
  g.strokeStyle = '#5a6068';
  g.lineWidth = 3.6;
  g.beginPath();
  g.moveTo(hx - Math.sin(lower) * 1.6, hy - Math.cos(lower) * 1.6);
  g.lineTo(hx - Math.sin(lower) * 0.4, hy - Math.cos(lower) * 0.4);
  g.stroke();
  drawHand(g, hx, hy, lower, open);
  g.lineCap = 'butt';
  return { hx, hy, ex, ey };
}

const SCALE = 0.92;

// Walk and run are separate movements: below 35% of the speed ramp it is a walk, above 75% a run, with a short
// blend between.
const gaitBlend = (r: number) => {
  const k = Math.min(1, Math.max(0, (r - 0.35) / 0.4));
  return k * k * (3 - 2 * k);
};

// Stride phase in cycles, advanced by distance walked so planted feet stay still while the stride length changes
// with `run`. Kept per player object, since drawPlayer is called once per frame.
const cycles = new WeakMap<object, { x: number; cycle: number }>();
function cycleOf(p: Player) {
  const c = cycles.get(p) ?? { x: p.x, cycle: 0 };
  if (p.ground) c.cycle += Math.abs(p.x - c.x) / strideLength(SCALE, gaitBlend(p.run));
  c.x = p.x;
  cycles.set(p, c);
  return c.cycle;
}

const HIP_STAND = BODY.standHip;
const HEM_LAG = 7;

// Landing impact 0..1 from the fall speed, decaying over a few frames.
const impacts = new WeakMap<object, { vy: number; air: boolean; k: number }>();
function impactOf(p: Player) {
  const s = impacts.get(p) ?? { vy: 0, air: false, k: 0 };
  s.k *= 0.75;
  if (p.ground && s.air && s.vy > 3) s.k = Math.min(1, s.vy / 11);
  s.air = !p.ground;
  s.vy = p.vy;
  impacts.set(p, s);
  return s.k;
}

// Slash effect: replay the cut a few frames back and fill the swept area, so a bright crescent follows the
// blade. Drawn in the player's frame, so it moves with the player (shortcut: no world-space trail).
function drawSlash(g: CanvasRenderingContext2D, cooldown: number) {
  const AGES = 16;
  const all = Array.from({ length: AGES + 1 }, (_, i) => swordPose(cooldown + i * 0.5));
  const past = all.filter(s => s.cutting);
  if (past.length <= 2) return;
  // once the cut has passed, the newest cutting pose is in the past: fade the whole trail out with that lag
  const fade = 1 - all.findIndex(s => s.cutting) / AGES;
  const at = (s: typeof past[number], l: number) => [s.hand.x + Math.cos(s.theta) * l, s.hand.y + bladeY(s.theta, l)];
  // one crescent: the tip's path is the sharp outer edge, the inner edge falls away to a point behind it
  const n = past.length;
  const age = (i: number) => 1 - i / (n - 1);
  const outer = past.map(s => at(s, BLADE + 8));
  const inner = past.map((s, i) => at(s, BLADE + 8 - 30 * age(i) ** 0.6 * Math.min(1, 4 * age(i) + 0.3)));
  const mid = past.map((s, i) => at(s, BLADE + 8 - 12 * age(i) ** 0.6));
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = fade * fade;
  g.fillStyle = 'rgba(60,170,200,0.35)';
  poly(g, [...outer, ...[...inner].reverse()]);
  g.fill();
  g.fillStyle = 'rgba(160,240,230,0.5)';
  poly(g, [...outer, ...[...mid].reverse()]);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = 2;
  g.lineCap = 'round';
  g.beginPath();
  outer.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
  g.restore();
}

// in the slash (hipShift not null) the front foot steps forward with the hips, lifting mid-step, and the back foot is dragged up
function groundLeg(dist: number, side: -1 | 1, run: number, walk: number, hipShift: number | null) {
  const g0 = gait(dist, side, SCALE, run);
  const shift = hipShift ?? 0;
  const step = shift * (side === 1 ? 0.8 : 0.35);
  const lift = hipShift !== null && side === 1 ? Math.sin((Math.PI * shift) / 10) * 4 : 0;
  const fx = lerp(side * 3, g0.x, walk) - shift + step;
  const fy = lerp(HIP_STAND, g0.y, walk) - lift;
  return { ...solveLeg(fx, fy), side, roll: g0.roll * walk };
}

// 0..1 progress of a mantle, undefined unless the player is pulling up
const climbOf = (p: Player) => (p.climb ? p.climb.t / CLIMB_FRAMES : undefined);

// Where the planted hands are relative to the shoulder (local units), from how far the body has risen and moved forward.
function gripOf(p: Player) {
  if (!p.climb) return undefined;
  const rise = (p.climb.y0 - p.y) / SCALE;
  const fwd = ((p.x - p.climb.x0) * p.facing) / SCALE;
  return { x: 9.4 - fwd, y: -16.5 + rise };
}

function airLeg(vy: number, side: -1 | 1, hang = false, climb?: number) {
  if (climb !== undefined) {
    // legs scramble: the front knee comes up onto the ledge, the back leg trails
    const k = Math.min(1, climb / 0.6);
    const front = side === 1;
    return {
      ...solveLeg(lerp(2, front ? 13 : -3, k), lerp(29, front ? 15 : 24, k)),
      side,
      roll: front ? -0.4 * k : 0.2,
    };
  }
  if (hang) vy = 0.5;
  const rising = vy < 0;
  const ang = rising ? 0.9 : 0.25;
  const fx = Math.sin(ang * side * 0.7 + 0.15) * 15;
  const fy = Math.cos(ang * side * 0.7 + 0.15) * (rising ? 18 : 29);
  return { ...solveLeg(fx, fy), side, roll: rising ? -0.4 : 0.3 };
}

// arms thrown up and back while rising, spread out for balance while falling
function airArm(vy: number, side: -1 | 1, hang = false, grip?: { x: number; y: number }) {
  if (grip) {
    // hands stay planted on the ledge while the body rises past them, so the elbows fold back and down
    const sx = side === 1 ? SHOULDER.x : -3;
    return solveArm(
      sx,
      SHOULDER.y,
      sx + grip.x - (side === 1 ? 0 : 3),
      SHOULDER.y + grip.y,
      BODY.upperArm,
      BODY.foreArm
    );
  }
  if (hang) return { upper: side === 1 ? 2.62 : 2.55, lower: side === 1 ? 2.62 : 2.55 }; // hands reach the ledge edge
  const front = side === 1;
  if (vy < 0) return { upper: front ? 2.4 : 1.7, lower: front ? 2.9 : 2.2 };
  return { upper: front ? 0.9 : -0.6, lower: front ? 1.3 : -0.9 };
}

// lean into the run, tip back when rising, forward when falling; near-upright at rest
function baseHunch(air: boolean, vy: number, breathe: number, run: number, walk: number) {
  if (air) return vy < 0 ? -0.04 : 0.14;
  return lerp(0.05 + breathe * 0.015, 0.38 * run, walk);
}

function drawLeg(g: CanvasRenderingContext2D, { knee, foot, side, roll }: ReturnType<typeof airLeg>) {
  g.strokeStyle = side === -1 ? '#16181c' : '#2b2e33';
  g.lineCap = 'round';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(knee.x, knee.y);
  g.stroke();
  // calf: widest just below the knee, tapering to the ankle
  g.lineWidth = 5.6;
  g.beginPath();
  g.moveTo(knee.x, knee.y);
  g.lineTo(knee.x + (foot.x - knee.x) * 0.45, knee.y + (foot.y - knee.y) * 0.45);
  g.stroke();
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(knee.x + (foot.x - knee.x) * 0.4, knee.y + (foot.y - knee.y) * 0.4);
  g.lineTo(foot.x, foot.y);
  g.stroke();
  g.lineCap = 'butt';
  g.save();
  g.translate(foot.x, foot.y);
  g.rotate(-roll);
  g.fillStyle = '#0b0c0e';
  poly(g, [
    [-2.6, -4.5],
    [2.4, -4.5],
    [3, -2.5],
    [8.5, -0.8],
    [8.5, 1.2],
    [-3, 1.2],
  ]);
  g.fill();
  g.fillStyle = '#5a6068';
  g.fillRect(-3, 0.2, 11.5, 1); // sole edge, so the foot reads against the dark ground
  g.restore();
}

// each coat panel's hem swings with the same-side leg and trails behind the motion; at rest it sways a little
function hemMotion(vy: number, t: number, dist: number, speed: number, run: number, walk: number, air: boolean) {
  const legL = gait(dist - HEM_LAG, -1, SCALE, run).x * walk;
  const legR = gait(dist - HEM_LAG, 1, SCALE, run).x * walk;
  const trail = speed * run * 2.5 + (air ? 1 : 0);
  const idleSway = air ? 0 : Math.sin(t / 25) * 0.5 * (1 - walk);
  return {
    hemBack: -trail + legL * 0.45 + idleSway,
    hemFront: -trail + legR * 0.45 - idleSway,
    hemLift: air ? Math.max(-3, Math.min(4, vy * 0.6)) : 0,
  };
}

function walkArm(t: number, dist: number, side: -1 | 1, run: number, walk: number) {
  const sway = Math.sin(t / 25) * 0.05;
  const idle = { upper: side * 0.06 + sway, lower: 0.25 + side * 0.04 + sway };
  const swung = armPose(dist, side === 1 ? -1 : 1, SCALE, run);
  return { upper: lerp(idle.upper, swung.upper, walk), lower: lerp(idle.lower, swung.lower, walk) };
}

type SwordPose = NonNullable<ReturnType<typeof swordPose>> | null;

// The sword rests at the hip: the scabbard points back from the mouth at the front of the hip, hilt forward.
function drawScabbard(g: CanvasRenderingContext2D, swing: SwordPose) {
  g.save();
  g.translate(swing?.saya ?? KOIGUCHI.x, KOIGUCHI.y);
  g.rotate(0.12);
  g.fillStyle = '#111316';
  poly(g, [
    [1.5, -2],
    [-BLADE - 1, -1.2],
    [-BLADE - 1, 1.2],
    [1.5, 2],
  ]);
  g.fill();
  g.fillStyle = '#c9a24a';
  g.fillRect(-0.5, -2.4, 2.4, 4.8);
  g.restore();
}

// The hand leaves the hip, draws forward, and the blade turns flat to cut across the front.
function drawDrawnBlade(g: CanvasRenderingContext2D, swing: NonNullable<SwordPose>, cooldown: number, hunch: number) {
  const hand = swing.hand;
  // the torso leans forward when running; keep the cut level by turning the blade back against the lean
  g.save();
  g.translate(hand.x, hand.y);
  g.rotate(-hunch);
  g.translate(-hand.x, -hand.y);
  drawSlash(g, cooldown);
  // blade: a thin polygon from the hand to the tip, a little thicker as it turns towards the viewer
  // (the tip travels round an ellipse seen from the side, so it reads as a sweep, not a thrust)
  const l = BLADE * swing.d;
  const tip = [hand.x + Math.cos(swing.theta) * l, hand.y + bladeY(swing.theta, l)];
  const dx = tip[0] - hand.x;
  const dy = tip[1] - hand.y;
  const norm = Math.hypot(dx, dy) || 1;
  const half = 0.6 + Math.abs(Math.sin(swing.theta)) * 1.2;
  const nx = (-dy / norm) * half;
  const ny = (dx / norm) * half;
  g.fillStyle = '#f2fbff';
  g.shadowColor = '#7de2d1';
  // glow flares while the blade is turning fastest, mid-cut
  g.shadowBlur = 8 + (swing.cutting ? Math.sin(swing.theta) * 10 : 0);
  poly(g, [
    [hand.x + nx, hand.y + ny],
    [tip[0] + nx * 0.3, tip[1] + ny * 0.3],
    [tip[0] - nx * 0.3, tip[1] - ny * 0.3],
    [hand.x - nx, hand.y - ny],
  ]);
  g.fill();
  g.shadowBlur = 0;
  // hilt and guard behind the hand, along the blade
  g.save();
  g.translate(hand.x, hand.y);
  g.rotate(Math.atan2(dy, dx));
  g.fillStyle = '#23262b';
  g.fillRect(-6, -1.2, 6, 2.4);
  g.fillStyle = '#ffd166';
  g.fillRect(-0.4, -3, 1.8, 6);
  g.restore();
  g.restore();
}

function drawSword(
  g: CanvasRenderingContext2D,
  swing: SwordPose,
  cooldown: number,
  hunch: number,
  shoulder: { x: number; y: number },
  rest: { upper: number; lower: number },
  openness: number
) {
  drawScabbard(g, swing);
  if (!swing) {
    // sheathed: the hilt sticks out at the hip and the hand hangs near it
    g.fillStyle = '#23262b';
    g.fillRect(KOIGUCHI.x, KOIGUCHI.y - 1.3, 6, 2.6);
    drawArm(g, shoulder.x, shoulder.y, rest.upper, rest.lower, '#33383e', openness);
    return;
  }
  const arm = solveArm(shoulder.x, shoulder.y, swing.hand.x, swing.hand.y, BODY.upperArm, BODY.foreArm);
  drawDrawnBlade(g, swing, cooldown, hunch);
  drawArm(g, shoulder.x, shoulder.y, arm.upper, arm.lower, '#33383e', 0);
}

// While the sword moves, the back hand holds the scabbard and pulls it back as the blade is drawn.
function drawBackArm(
  g: CanvasRenderingContext2D,
  swing: SwordPose,
  sx: number,
  walking: { upper: number; lower: number },
  open: number
) {
  const arm = swing ? solveArm(sx, SHOULDER.y, swing.saya, KOIGUCHI.y, BODY.upperArm, BODY.foreArm) : walking;
  drawArm(g, sx, SHOULDER.y, arm.upper, arm.lower, '#16181c', swing ? 0 : open);
}

// Wraith: stands tall with a slight forward lean. Legs follow a distance-driven walk cycle with two-bone IK
// (planted feet don't slide); long cloth strips stream behind.
export function drawPlayer(g: CanvasRenderingContext2D, p: Player, t: number, cooldown: number) {
  const swing = cooldown > 0 ? swordPose(cooldown) : null;
  const air = !p.ground;
  // the pelvis drives forward in the slash; the feet follow in a step
  const hipShift = air ? 0 : swing?.hip ?? 0;
  const walk = p.ground ? p.walk : 0;
  const speed = air ? Math.min(1, Math.abs(p.vx) / 3.5) : walk;
  const breathe = Math.sin(t / 25);
  // Overlapping motion: the legs lead and each upper-body part follows a little later in the cycle, so the
  // figure flows instead of moving as one block. Phase advances with distance travelled, like the gait.
  const run = gaitBlend(p.run);
  const cycle = cycleOf(p);
  const dist = cycle * strideLength(SCALE, run);
  const phase = 2 * Math.PI * cycle;
  const torsoDip = lerp(breathe * 0.35, Math.cos(2 * phase - 0.9) * lerp(-0.7, 1.3, run), walk);
  const shoulderShift = lerp(Math.sin(t / 60) * 0.3, Math.cos(phase) * lerp(0.6, 1.3, run), walk);
  const hunchWave = lerp(Math.sin(t / 70) * 0.015, Math.sin(2 * phase - 0.6) * 0.06, walk);
  const headWave = lerp(Math.sin(t / 37) * 0.03, Math.sin(2 * phase - 1.5) * 0.1, walk);
  const headDip = lerp(breathe * 0.2, Math.cos(2 * phase - 1.8) * 0.9, walk);
  const hunch =
    (p.hang ? (climbOf(p) ?? 0) * 0.5 : baseHunch(air, p.vy, breathe, run, walk)) + hunchWave + (swing?.lean ?? 0);
  const headTilt = 0.05 + speed * 0.1 + (air && p.vy > 0 ? 0.05 : 0) + headWave;
  const { hemBack, hemFront, hemLift } = hemMotion(p.vy, t, dist, speed, run, walk, air);
  const base = p.y + p.h;

  const slashShift = swing ? hipShift : null;
  const legs = ([-1, 1] as const).map(side => {
    if (air) return airLeg(p.vy, side, !!p.hang, climbOf(p));
    return groundLeg(dist, side, run, walk, slashShift);
  });
  const armAngles = (side: -1 | 1) =>
    air ? airArm(p.vy, side, !!p.hang, gripOf(p)) : walkArm(t, dist, side, run, walk);
  const hipY = air ? -27 : -lerp(HIP_STAND, gait(dist, -1, SCALE, run).hip, walk);

  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.beginPath();
  g.ellipse(p.x + p.w / 2, base, air ? 6 : 9, air ? 1.5 : 2, 0, 0, Math.PI * 2);
  g.fill();

  // squash on landing, stretch while rising fast; anchored at the feet
  const impact = impactOf(p);
  const stretch = air ? Math.min(0.08, Math.max(0, -p.vy) * 0.008) : 0;
  const sy = 1 - impact * 0.14 + stretch;
  const sxk = 1 + impact * 0.1 - stretch * 0.6;

  g.save();
  g.translate(p.x + p.w / 2, base);
  g.scale(p.facing * SCALE * sxk, SCALE * sy);
  g.translate(hipShift, hipY);

  g.lineJoin = 'miter';
  for (const leg of legs) drawLeg(g, leg);

  // upper body, leaning slightly forward from the hips
  g.translate(0, torsoDip);
  g.rotate(hunch);

  const open = air ? 1 : 0.3;
  drawBackArm(g, swing, -3 - shoulderShift, armAngles(-1), open);

  // tailored long coat: fitted chest, a defined waist, and a skirt that flares below it. The front is
  // buttoned from the collar to the waist and opens below, showing the tunic. The skirt edges swing with the legs.
  const hem = 23 - hemLift;
  const waistY = -9;
  const skirtFront = (k: number) => 4 + hemFront * k;
  // torn, uneven hem: jagged points from the back corner to the front corner, swaying a little
  const rag = Array.from({ length: 13 }, (_, i) => {
    const k = (i + 1) / 14;
    const down = (i % 2 ? -5 : 7) + ((i * 7) % 5) - 2 + Math.sin(t / 90 + i * 2) * 0.9;
    return [(-7.5 + hemBack) * (1 - k) + (skirtFront(1) + 4) * k, hem - 1.5 + down] as number[];
  });
  const tattered = [[-7.5 + hemBack, hem + 1], ...rag, [skirtFront(1) + 4, hem]];
  g.fillStyle = '#08090b';
  poly(g, [
    [2, waistY],
    [skirtFront(0.3), 0],
    [skirtFront(0.8) + 1, hem - 1],
    [skirtFront(1) - 3, hem - 1],
  ]);
  g.fill();

  // skirt: flares from the waist, back edge trails, front edge opens
  g.fillStyle = '#16181c';
  poly(g, [
    [-6, waistY],
    [5, waistY],
    [skirtFront(0.3), 0],
    ...[...tattered].reverse(),
    [-5.5 + hemBack * 0.4, 1],
    [-6, waistY],
  ]);
  g.fill();
  g.fillStyle = '#2b2e33';
  poly(g, [
    [-3, waistY],
    [5, waistY],
    [skirtFront(0.3) - 1, 0],
    [skirtFront(1) + 4, hem],
    [skirtFront(1) - 3, hem - 0.5],
    [skirtFront(0.5) - 3, 2],
    [-1, waistY + 2],
  ]);
  g.fill();

  // bodice: shoulders about a head and a half wide, narrowing to the waist
  g.fillStyle = '#2b2e33';
  poly(g, [
    [-5.5, -19],
    [5.5, -19],
    [6.5, -16],
    [5.5, -12],
    [4.5, waistY],
    [-4.5, waistY],
    [-5.5, -12],
    [-6.5, -16],
  ]);
  g.fill();
  g.fillStyle = '#16181c';
  poly(g, [
    [-5.5, -19],
    [-1, -19],
    [-1, waistY],
    [-4.5, waistY],
    [-5.5, -12],
    [-6.5, -16],
  ]);
  g.fill();

  // lapels: a V from the collar to the top button, and trim down the buttoned front
  g.fillStyle = '#5a6068';
  poly(g, [
    [2.2, -21.5],
    [5.8, -19],
    [4, -13.5],
    [1.4, -16],
  ]);
  g.fill();
  g.strokeStyle = '#5a6068';
  g.lineWidth = 0.8;
  g.beginPath();
  g.moveTo(4, -13.5);
  g.lineTo(4.5, waistY);
  g.lineTo(skirtFront(0.3) - 1, 0);
  for (const [x, y] of [...tattered].reverse()) g.lineTo(x, y);
  g.stroke();
  g.fillStyle = '#c9a24a';
  for (const by of [-12.5, -10.5]) g.fillRect(3.4, by, 1, 1);

  // rips up the skirt: dark slits from the torn hem, showing the tunic beneath
  g.fillStyle = '#08090b';
  for (const [rx, len] of [
    [-4, 9],
    [-0.5, 12],
    [3, 7],
  ]) {
    const sway = hemBack * 0.3 + Math.sin(t / 110 + rx) * 0.5;
    poly(g, [
      [rx - 0.8, hem - len],
      [rx + 0.8 + sway, hem + 1],
      [rx - 1.4 + sway, hem + 1],
    ]);
    g.fill();
  }

  // cloth texture: fold creases down the skirt and across the elbow, a stitched seam and a patch
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(0,0,0,0.45)';
  g.lineWidth = 0.7;
  for (const [fx, fl] of [
    [-5, 12],
    [-2.5, 15],
    [0.5, 13],
    [2.5, 10],
  ]) {
    g.beginPath();
    g.moveTo(fx, waistY + 3);
    g.quadraticCurveTo(fx + hemBack * 0.15 - 0.8, (waistY + hem) / 2, fx + hemBack * 0.3 - 1, waistY + fl + 4);
    g.stroke();
  }
  g.strokeStyle = 'rgba(255,255,255,0.1)';
  g.beginPath();
  g.moveTo(-4, -17);
  g.lineTo(-3.5, waistY);
  g.moveTo(1, waistY + 4);
  g.lineTo(0.5 + hemBack * 0.2, hem - 4);
  g.stroke();
  g.setLineDash([1, 1.2]);
  g.strokeStyle = 'rgba(200,200,190,0.35)';
  g.beginPath();
  g.moveTo(-1.5, -18);
  g.lineTo(-1.5, waistY);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = '#3a3d34'; // mended patch
  g.fillRect(-4.5, 2, 3.5, 3.5);
  g.strokeStyle = 'rgba(200,200,190,0.4)';
  g.lineWidth = 0.4;
  g.strokeRect(-4.5, 2, 3.5, 3.5);
  g.lineCap = 'butt';

  // high collar
  g.fillStyle = '#202328';
  poly(g, [
    [-5, -19],
    [-2.5, -21.5],
    [2.5, -21.5],
    [5, -19],
  ]);
  g.fill();

  // front arm, in front of the robe
  const front = armAngles(1);
  drawSword(g, swing, cooldown, hunch, { x: SHOULDER.x + shoulderShift, y: SHOULDER.y }, front, open);

  // hooded head: the hood is the original shape, scaled up so the head is about a sixth of the height
  g.save();
  g.translate(1.5 + shoulderShift * 0.4, -20 + headDip);
  g.rotate(headTilt);
  g.fillStyle = '#08090b';
  g.fillRect(-2, -1, 4, 3);
  g.scale(0.65, 0.65);
  g.fillStyle = '#2b2e33';
  poly(g, [
    [-8, 0],
    [-6, -17],
    [0, -20],
    [6, -15],
    [7, -5],
    [5, 0],
  ]);
  g.fill();
  g.fillStyle = '#16181c';
  poly(g, [
    [-8, 0],
    [-6, -17],
    [0, -20],
    [-1, -4],
    [-3, 0],
  ]);
  g.fill();
  g.fillStyle = '#020208';
  poly(g, [
    [-1, -16],
    [5, -13],
    [6, -5],
    [3, -1],
    [-1, -4],
  ]);
  g.fill();
  g.fillStyle = `rgba(160,255,200,${0.5 + Math.sin(t / 14) * 0.2})`;
  g.shadowColor = '#9fffc8';
  g.shadowBlur = 6;
  poly(g, [
    [1, -10.5],
    [3.2, -10],
    [3.2, -9],
    [1, -9.5],
  ]);
  g.fill();
  poly(g, [
    [4, -10],
    [5.6, -11],
    [5.6, -10],
    [4, -9],
  ]);
  g.fill();
  g.shadowBlur = 0;
  g.restore();

  g.restore();
}
