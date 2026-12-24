import { SHOULDER, SLASH_LEAN, swordPose } from '../data/sword';
import { kickPose } from '../data/kick';
import { strideLength } from '../data/gait';
import { fallPose } from '../data/fall';
import { cycleOf, gaitBlend, handOf, hunchOf, impactOf, limbsOf, SCALE } from '../data/pose';
import { CLOAK, ROBE, stepCloth, type Shape, type Vec } from '../data/cloth';
import type { Player } from '../../../../../../../shared/data/types';
import { isKicking, lerp, waveOf } from '../../../../../../../shared/data/rules';
import { poly, smoothPoly } from '../../../../../../../shared/ui/canvas';
import { drawLeg, drawShadow } from './limbs';
import { drawBackArm, drawScabbard, drawSword } from './sword';
import { drawFront } from './front';
import { frontShare, sideWidth, wavePose } from '../data/wave';

const leanOf = (hunch: number, dying?: ReturnType<typeof fallPose>) =>
  dying ? lerp(hunch, dying.hunch, dying.blend) : hunch;

// torn strips hanging below each hem point, and how far each notch between them is ripped up
const RAGS = { strips: [1.6, 2.8, 1, 2.2, 1.4, 0.6], notches: [0.7, 0.3, 1.1, 0.5, 0.8] };

// simulated panel with a torn hem; returns its columns so the caller can add folds and trims
function drawPanel(ctx: CanvasRenderingContext2D, shape: Shape, grid: Vec[], fill: string) {
  const { cols, rows } = shape;
  const at = (c: number, r: number) => grid[r * cols + c];
  const column = (c: number) => Array.from({ length: rows }, (_, r) => at(c, r));
  const hem = Array.from({ length: cols }, (_, c) => at(c, rows - 1));
  const ragged = hem.flatMap((point, c) => {
    const above = at(c, rows - 2);
    const len = Math.hypot(point.x - above.x, point.y - above.y) || 1;
    const strip = RAGS.strips[c % RAGS.strips.length];
    const tip = [point.x + ((point.x - above.x) / len) * strip, point.y + ((point.y - above.y) / len) * strip];
    if (c === cols - 1) return [tip];
    const next = hem[c + 1];
    return [tip, [(point.x + next.x) / 2, (point.y + next.y) / 2 - RAGS.notches[c % RAGS.notches.length]]];
  });
  ctx.fillStyle = fill;
  smoothPoly(ctx, [
    ...column(0).map(({ x, y }) => [x, y]),
    ...ragged,
    ...column(cols - 1)
      .reverse()
      .map(({ x, y }) => [x, y]),
  ]);
  ctx.fill();
  return column;
}

const strokePath = (ctx: CanvasRenderingContext2D, points: Vec[]) => {
  ctx.beginPath();
  points.forEach(({ x, y }, i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
};

// standing kicks and running slashes share the cooldown; a kick that leaves the ground just stops, never turns into a slash
function attackOf(player: Player, cooldown: number) {
  if (cooldown <= 0) return { kick: undefined, swing: null };
  if (!isKicking(player)) return { kick: undefined, swing: swordPose(cooldown) };
  return { kick: player.ground ? kickPose(cooldown) : undefined, swing: null };
}

// the front view's sleeves are their own cloth, so they don't drag the side view's sleeves across the turn
const frontCloth = new WeakMap<object, object>();

// off-screen layers for the crossfade: each view is drawn whole, then blended, so neither shows its own hidden parts
const layers: HTMLCanvasElement[] = [];
function onLayer(
  ctx: CanvasRenderingContext2D,
  index: number,
  alpha: number,
  draw: (layer: CanvasRenderingContext2D) => void
) {
  const { width, height } = ctx.canvas;
  layers[index] ??= document.createElement('canvas');
  const canvas = layers[index];
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  const layer = canvas.getContext('2d');
  if (!layer) return draw(ctx);
  layer.setTransform(1, 0, 0, 1, 0, 0);
  layer.clearRect(0, 0, width, height);
  layer.setTransform(ctx.getTransform());
  draw(layer);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha *= alpha;
  ctx.drawImage(canvas, 0, 0);
  ctx.restore();
}

export function drawPlayer(ctx: CanvasRenderingContext2D, player: Player, time: number, cooldown: number, fall = -1) {
  const frames = fall < 0 ? waveOf(player) : undefined;
  const wave = frames === undefined ? undefined : wavePose(frames);
  const width = wave ? sideWidth(wave.yaw) : 1;
  const front = wave ? frontShare(wave.turn) : 0;
  const side = (target: CanvasRenderingContext2D) => drawSide(target, player, time, cooldown, fall, width);
  if (!wave || front <= 0) return side(ctx);
  const drawTurned = (target: CanvasRenderingContext2D) => {
    target.save();
    drawShadow(target, player.x + player.w / 2, player.y + player.h, false);
    target.translate(player.x + player.w / 2, player.y + player.h);
    target.scale(SCALE, SCALE);
    const owner = frontCloth.get(player) ?? {};
    frontCloth.set(player, owner);
    const world = target.getTransform().inverse();
    drawFront(target, time, wave, player.facing, { owner, time, facing: player.facing, world });
    target.restore();
  };
  if (front >= 1) return drawTurned(ctx);
  // the side view keeps running under the turn so its cloth stays live
  onLayer(ctx, 0, 1 - front, side);
  onLayer(ctx, 1, front, drawTurned);
}

// width < 1 narrows the side view while the player turns toward the camera
function drawSide(
  ctx: CanvasRenderingContext2D,
  player: Player,
  time: number,
  cooldown: number,
  fall: number,
  width: number
) {
  const air = !player.ground;
  const { kick, swing } = attackOf(player, cooldown);
  // the stride already carries a running body forward; only a standing slash lunges the hips
  const hipShift = air ? 0 : (swing?.hip ?? 0) * (1 - player.walk);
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
  const hunch =
    lerp(hunchOf(player, air, breathe, run, walk) + hunchWave, SLASH_LEAN, swing?.lean ?? 0) + (kick?.lean ?? 0);
  const headTilt = 0.05 + speed * 0.1 + (air && player.vy > 0 ? 0.05 : 0) + headWave;
  const base = player.y + player.h;

  const impact = impactOf(player);
  const standing = limbsOf(player, time, dist, run, walk, swing ? hipShift : null, { squash: impact, kick });
  const dying = fall >= 0 ? fallPose(standing, fall) : undefined;
  const { legs, armAngles, hipY } = dying ?? standing;

  drawShadow(ctx, player.x + player.w / 2, base, air);

  const stretch = air ? Math.min(0.08, Math.max(0, -player.vy) * 0.008) : 0;
  const shoulderY = 1 - impact * 0.06 + stretch;
  const scaleX = (1 + impact * 0.04 - stretch * 0.6) * width;

  const sleeve = { owner: player, time, facing: player.facing, world: ctx.getTransform().inverse() };
  ctx.save();
  ctx.translate(player.x + player.w / 2, base);
  ctx.scale(player.facing * SCALE * scaleX, SCALE * shoulderY);
  ctx.translate(hipShift, hipY);

  ctx.lineJoin = 'miter';
  for (const leg of legs) drawLeg(ctx, leg);

  ctx.translate(0, torsoDip);
  const lean = leanOf(hunch, dying);
  ctx.rotate(lean);

  const hand = handOf(player, air);
  drawBackArm(ctx, swing, -3 - shoulderShift, armAngles(-1), hand, cooldown, sleeve);

  // the cloak lives in world space; pinned points follow the body, the rest is simulated
  const sx = player.facing * SCALE * scaleX;
  const sy = SCALE * shoulderY;
  const [cos, sin] = [Math.cos(lean), Math.sin(lean)];
  const originX = player.x + player.w / 2;
  const toWorld = ({ x, y }: Vec): Vec => ({
    x: originX + sx * (hipShift + x * cos - y * sin),
    y: base + sy * (hipY + torsoDip + x * sin + y * cos),
  });
  const toLocal = ({ x, y }: Vec): Vec => {
    const [lx, ly] = [(x - originX) / sx - hipShift, (y - base) / sy - hipY - torsoDip];
    return { x: lx * cos + ly * sin, y: -lx * sin + ly * cos };
  };
  const floor = player.ground || dying ? base : undefined;
  const simulate = (shape: Shape) => stepCloth(player, shape, toWorld, time, player.facing, floor).map(toLocal);

  ctx.lineCap = 'round';
  const robe = drawPanel(ctx, ROBE, simulate(ROBE), '#253b33');
  ctx.strokeStyle = '#9bb59c';
  ctx.lineWidth = 0.6;
  strokePath(
    ctx,
    robe(ROBE.cols - 1).filter(({ y }) => y > -2)
  );

  // green sash at the hips, its knotted tails hanging from the front and swinging with the robe
  // a fast fall can drag the whole robe above the hips; the sash then sits on the top row
  const sashRow = Math.max(
    0,
    robe(0).findIndex(({ y }) => y > -1)
  );
  const sash = Array.from({ length: ROBE.cols }, (_, c) => robe(c)[sashRow]);
  ctx.strokeStyle = '#647f6c';
  ctx.lineWidth = 2;
  strokePath(ctx, sash);
  const knot = sash[ROBE.cols - 2];
  ctx.lineWidth = 0.9;
  for (const c of [ROBE.cols - 2, ROBE.cols - 3]) strokePath(ctx, [knot, ...robe(c).slice(sashRow + 1, sashRow + 3)]);
  ctx.fillStyle = '#9bb59c';
  ctx.beginPath();
  ctx.arc(knot.x, knot.y, 1, 0, Math.PI * 2);
  ctx.fill();

  const cloakPoints = simulate(CLOAK);
  const cloak = drawPanel(ctx, CLOAK, cloakPoints, '#141d30');
  // stitched patch over a tear, sewn onto the cloth so it moves with it
  const corner = (c: number, r: number) => cloakPoints[r * CLOAK.cols + c];
  const patch = [corner(1, 4), corner(2, 4), corner(2, 5), corner(1, 5)].map(({ x, y }, i, all) => {
    const mid = all.reduce((sum, point) => ({ x: sum.x + point.x / 4, y: sum.y + point.y / 4 }), { x: 0, y: 0 });
    return [lerp(mid.x, x, 0.55), lerp(mid.y, y, 0.55 + i * 0.05)];
  });
  ctx.fillStyle = '#243249';
  poly(ctx, patch);
  ctx.fill();
  ctx.strokeStyle = '#6f8aa0';
  ctx.lineWidth = 0.4;
  ctx.setLineDash([0.6, 0.6]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 0.8;
  for (const c of [1, 3]) strokePath(ctx, cloak(c).slice(1));
  ctx.strokeStyle = '#3a4d66';
  ctx.lineWidth = 0.5;
  strokePath(ctx, cloak(CLOAK.cols - 1));
  ctx.lineCap = 'butt';

  ctx.fillStyle = '#7d97a8';
  poly(ctx, [
    [2.2, -21.5],
    [5.8, -19],
    [4, -13.5],
    [1.4, -16],
  ]);
  ctx.fill();
  ctx.fillStyle = '#9bb59c';
  ctx.beginPath();
  ctx.arc(3.6, -17.5, 0.9, 0, Math.PI * 2);
  ctx.fill();

  // the robe's V collar, as the front view draws it: side-on its near half runs from the neck down the chest's front
  ctx.strokeStyle = '#6f8aa0';
  ctx.lineWidth = 0.6;
  strokePath(ctx, [
    { x: 4.6, y: -20.6 },
    { x: 6.3, y: -13 },
  ]);

  ctx.fillStyle = '#1d2a40';
  poly(ctx, [
    [-5, -19],
    [-2.5, -21.5],
    [2.5, -21.5],
    [5, -19],
  ]);
  ctx.fill();

  const front = armAngles(1);
  drawScabbard(ctx, swing, dying ? hunch - lean : 0);
  drawSword(ctx, swing, cooldown, hunch, { x: SHOULDER.x + shoulderShift, y: SHOULDER.y }, { ...front, hand }, sleeve);

  ctx.save();
  ctx.translate(1.5 + shoulderShift * 0.4, -20 + headDip);
  ctx.rotate(headTilt);
  ctx.fillStyle = '#061226';
  ctx.fillRect(-2, -1, 4, 3);
  ctx.scale(0.65, 0.65);
  ctx.fillStyle = '#253b33';
  poly(ctx, [
    [-8, 0],
    [-6, -17],
    [0, -20],
    [6, -15],
    [7, -5],
    [5, 0],
  ]);
  ctx.fill();
  ctx.fillStyle = '#141d30';
  poly(ctx, [
    [-8, 0],
    [-6, -17],
    [0, -20],
    [-1, -4],
    [-3, 0],
  ]);
  ctx.fill();
  ctx.fillStyle = '#030b1a';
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
