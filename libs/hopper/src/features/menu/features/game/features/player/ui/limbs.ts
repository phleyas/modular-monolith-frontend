import { BODY, SOLE } from '../data/body';
import type { HandPose } from '../data/hands';
import type { LegPose } from '../data/pose';
import { lerp } from '../../../../../../../shared/data/rules';
import { stepCloth, type Shape, type Vec } from '../data/cloth';
import { poly, smoothPoly } from '../../../../../../../shared/ui/canvas';

export function drawHand(ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, hand: HandPose) {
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

export function drawArm(
  ctx: CanvasRenderingContext2D,
  shoulderX: number,
  shoulderY: number,
  { upper, lower }: { upper: number; lower: number },
  color: string,
  hand: HandPose,
  sleeve: SleeveCloth & { side: keyof typeof SLEEVES }
) {
  const eyeX = shoulderX + Math.sin(upper) * BODY.upperArm;
  const elbowY = shoulderY + Math.cos(upper) * BODY.upperArm;
  const handX = eyeX + Math.sin(lower) * BODY.foreArm;
  const handY = elbowY + Math.cos(lower) * BODY.foreArm;
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(shoulderX, shoulderY, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 6;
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
  drawHand(ctx, handX, handY, lower, hand);
  drawSleeve(ctx, eyeX, elbowY, lower, color, sleeve);
  ctx.lineCap = 'butt';
  return { hx: handX, hy: handY, ex: eyeX, ey: elbowY };
}

export type SleeveCloth = { owner: object; time: number; facing: number; world: DOMMatrix };

const SLEEVE_REACH = BODY.foreArm + 2.5;
const sleeveShape = (key: string): Shape => ({
  key,
  cols: 4,
  rows: 3,
  rest: (c, r) => ({ x: (c / 3) * SLEEVE_REACH, y: (r - 1) * lerp(2.6, 5, c / 3) }),
  pinned: (c, r) => c === 0 || (r === 1 && c === 1),
  keep: { pull: 0.12, reach: 5 },
});
const SLEEVES = { front: sleeveShape('sleeve-front'), back: sleeveShape('sleeve-back') };
const SLEEVE_RAGS = [1.4, 1.8, 1.2];

export function drawSleeve(
  ctx: CanvasRenderingContext2D,
  elbowX: number,
  elbowY: number,
  lower: number,
  color: string,
  cloth: SleeveCloth & { side: keyof typeof SLEEVES }
) {
  const [dirX, dirY] = [Math.sin(lower), Math.cos(lower)];
  const toWorld = cloth.world.multiply(ctx.getTransform());
  const toLocal = toWorld.inverse();
  const pin = ({ x, y }: Vec) => {
    const world = toWorld.transformPoint({ x: elbowX + dirX * x - dirY * y, y: elbowY + dirY * x + dirX * y });
    return { x: world.x, y: world.y };
  };
  const shape = SLEEVES[cloth.side];
  const pts = stepCloth(cloth.owner, shape, pin, cloth.time, cloth.facing).map(point => {
    const local = toLocal.transformPoint(point);
    return [local.x, local.y];
  });
  const at = (c: number, r: number) => pts[r * shape.cols + c];
  const mouth = [0, 1, 2].flatMap(r => {
    const [[x, y], [px, py]] = [at(3, r), at(2, r)];
    const len = Math.hypot(x - px, y - py) || 1;
    const tip = [x + ((x - px) / len) * SLEEVE_RAGS[r], y + ((y - py) / len) * SLEEVE_RAGS[r]];
    if (r === 2) return [tip];
    const [nx, ny] = at(3, r + 1);
    return [tip, [(x + nx) / 2 - ((x - px) / len) * 0.5, (y + ny) / 2 - ((y - py) / len) * 0.5]];
  });
  const edge = (r: number) => [0, 1, 2, 3].map(c => at(c, r));
  ctx.fillStyle = color;
  smoothPoly(ctx, [...edge(0), ...mouth, ...edge(2).reverse()]);
  ctx.fill();
  ctx.strokeStyle = '#647f6c';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  [0, 1, 2].forEach(r => {
    const [x, y] = pts[r * shape.cols + 2];
    return r ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.stroke();
}

// past ~0.4 rad the boot folds along the shin and hides behind the leg, so it looks shorter
const ANKLE = { plantar: 0.4, dorsi: 0.75 };
const UNSQUASHED = { x: 1, y: 1 };

export function drawLeg(ctx: CanvasRenderingContext2D, { knee, foot, side, roll }: LegPose, squash = UNSQUASHED) {
  ctx.strokeStyle = side === -1 ? '#141d30' : '#253b33';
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
  ctx.lineCap = 'butt';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(knee.x + (foot.x - knee.x) * 0.4, knee.y + (foot.y - knee.y) * 0.4);
  ctx.lineTo(foot.x, foot.y);
  ctx.stroke();
  // the shaft stays on the shin and only the foot bends, within what an ankle can, so the heel never hangs off the leg
  const shin = Math.atan2(knee.x - foot.x, foot.y - knee.y);
  const ankle = Math.min(ANKLE.plantar, Math.max(-ANKLE.dorsi, -roll - shin));
  ctx.save();
  ctx.translate(foot.x, foot.y);
  // boots keep their size through the body's jump stretch and landing squash
  ctx.scale(1 / squash.x, 1 / squash.y);
  ctx.rotate(shin);
  ctx.fillStyle = '#0d1c33';
  poly(ctx, [
    [-2.1, -4.5],
    [2.1, -4.5],
    [2.1, -1],
    [-2.1, -1],
  ]);
  ctx.fill();
  ctx.rotate(ankle);
  ctx.beginPath();
  ctx.arc(0, -1, 2.1, 0, Math.PI * 2);
  ctx.fill();
  poly(ctx, [
    [SOLE.heel, -1],
    [2.4, -2.6],
    [SOLE.toe, -0.8],
    [SOLE.toe, SOLE.y],
    [SOLE.heel, SOLE.y],
  ]);
  ctx.fill();
  ctx.fillStyle = '#7d97a8';
  ctx.fillRect(SOLE.heel, 0.2, SOLE.toe - SOLE.heel, 1);
  ctx.restore();
}

export function drawShadow(ctx: CanvasRenderingContext2D, x: number, y: number, height: number) {
  const size = Math.max(0.4, 1 - height / 200);
  ctx.fillStyle = `rgba(0,0,0,${0.3 * size})`;
  ctx.beginPath();
  ctx.ellipse(x, y, 9 * size, 2 * size, 0, 0, Math.PI * 2);
  ctx.fill();
}
