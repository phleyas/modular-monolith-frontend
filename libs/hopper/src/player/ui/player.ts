import { BODY } from '../data/body';
import { BLADE, bladeY, KOIGUCHI, SHOULDER, solveArm, swordPose } from '../data/sword';
import { armPose, gait, solveLeg, strideLength } from '../data/gait';
import { climbHands, REST_OPEN, swordHands, type HandPose } from '../data/hands';
import { CLIMB_FRAMES } from '../../shared/data/rules';
import type { Player } from '../../shared/data/types';
import { lerp, poly } from '../../shared/ui/canvas';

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
