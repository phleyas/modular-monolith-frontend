import { SHOULDER, swordPose } from '../data/sword';
import { strideLength } from '../data/gait';
import { fallPose } from '../data/fall';
import { cycleOf, gaitBlend, handOf, hemMotion, hunchOf, impactOf, limbsOf, SCALE } from '../data/pose';
import type { Player } from '../../../../../../../shared/data/types';
import { lerp } from '../../../../../../../shared/data/rules';
import { poly } from '../../../../../../../shared/ui/canvas';
import { drawLeg, drawShadow } from './limbs';
import { drawBackArm, drawScabbard, drawSword } from './sword';

const leanOf = (hunch: number, dying?: ReturnType<typeof fallPose>) =>
  dying ? lerp(hunch, dying.hunch, dying.blend) : hunch;

// lying down, the coat folds against the floor instead of sweeping through it
const floorReach = (dying: ReturnType<typeof fallPose> | undefined, hipY: number, torsoDip: number, lean: number) =>
  dying ? (-hipY - torsoDip) / Math.max(0.05, Math.cos(lean)) - 7 : Infinity;

export function drawPlayer(ctx: CanvasRenderingContext2D, player: Player, time: number, cooldown: number, fall = -1) {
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

  const standing = limbsOf(player, time, dist, run, walk, swing ? hipShift : null);
  const dying = fall >= 0 ? fallPose(standing, fall) : undefined;
  const { legs, armAngles, hipY } = dying ?? standing;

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
  const lean = leanOf(hunch, dying);
  ctx.rotate(lean);

  const hand = handOf(player, air);
  drawBackArm(ctx, swing, -3 - shoulderShift, armAngles(-1), hand, cooldown);

  const hem = Math.min(23 - hemLift, floorReach(dying, hipY, torsoDip, lean));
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
  drawScabbard(ctx, swing, dying ? hunch - lean : 0);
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
