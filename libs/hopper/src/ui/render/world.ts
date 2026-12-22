import { GROUND, HOLE_W } from '../../data/level';
import { BODY } from './body';
import { BLADE, bladeY, KOIGUCHI, SHOULDER, solveArm, swordPose } from './sword';
import { armPose, gait, solveLeg, strideLength } from './gait';
import { climbHands, REST_OPEN, swordHands, type HandPose } from './hands';
import { CLIMB_FRAMES, overlaps } from '../../data/game';
import type { Box, Coin, Cube, Enemy, GameState, Hole, Platform, Player } from '../../data/types';

const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;

export const STYLE = {
  ground: { top: '#5a5a82', bottom: '#2c2c48', edge: '#7de2d1' },
  stone: { top: '#5a5a82', bottom: '#2c2c48', edge: '#7de2d1' },
  slab: { top: '#6b5b7b', bottom: '#352a45', edge: '#e8a0bf' },
  ledge: { top: '#8a93a8', bottom: '#4a5068', edge: '#e6f6ff' },
  pillar: { top: '#7a5a4a', bottom: '#3a2a24', edge: '#ffd166' },
  moss: { top: '#3f6b4a', bottom: '#22392a', edge: '#6ee06e' },
  ice: { top: '#9fd8f0', bottom: '#4a86b0', edge: '#ffffff' },
} as const;

function drawPlatform(ctx: CanvasRenderingContext2D, platform: Platform, time: number) {
  const { x, y, w, h, kind } = platform;
  const style = STYLE[kind];
  const fill = ctx.createLinearGradient(0, y, 0, y + h);
  fill.addColorStop(0, style.top);
  fill.addColorStop(1, style.bottom);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);

  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  if (kind === 'ice') {
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    for (let stripeX = 10; stripeX < w; stripeX += 22) ctx.fillRect(x + stripeX, y + 3, 2, h - 5);
  } else if (kind === 'pillar') {
    for (let stripeY = 12; stripeY < h; stripeY += 14) ctx.fillRect(x, y + stripeY, w, 2);
  } else if (kind !== 'ledge') {
    for (let seamX = 24; seamX < w; seamX += 24) ctx.fillRect(x + seamX, y + 6, 2, h - 6);
  }

  ctx.fillStyle = style.edge;
  ctx.fillRect(x, y, w, kind === 'ledge' ? 2 : 4);
  if (kind === 'moss') {
    ctx.fillStyle = style.edge;
    for (let bladeX = 4; bladeX < w; bladeX += 11) ctx.fillRect(x + bladeX, y + 4, 3, 4 + ((bladeX * 7) % 5));
  }
  if (kind === 'ice') {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillRect(x + ((time * 1.5) % (w + 20)) - 10, y, 6, 3);
  }
  if (kind === 'ground') return;
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(x, y, w, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(x + 2, y + h, w - 4, 3);
}

export function drawPlatforms(ctx: CanvasRenderingContext2D, platforms: Platform[], time: number) {
  for (const platform of platforms) drawPlatform(ctx, platform, time);
}

const TEAL = { glow: '#7de2d1', faces: ['#e6fffb', '#a6f0e4', '#7de2d1', '#4fb8a8'], edge: '#2e8a7e' };
const GOLD = { glow: '#ffd166', faces: ['#fff6d6', '#ffe08a', '#ffd166', '#e0a63a'], edge: '#a8741c' };
const GIRDLE = -0.3;
const OUTLINE = [-0.55, -1, 0.55, -1, 1, GIRDLE, 0, 1, -1, GIRDLE];
// table, crown and pavilion facets, as [shade index, points] in a unit box
const FACETS: [number, number[]][] = [
  [0, [-0.55, -1, 0.55, -1, 0.3, GIRDLE, -0.3, GIRDLE]],
  [1, [-0.55, -1, -0.3, GIRDLE, -1, GIRDLE]],
  [2, [0.55, -1, 1, GIRDLE, 0.3, GIRDLE]],
  [2, [-1, GIRDLE, -0.3, GIRDLE, 0, 1]],
  [1, [-0.3, GIRDLE, 0.3, GIRDLE, 0, 1]],
  [3, [0.3, GIRDLE, 1, GIRDLE, 0, 1]],
];
const path = (ctx: CanvasRenderingContext2D, points: number[]) => {
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.closePath();
};

function drawCutGem(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  spin: number,
  look: typeof TEAL
) {
  ctx.save();
  ctx.translate(x, y);
  // spinning squashes the width and mirrors the facets, so the lit side swaps as it turns
  ctx.scale((spin < 0 ? -1 : 1) * (0.3 + 0.7 * Math.abs(spin)) * size, size);
  ctx.fillStyle = look.glow;
  ctx.shadowColor = look.glow;
  ctx.shadowBlur = size * 1.5;
  path(ctx, OUTLINE);
  ctx.fill();
  ctx.shadowBlur = 0;
  for (const [shade, points] of FACETS) {
    ctx.fillStyle = look.faces[shade];
    path(ctx, points);
    ctx.fill();
  }
  ctx.strokeStyle = look.edge;
  ctx.lineWidth = 1 / size;
  path(ctx, OUTLINE);
  ctx.stroke();
  ctx.restore();
  if (Math.abs(spin) > 0.85) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(x - size * 0.35, y - size * 0.8, 2, 2);
  }
}

export function drawGems(ctx: CanvasRenderingContext2D, coins: Coin[], time: number) {
  for (const gem of coins)
    if (!gem.got)
      drawCutGem(
        ctx,
        gem.x + 8,
        gem.y + 8 + Math.sin(time / 14 + gem.x) * 2,
        8,
        Math.cos(time / 18 + gem.x * 0.05),
        TEAL
      );
}

const squishes = new WeakMap<Enemy, number>();
function slimeSquish(enemy: Enemy, time: number) {
  const fixed = { windup: -7, lunge: 5, recover: -3 }[enemy.mode as 'windup' | 'lunge' | 'recover'];
  const target = fixed ?? Math.sin(time / 8 + enemy.x) * 2;
  const squish = lerp(squishes.get(enemy) ?? target, target, 0.25);
  squishes.set(enemy, squish);
  return squish;
}

function drawSlimeMarks(ctx: CanvasRenderingContext2D, enemy: Enemy, centerX: number, top: number, time: number) {
  if (enemy.mode === 'chase' && enemy.alert > 80) {
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('!', centerX - 3, top - 12);
  }
  if (enemy.mode === 'recover') {
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('*', centerX - 12 + Math.sin(time / 4) * 8, top - 6);
    ctx.fillText('*', centerX + 4 - Math.sin(time / 4) * 8, top - 8);
  }
}

export function drawSlimes(ctx: CanvasRenderingContext2D, enemies: Enemy[], time: number) {
  for (const enemy of enemies) {
    if (enemy.dead) continue;
    const squish = slimeSquish(enemy, time);
    const dir = enemy.dir;
    const centerX = enemy.x + enemy.w / 2 + (enemy.mode === 'windup' ? Math.sin(time * 2.3) * 1.2 : 0);
    const base = enemy.y + enemy.h;
    const top = base - 22 - squish;
    const halfWidth = 14 - squish * 0.6;

    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(centerX, base, halfWidth, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    const body = ctx.createLinearGradient(0, top, 0, base);
    body.addColorStop(0, '#c084fc');
    body.addColorStop(1, '#6d28d9');
    ctx.fillStyle = body;
    ctx.shadowColor = '#9b5de5';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(centerX - halfWidth, base);
    ctx.bezierCurveTo(centerX - halfWidth - 2, top + 6, centerX - 8, top, centerX, top);
    ctx.bezierCurveTo(centerX + 8, top, centerX + halfWidth + 2, top + 6, centerX + halfWidth, base);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = enemy.mode === 'windup' || enemy.mode === 'lunge' ? '#ff3b5c' : '#f15bb5';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(centerX + i * 8 - 3, top + 3);
      ctx.lineTo(centerX + i * 8, top - 6 - squish);
      ctx.lineTo(centerX + i * 8 + 3, top + 3);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(centerX - 6, top + 7, 3, 2, -0.5, 0, Math.PI * 2);
    ctx.fill();

    const eyeX = centerX + dir * 2;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(eyeX - 5, top + 12, 4, 0, Math.PI * 2);
    ctx.arc(eyeX + 5, top + 12, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#10142c';
    ctx.beginPath();
    ctx.arc(eyeX - 5 + dir * 1.5, top + 12, 2, 0, Math.PI * 2);
    ctx.arc(eyeX + 5 + dir * 1.5, top + 12, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#10142c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(eyeX - 9, top + 6);
    ctx.lineTo(eyeX - 2, top + 9);
    ctx.moveTo(eyeX + 9, top + 6);
    ctx.lineTo(eyeX + 2, top + 9);
    ctx.stroke();
    drawSlimeMarks(ctx, enemy, centerX, top, time);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(eyeX - 4, top + 17);
    ctx.lineTo(eyeX - 2, top + 21);
    ctx.lineTo(eyeX, top + 17);
    ctx.moveTo(eyeX, top + 17);
    ctx.lineTo(eyeX + 2, top + 21);
    ctx.lineTo(eyeX + 4, top + 17);
    ctx.fill();
  }
}

function drawCube(ctx: CanvasRenderingContext2D, box: Box, color: string, time: number) {
  const y = box.y + Number((box as Cube).held) * Math.sin(time / 8) * 1.5;
  ctx.fillStyle = '#4a4f57';
  ctx.fillRect(box.x, y, box.w, box.h);
  ctx.fillStyle = '#2c3036';
  ctx.fillRect(box.x + 3, y + 3, box.w - 6, box.h - 6);
  ctx.strokeStyle = '#8b929c';
  ctx.lineWidth = 2;
  ctx.strokeRect(box.x + 1, y + 1, box.w - 2, box.h - 2);
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(box.x + box.w / 2, y + box.h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}

export function drawPuzzle(ctx: CanvasRenderingContext2D, state: GameState, time: number) {
  const { plates, gate, cubes, open } = state;
  const color = open ? '#7de2d1' : '#ff9d3d';
  drawPlatform(ctx, state.shelf, time);
  const pressed = plates.map(plate => cubes.some(cube => !cube.held && overlaps(cube, plate)));
  plates.forEach((plate, i) => {
    ctx.fillStyle = '#23262b';
    ctx.fillRect(plate.x - 4, plate.y + 2, plate.w + 8, 4);
    ctx.fillStyle = pressed[i] ? '#7de2d1' : '#c9731f';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = pressed[i] ? 12 : 0;
    ctx.fillRect(plate.x, plate.y + (pressed[i] ? 3 : 0), plate.w, pressed[i] ? 3 : 4);
    ctx.shadowBlur = 0;
  });
  const shelfEdgeX = state.shelf.x + state.shelf.w - 4;
  const wires = [
    [
      [plates[0].x + plates[0].w, plates[0].y + plates[0].h - 1],
      [plates[0].x + plates[0].w, GROUND - 1],
      [gate.x + gate.w / 2, GROUND - 1],
    ],
    [
      [plates[1].x + plates[1].w, plates[1].y + 6],
      [shelfEdgeX, plates[1].y + 6],
      [shelfEdgeX, GROUND - 1],
      [gate.x + gate.w / 2, GROUND - 1],
    ],
    [
      [gate.x + gate.w / 2, GROUND - 1],
      [state.portalX + 30, GROUND - 1],
      [state.portalX + 30, state.portalY - 1],
    ],
  ];
  const lit = [pressed[0], pressed[1], state.key.got];
  const off = ['#ff9d3d', '#ff9d3d', '#e0566b'];
  ctx.lineWidth = 2;
  wires.forEach((pts, i) => {
    ctx.strokeStyle = lit[i] ? '#7de2d1' : off[i];
    ctx.globalAlpha = lit[i] ? 0.9 : 0.35;
    ctx.beginPath();
    pts.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#33383e';
  ctx.fillRect(gate.x - 4, gate.y, gate.w + 8, 8);
  ctx.fillRect(gate.x - 4, GROUND - 6, gate.w + 8, 6);
  if (!open) {
    ctx.fillStyle = `rgba(255,157,61,${0.35 + Math.sin(time / 5) * 0.1})`;
    ctx.shadowColor = '#ff9d3d';
    ctx.shadowBlur = 14;
    ctx.fillRect(gate.x + 3, gate.y + 8, gate.w - 6, gate.h - 14);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,230,180,0.8)';
    for (let y = gate.y + ((time * 2) % 24); y < GROUND - 8; y += 24) ctx.fillRect(gate.x + 3, y, gate.w - 6, 2);
  }
  for (const puzzleCube of cubes) drawCube(ctx, puzzleCube, color, time);
}

export const HOLE_COLORS = ['#9b5de5', '#2ec4b6', '#f15bb5', '#fee440'];
export const holeColor = (i: number) => HOLE_COLORS[i % HOLE_COLORS.length];

export function drawHoles(ctx: CanvasRenderingContext2D, holes: Hole[], time: number) {
  const mouth = (x: number, y: number, rim: string) => {
    const centerX = x + HOLE_W / 2;
    ctx.fillStyle = '#07051a';
    ctx.beginPath();
    ctx.ellipse(centerX, y + 1, HOLE_W / 2, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2;
    ctx.shadowColor = rim;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.ellipse(centerX, y + 1, HOLE_W / 2, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 2; i++) {
      const angle = time / 12 + i * Math.PI;
      ctx.beginPath();
      ctx.ellipse(centerX, y + 1, HOLE_W / 3, 4, 0, angle, angle + 2);
      ctx.stroke();
    }
  };
  holes.forEach((hole, i) => {
    mouth(hole.from.x, hole.from.y, holeColor(i));
    mouth(hole.to.x, hole.to.y, holeColor(i));
  });
}

export function drawKeyGem(ctx: CanvasRenderingContext2D, key: Coin, time: number) {
  if (key.got) return;
  const size = 12 + Math.sin(time / 8) * 1;
  drawCutGem(ctx, key.x + 10, key.y + 10 + Math.sin(time / 15) * 3, size, Math.cos(time / 24), GOLD);
}

export function drawPortal(
  ctx: CanvasRenderingContext2D,
  time: number,
  open: boolean,
  portalX: number,
  floor: number,
  enter = 0
) {
  const portalCenterX = portalX + 30;
  const centerY = floor - 40;
  if (enter > 0.4) {
    const progress = (enter - 0.4) / 0.6;
    ctx.strokeStyle = '#7de2d1';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const ring = (progress * 1.6 - i * 0.3) % 1;
      if (ring <= 0 || progress * 1.6 < i * 0.3) continue;
      ctx.globalAlpha = (1 - ring) * 0.8;
      ctx.beginPath();
      ctx.ellipse(portalCenterX, centerY, 22 + ring * 26, 40 + ring * 34, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  const color = open ? '#7de2d1' : '#e0566b';
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.fillStyle = open ? `rgba(125,226,209,${0.25 + Math.sin(time / 15) * 0.1})` : 'rgba(224,86,107,0.18)';
  ctx.beginPath();
  ctx.ellipse(portalCenterX, centerY, 22, 40, 0, 0, Math.PI * 2);
  ctx.shadowColor = color;
  ctx.shadowBlur = open ? 20 : 8;
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  if (open) {
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(portalCenterX, centerY, 12, 26, 0, time / 20, time / 20 + Math.PI * 1.4);
    ctx.stroke();
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.ellipse(portalCenterX, centerY, 17, 34, 0, -time / 14, -time / 14 + Math.PI);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#d8fff8';
    for (let i = 0; i < 6; i++) {
      const lifeLeft = 1 - ((time / 60 + i / 6) % 1);
      const angle = i * 2.4 + time / 50;
      ctx.globalAlpha = 1 - lifeLeft;
      ctx.fillRect(
        portalCenterX + Math.cos(angle) * 30 * lifeLeft - 1,
        centerY + Math.sin(angle) * 50 * lifeLeft - 1,
        2,
        2
      );
    }
    ctx.globalAlpha = 1;
    return;
  }
  ctx.fillStyle = color;
  ctx.fillRect(portalCenterX - 8, centerY - 2, 16, 12);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(portalCenterX, centerY - 2, 5, Math.PI, 0);
  ctx.stroke();
}

function poly(ctx: CanvasRenderingContext2D, pts: number[][]) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

function drawHand(ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, hand: HandPose) {
  const { open, turn = 0, flat = 0, fist = 0 } = hand;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lerp(-dir, -Math.PI / 2, flat) + turn);
  ctx.fillStyle = '#c9cdbd';
  poly(ctx, [
    [-1.6, -0.5],
    [1.6, -0.5],
    [1.3, 2.2],
    [-1.3, 2.2],
  ]);
  ctx.fill();
  ctx.strokeStyle = '#c9cdbd';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const lengths = [3.2, 4, 3.8, 3];
  lengths.forEach((len, i) => {
    const base = ((i - 1.5) / 1.5) * (0.12 + open * 0.4);
    const curl = 0.55 * (1 - open) + 0.15 + 2.3 * fist;
    const stripeX = (i - 1.5) * 0.85;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(stripeX, 2);
    const knuckle = len * (0.6 - 0.25 * fist);
    const midX = stripeX + Math.sin(base) * knuckle;
    const midY = 2 + Math.cos(base) * knuckle;
    ctx.lineTo(midX, midY);
    ctx.lineTo(midX + Math.sin(base + curl) * len * 0.5, midY + Math.cos(base + curl) * len * 0.5);
    ctx.stroke();
  });
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(1.4, 0.3);
  const thumb = 0.9 + open * 0.5 - 1.3 * fist;
  ctx.lineTo(1.4 + Math.sin(thumb) * 2.4, 0.3 + Math.cos(thumb) * 2.4);
  ctx.stroke();
  ctx.restore();
}

const REST_HAND: HandPose = { open: REST_OPEN };

function drawArm(
  ctx: CanvasRenderingContext2D,
  shoulderX: number,
  shoulderY: number,
  upper: number,
  lower: number,
  color: string,
  hand: HandPose = REST_HAND
) {
  const eyeX = shoulderX + Math.sin(upper) * BODY.upperArm;
  const elbowY = shoulderY + Math.cos(upper) * BODY.upperArm;
  const handX = eyeX + Math.sin(lower) * BODY.foreArm;
  const handY = elbowY + Math.cos(lower) * BODY.foreArm;
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(shoulderX, shoulderY, 2.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 4.8;
  ctx.beginPath();
  ctx.moveTo(shoulderX, shoulderY);
  ctx.lineTo(eyeX, elbowY);
  ctx.stroke();
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(shoulderX + (eyeX - shoulderX) * 0.3, shoulderY + (elbowY - shoulderY) * 0.3);
  ctx.lineTo(shoulderX + (eyeX - shoulderX) * 0.65, shoulderY + (elbowY - shoulderY) * 0.65);
  ctx.stroke();
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(eyeX, elbowY);
  ctx.lineTo(handX, handY);
  ctx.stroke();
  ctx.strokeStyle = '#5a6068';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(handX - Math.sin(lower) * 1.6, handY - Math.cos(lower) * 1.6);
  ctx.lineTo(handX - Math.sin(lower) * 0.4, handY - Math.cos(lower) * 0.4);
  ctx.stroke();
  drawHand(ctx, handX, handY, lower, hand);
  ctx.lineCap = 'butt';
  return { hx: handX, hy: handY, ex: eyeX, ey: elbowY };
}

const SCALE = 0.92;

const gaitBlend = (run: number) => {
  const amount = Math.min(1, Math.max(0, (run - 0.35) / 0.4));
  return amount * amount * (3 - 2 * amount);
};

const cycles = new WeakMap<object, { x: number; cycle: number }>();
function cycleOf(player: Player) {
  const tracked = cycles.get(player) ?? { x: player.x, cycle: 0 };
  if (player.ground) tracked.cycle += Math.abs(player.x - tracked.x) / strideLength(SCALE, gaitBlend(player.run));
  tracked.x = player.x;
  cycles.set(player, tracked);
  return tracked.cycle;
}

const HIP_STAND = BODY.standHip;
const HEM_LAG = 7;

const impacts = new WeakMap<object, { vy: number; air: boolean; k: number }>();
function impactOf(player: Player) {
  const impact = impacts.get(player) ?? { vy: 0, air: false, k: 0 };
  impact.k *= 0.75;
  if (player.ground && impact.air && impact.vy > 3) impact.k = Math.min(1, impact.vy / 11);
  impact.air = !player.ground;
  impact.vy = player.vy;
  impacts.set(player, impact);
  return impact.k;
}

function drawSlash(ctx: CanvasRenderingContext2D, cooldown: number) {
  const SLASH_AGES = 16;
  const poses = Array.from({ length: SLASH_AGES + 1 }, (_, i) => swordPose(cooldown + i * 0.5));
  const past = poses.filter(pose => pose.cutting);
  if (past.length <= 2) return;
  const fade = 1 - poses.findIndex(pose => pose.cutting) / SLASH_AGES;
  const bladePoint = (pose: typeof past[number], length: number) => [
    pose.hand.x + Math.cos(pose.theta) * length,
    pose.hand.y + bladeY(pose.theta, length),
  ];
  const count = past.length;
  const ageAt = (i: number) => 1 - i / (count - 1);
  const outer = past.map(pose => bladePoint(pose, BLADE + 8));
  const inner = past.map((pose, i) =>
    bladePoint(pose, BLADE + 8 - 30 * ageAt(i) ** 0.6 * Math.min(1, 4 * ageAt(i) + 0.3))
  );
  const mid = past.map((pose, i) => bladePoint(pose, BLADE + 8 - 12 * ageAt(i) ** 0.6));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = fade * fade;
  ctx.fillStyle = 'rgba(60,170,200,0.35)';
  poly(ctx, [...outer, ...[...inner].reverse()]);
  ctx.fill();
  ctx.fillStyle = 'rgba(160,240,230,0.5)';
  poly(ctx, [...outer, ...[...mid].reverse()]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  outer.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.restore();
}

function groundLeg(dist: number, side: -1 | 1, run: number, walk: number, hipShift: number | null) {
  const stride = gait(dist, side, SCALE, run);
  const shift = hipShift ?? 0;
  const step = shift * (side === 1 ? 0.8 : 0.35);
  const lift = hipShift !== null && side === 1 ? Math.sin((Math.PI * shift) / 10) * 4 : 0;
  const footX = lerp(side * 3, stride.x, walk) - shift + step;
  const footY = lerp(HIP_STAND, stride.y, walk) - lift;
  return { ...solveLeg(footX, footY), side, roll: stride.roll * walk };
}

const climbOf = (player: Player) => (player.climb ? player.climb.t / CLIMB_FRAMES : undefined);

function gripOf(player: Player) {
  if (!player.climb) return undefined;
  const rise = (player.climb.y0 - player.y) / SCALE;
  const forward = ((player.x - player.climb.x0) * player.facing) / SCALE;
  return { x: 9.4 - forward, y: -16.5 + rise };
}

function airLeg(vy: number, side: -1 | 1, hang = false, climb?: number) {
  if (climb !== undefined) {
    const progress = Math.min(1, climb / 0.6);
    const front = side === 1;
    return {
      ...solveLeg(lerp(2, front ? 13 : -3, progress), lerp(29, front ? 15 : 24, progress)),
      side,
      roll: front ? -0.4 * progress : 0.2,
    };
  }
  if (hang) vy = 0.5;
  const rising = vy < 0;
  const swingAngle = rising ? 0.9 : 0.25;
  const footX = Math.sin(swingAngle * side * 0.7 + 0.15) * 15;
  const footY = Math.cos(swingAngle * side * 0.7 + 0.15) * (rising ? 18 : 29);
  return { ...solveLeg(footX, footY), side, roll: rising ? -0.4 : 0.3 };
}

const AIR_ARMS = {
  hang: { front: { upper: 2.62, lower: 2.62 }, back: { upper: 2.55, lower: 2.55 } },
  rise: { front: { upper: 2.4, lower: 2.9 }, back: { upper: 1.7, lower: 2.2 } },
  fall: { front: { upper: 0.9, lower: 1.3 }, back: { upper: -0.6, lower: -0.9 } },
};

function gripArm(side: -1 | 1, grip: { x: number; y: number }) {
  const shoulderX = side === 1 ? SHOULDER.x : -3;
  const gripX = shoulderX + grip.x - (side === 1 ? 0 : 3);
  return solveArm(shoulderX, SHOULDER.y, gripX, SHOULDER.y + grip.y, BODY.upperArm, BODY.foreArm);
}

function airArm(vy: number, side: -1 | 1, hang = false, grip?: { x: number; y: number }) {
  if (grip) return gripArm(side, grip);
  let pose = AIR_ARMS.fall;
  if (hang) pose = AIR_ARMS.hang;
  else if (vy < 0) pose = AIR_ARMS.rise;
  return side === 1 ? pose.front : pose.back;
}

function baseHunch(air: boolean, vy: number, breathe: number, run: number, walk: number) {
  if (air) return vy < 0 ? -0.04 : 0.14;
  return lerp(0.05 + breathe * 0.015, 0.38 * run, walk);
}

function drawLeg(ctx: CanvasRenderingContext2D, { knee, foot, side, roll }: ReturnType<typeof airLeg>) {
  ctx.strokeStyle = side === -1 ? '#16181c' : '#2b2e33';
  ctx.lineCap = 'round';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(knee.x, knee.y);
  ctx.stroke();
  ctx.lineWidth = 5.6;
  ctx.beginPath();
  ctx.moveTo(knee.x, knee.y);
  ctx.lineTo(knee.x + (foot.x - knee.x) * 0.45, knee.y + (foot.y - knee.y) * 0.45);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(knee.x + (foot.x - knee.x) * 0.4, knee.y + (foot.y - knee.y) * 0.4);
  ctx.lineTo(foot.x, foot.y);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.save();
  ctx.translate(foot.x, foot.y);
  ctx.rotate(-roll);
  ctx.fillStyle = '#0b0c0e';
  poly(ctx, [
    [-2.6, -4.5],
    [2.4, -4.5],
    [3, -2.5],
    [8.5, -0.8],
    [8.5, 1.2],
    [-3, 1.2],
  ]);
  ctx.fill();
  ctx.fillStyle = '#5a6068';
  ctx.fillRect(-3, 0.2, 11.5, 1);
  ctx.restore();
}

function hemMotion(vy: number, time: number, dist: number, speed: number, run: number, walk: number, air: boolean) {
  const legL = gait(dist - HEM_LAG, -1, SCALE, run).x * walk;
  const legR = gait(dist - HEM_LAG, 1, SCALE, run).x * walk;
  const trail = speed * run * 2.5 + (air ? 1 : 0);
  const idleSway = air ? 0 : Math.sin(time / 25) * 0.5 * (1 - walk);
  return {
    hemBack: -trail + legL * 0.45 + idleSway,
    hemFront: -trail + legR * 0.45 - idleSway,
    hemLift: air ? Math.max(-3, Math.min(4, vy * 0.6)) : 0,
  };
}

function walkArm(time: number, dist: number, side: -1 | 1, run: number, walk: number) {
  const sway = Math.sin(time / 25) * 0.05;
  const idle = { upper: side * 0.06 + sway, lower: 0.25 + side * 0.04 + sway };
  const swung = armPose(dist, side === 1 ? -1 : 1, SCALE, run);
  return { upper: lerp(idle.upper, swung.upper, walk), lower: lerp(idle.lower, swung.lower, walk) };
}

type SwordPose = NonNullable<ReturnType<typeof swordPose>> | null;

function drawScabbard(ctx: CanvasRenderingContext2D, swing: SwordPose) {
  ctx.save();
  ctx.translate(swing?.saya ?? KOIGUCHI.x, KOIGUCHI.y);
  ctx.rotate(0.12);
  ctx.fillStyle = '#111316';
  poly(ctx, [
    [1.5, -2],
    [-BLADE - 1, -1.2],
    [-BLADE - 1, 1.2],
    [1.5, 2],
  ]);
  ctx.fill();
  ctx.fillStyle = '#c9a24a';
  ctx.fillRect(-0.5, -2.4, 2.4, 4.8);
  ctx.restore();
}

function drawDrawnBlade(ctx: CanvasRenderingContext2D, swing: NonNullable<SwordPose>, cooldown: number, hunch: number) {
  const hand = swing.hand;
  ctx.save();
  ctx.translate(hand.x, hand.y);
  ctx.rotate(-hunch);
  ctx.translate(-hand.x, -hand.y);
  drawSlash(ctx, cooldown);
  const length = BLADE * swing.d;
  const tip = [hand.x + Math.cos(swing.theta) * length, hand.y + bladeY(swing.theta, length)];
  const dx = tip[0] - hand.x;
  const dy = tip[1] - hand.y;
  const norm = Math.hypot(dx, dy) || 1;
  const half = 0.6 + Math.abs(Math.sin(swing.theta)) * 1.2;
  const normalX = (-dy / norm) * half;
  const normalY = (dx / norm) * half;
  ctx.fillStyle = '#f2fbff';
  ctx.shadowColor = '#7de2d1';
  ctx.shadowBlur = 8 + (swing.cutting ? Math.sin(swing.theta) * 10 : 0);
  poly(ctx, [
    [hand.x + normalX, hand.y + normalY],
    [tip[0] + normalX * 0.3, tip[1] + normalY * 0.3],
    [tip[0] - normalX * 0.3, tip[1] - normalY * 0.3],
    [hand.x - normalX, hand.y - normalY],
  ]);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.save();
  ctx.translate(hand.x, hand.y);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.fillStyle = '#23262b';
  ctx.fillRect(-6, -1.2, 6, 2.4);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-0.4, -3, 1.8, 6);
  ctx.restore();
  ctx.restore();
}

function drawSword(
  ctx: CanvasRenderingContext2D,
  swing: SwordPose,
  cooldown: number,
  hunch: number,
  shoulder: { x: number; y: number },
  rest: { upper: number; lower: number },
  hand: HandPose
) {
  drawScabbard(ctx, swing);
  if (!swing) {
    ctx.fillStyle = '#23262b';
    ctx.fillRect(KOIGUCHI.x, KOIGUCHI.y - 1.3, 6, 2.6);
    drawArm(ctx, shoulder.x, shoulder.y, rest.upper, rest.lower, '#33383e', hand);
    return;
  }
  const arm = solveArm(shoulder.x, shoulder.y, swing.hand.x, swing.hand.y, BODY.upperArm, BODY.foreArm);
  drawDrawnBlade(ctx, swing, cooldown, hunch);
  drawArm(ctx, shoulder.x, shoulder.y, arm.upper, arm.lower, '#33383e', swordHands(cooldown).front);
}

function drawBackArm(
  ctx: CanvasRenderingContext2D,
  swing: SwordPose,
  shoulderX: number,
  walking: { upper: number; lower: number },
  hand: HandPose,
  cooldown: number
) {
  const arm = swing ? solveArm(shoulderX, SHOULDER.y, swing.saya, KOIGUCHI.y, BODY.upperArm, BODY.foreArm) : walking;
  drawArm(ctx, shoulderX, SHOULDER.y, arm.upper, arm.lower, '#16181c', swing ? swordHands(cooldown).back : hand);
}

function hunchOf(player: Player, air: boolean, breathe: number, run: number, walk: number) {
  return player.hang ? (climbOf(player) ?? 0) * 0.5 : baseHunch(air, player.vy, breathe, run, walk);
}

function limbsOf(player: Player, time: number, dist: number, run: number, walk: number, slashShift: number | null) {
  const sides = [-1, 1] as const;
  if (!player.ground)
    return {
      legs: sides.map(side => airLeg(player.vy, side, !!player.hang, climbOf(player))),
      armAngles: (side: -1 | 1) => airArm(player.vy, side, !!player.hang, gripOf(player)),
      hipY: -27,
    };
  return {
    legs: sides.map(side => groundLeg(dist, side, run, walk, slashShift)),
    armAngles: (side: -1 | 1) => walkArm(time, dist, side, run, walk),
    hipY: -lerp(HIP_STAND, gait(dist, -1, SCALE, run).hip, walk),
  };
}

function drawShadow(ctx: CanvasRenderingContext2D, x: number, y: number, air: boolean) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x, y, air ? 6 : 9, air ? 1.5 : 2, 0, 0, Math.PI * 2);
  ctx.fill();
}

const handOf = (player: Player, air: boolean): HandPose => {
  if (player.hang) return climbHands(climbOf(player));
  return air ? { open: 1 } : REST_HAND;
};

export function drawPlayer(ctx: CanvasRenderingContext2D, player: Player, time: number, cooldown: number) {
  const swing = cooldown > 0 ? swordPose(cooldown) : null;
  const air = !player.ground;
  const hipShift = air ? 0 : swing?.hip ?? 0;
  const walk = player.ground ? player.walk : 0;
  const speed = air ? Math.min(1, Math.abs(player.vx) / 3.5) : walk;
  const breathe = Math.sin(time / 25);
  const run = gaitBlend(player.run);
  const cycle = cycleOf(player);
  const dist = cycle * strideLength(SCALE, run);
  const phase = 2 * Math.PI * cycle;
  const torsoDip = lerp(breathe * 0.35, Math.cos(2 * phase - 0.9) * lerp(-0.7, 1.3, run), walk);
  const shoulderShift = lerp(Math.sin(time / 60) * 0.3, Math.cos(phase) * lerp(0.6, 1.3, run), walk);
  const hunchWave = lerp(Math.sin(time / 70) * 0.015, Math.sin(2 * phase - 0.6) * 0.06, walk);
  const headWave = lerp(Math.sin(time / 37) * 0.03, Math.sin(2 * phase - 1.5) * 0.1, walk);
  const headDip = lerp(breathe * 0.2, Math.cos(2 * phase - 1.8) * 0.9, walk);
  const hunch = hunchOf(player, air, breathe, run, walk) + hunchWave + (swing?.lean ?? 0);
  const headTilt = 0.05 + speed * 0.1 + (air && player.vy > 0 ? 0.05 : 0) + headWave;
  const { hemBack, hemFront, hemLift } = hemMotion(player.vy, time, dist, speed, run, walk, air);
  const base = player.y + player.h;

  const { legs, armAngles, hipY } = limbsOf(player, time, dist, run, walk, swing ? hipShift : null);

  drawShadow(ctx, player.x + player.w / 2, base, air);

  const impact = impactOf(player);
  const stretch = air ? Math.min(0.08, Math.max(0, -player.vy) * 0.008) : 0;
  const shoulderY = 1 - impact * 0.14 + stretch;
  const scaleX = 1 + impact * 0.1 - stretch * 0.6;

  ctx.save();
  ctx.translate(player.x + player.w / 2, base);
  ctx.scale(player.facing * SCALE * scaleX, SCALE * shoulderY);
  ctx.translate(hipShift, hipY);

  ctx.lineJoin = 'miter';
  for (const leg of legs) drawLeg(ctx, leg);

  ctx.translate(0, torsoDip);
  ctx.rotate(hunch);

  const hand = handOf(player, air);
  drawBackArm(ctx, swing, -3 - shoulderShift, armAngles(-1), hand, cooldown);

  const hem = 23 - hemLift;
  const waistY = -9;
  const skirtFront = (depth: number) => 4 + hemFront * depth;
  const rag = Array.from({ length: 13 }, (_, i) => {
    const depth = (i + 1) / 14;
    const down = (i % 2 ? -5 : 7) + ((i * 7) % 5) - 2 + Math.sin(time / 90 + i * 2) * 0.9;
    return [(-7.5 + hemBack) * (1 - depth) + (skirtFront(1) + 4) * depth, hem - 1.5 + down] as number[];
  });
  const tattered = [[-7.5 + hemBack, hem + 1], ...rag, [skirtFront(1) + 4, hem]];
  ctx.fillStyle = '#08090b';
  poly(ctx, [
    [2, waistY],
    [skirtFront(0.3), 0],
    [skirtFront(0.8) + 1, hem - 1],
    [skirtFront(1) - 3, hem - 1],
  ]);
  ctx.fill();

  ctx.fillStyle = '#16181c';
  poly(ctx, [
    [-6, waistY],
    [5, waistY],
    [skirtFront(0.3), 0],
    ...[...tattered].reverse(),
    [-5.5 + hemBack * 0.4, 1],
    [-6, waistY],
  ]);
  ctx.fill();
  ctx.fillStyle = '#2b2e33';
  poly(ctx, [
    [-3, waistY],
    [5, waistY],
    [skirtFront(0.3) - 1, 0],
    [skirtFront(1) + 4, hem],
    [skirtFront(1) - 3, hem - 0.5],
    [skirtFront(0.5) - 3, 2],
    [-1, waistY + 2],
  ]);
  ctx.fill();

  ctx.fillStyle = '#2b2e33';
  poly(ctx, [
    [-5.5, -19],
    [5.5, -19],
    [6.5, -16],
    [5.5, -12],
    [4.5, waistY],
    [-4.5, waistY],
    [-5.5, -12],
    [-6.5, -16],
  ]);
  ctx.fill();
  ctx.fillStyle = '#16181c';
  poly(ctx, [
    [-5.5, -19],
    [-1, -19],
    [-1, waistY],
    [-4.5, waistY],
    [-5.5, -12],
    [-6.5, -16],
  ]);
  ctx.fill();

  ctx.fillStyle = '#5a6068';
  poly(ctx, [
    [2.2, -21.5],
    [5.8, -19],
    [4, -13.5],
    [1.4, -16],
  ]);
  ctx.fill();
  ctx.strokeStyle = '#5a6068';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(4, -13.5);
  ctx.lineTo(4.5, waistY);
  ctx.lineTo(skirtFront(0.3) - 1, 0);
  for (const [x, y] of [...tattered].reverse()) ctx.lineTo(x, y);
  ctx.stroke();
  ctx.fillStyle = '#c9a24a';
  for (const stripeY of [-12.5, -10.5]) ctx.fillRect(3.4, stripeY, 1, 1);

  ctx.fillStyle = '#08090b';
  for (const [radiusX, len] of [
    [-4, 9],
    [-0.5, 12],
    [3, 7],
  ]) {
    const sway = hemBack * 0.3 + Math.sin(time / 110 + radiusX) * 0.5;
    poly(ctx, [
      [radiusX - 0.8, hem - len],
      [radiusX + 0.8 + sway, hem + 1],
      [radiusX - 1.4 + sway, hem + 1],
    ]);
    ctx.fill();
  }

  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 0.7;
  for (const [footX, fl] of [
    [-5, 12],
    [-2.5, 15],
    [0.5, 13],
    [2.5, 10],
  ]) {
    ctx.beginPath();
    ctx.moveTo(footX, waistY + 3);
    ctx.quadraticCurveTo(footX + hemBack * 0.15 - 0.8, (waistY + hem) / 2, footX + hemBack * 0.3 - 1, waistY + fl + 4);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath();
  ctx.moveTo(-4, -17);
  ctx.lineTo(-3.5, waistY);
  ctx.moveTo(1, waistY + 4);
  ctx.lineTo(0.5 + hemBack * 0.2, hem - 4);
  ctx.stroke();
  ctx.setLineDash([1, 1.2]);
  ctx.strokeStyle = 'rgba(200,200,190,0.35)';
  ctx.beginPath();
  ctx.moveTo(-1.5, -18);
  ctx.lineTo(-1.5, waistY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#3a3d34';
  ctx.fillRect(-4.5, 2, 3.5, 3.5);
  ctx.strokeStyle = 'rgba(200,200,190,0.4)';
  ctx.lineWidth = 0.4;
  ctx.strokeRect(-4.5, 2, 3.5, 3.5);
  ctx.lineCap = 'butt';

  ctx.fillStyle = '#202328';
  poly(ctx, [
    [-5, -19],
    [-2.5, -21.5],
    [2.5, -21.5],
    [5, -19],
  ]);
  ctx.fill();

  const front = armAngles(1);
  drawSword(ctx, swing, cooldown, hunch, { x: SHOULDER.x + shoulderShift, y: SHOULDER.y }, front, hand);

  ctx.save();
  ctx.translate(1.5 + shoulderShift * 0.4, -20 + headDip);
  ctx.rotate(headTilt);
  ctx.fillStyle = '#08090b';
  ctx.fillRect(-2, -1, 4, 3);
  ctx.scale(0.65, 0.65);
  ctx.fillStyle = '#2b2e33';
  poly(ctx, [
    [-8, 0],
    [-6, -17],
    [0, -20],
    [6, -15],
    [7, -5],
    [5, 0],
  ]);
  ctx.fill();
  ctx.fillStyle = '#16181c';
  poly(ctx, [
    [-8, 0],
    [-6, -17],
    [0, -20],
    [-1, -4],
    [-3, 0],
  ]);
  ctx.fill();
  ctx.fillStyle = '#020208';
  poly(ctx, [
    [-1, -16],
    [5, -13],
    [6, -5],
    [3, -1],
    [-1, -4],
  ]);
  ctx.fill();
  ctx.fillStyle = `rgba(160,255,200,${0.5 + Math.sin(time / 14) * 0.2})`;
  ctx.shadowColor = '#9fffc8';
  ctx.shadowBlur = 6;
  poly(ctx, [
    [1, -10.5],
    [3.2, -10],
    [3.2, -9],
    [1, -9.5],
  ]);
  ctx.fill();
  poly(ctx, [
    [4, -10],
    [5.6, -11],
    [5.6, -10],
    [4, -9],
  ]);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.restore();

  ctx.restore();
}
