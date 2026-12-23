import { BODY } from '../data/body';
import type { HandPose } from '../data/hands';
import { REST_HAND, type LegPose } from '../data/pose';
import { lerp } from '../../../../../../../shared/data/rules';
import { poly } from '../../../../../../../shared/ui/canvas';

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

export function drawArm(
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

export function drawLeg(ctx: CanvasRenderingContext2D, { knee, foot, side, roll }: LegPose) {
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

export function drawShadow(ctx: CanvasRenderingContext2D, x: number, y: number, air: boolean) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x, y, air ? 6 : 9, air ? 1.5 : 2, 0, 0, Math.PI * 2);
  ctx.fill();
}
