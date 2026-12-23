import { BODY } from '../data/body';
import { BLADE, bladeY, KOIGUCHI, SHOULDER, solveArm, swordPose } from '../data/sword';
import { swordHands, type HandPose } from '../data/hands';
import { poly } from '../../../../../../../shared/ui/canvas';
import { drawArm, type SleeveCloth } from './limbs';

function drawSlash(ctx: CanvasRenderingContext2D, cooldown: number) {
  const SLASH_AGES = 16;
  const poses = Array.from({ length: SLASH_AGES + 1 }, (_, i) => swordPose(cooldown + i * 0.5));
  const past = poses.filter(pose => pose.cutting);
  if (past.length <= 2) return;
  const fade = 1 - poses.findIndex(pose => pose.cutting) / SLASH_AGES;
  const bladePoint = (pose: (typeof past)[number], length: number) => [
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

export type SwordPose = NonNullable<ReturnType<typeof swordPose>> | null;

export function drawScabbard(ctx: CanvasRenderingContext2D, swing: SwordPose, tilt: number) {
  ctx.save();
  ctx.translate(swing?.saya ?? KOIGUCHI.x, KOIGUCHI.y);
  ctx.rotate(0.12 + tilt);
  ctx.fillStyle = '#0f2238';
  poly(ctx, [
    [1.5, -2],
    [-BLADE - 1, -1.2],
    [-BLADE - 1, 1.2],
    [1.5, 2],
  ]);
  ctx.fill();
  ctx.fillStyle = '#9bb59c';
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
  ctx.fillStyle = '#1a263a';
  ctx.fillRect(-6, -1.2, 6, 2.4);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-0.4, -3, 1.8, 6);
  ctx.restore();
  ctx.restore();
}

export function drawSword(
  ctx: CanvasRenderingContext2D,
  swing: SwordPose,
  cooldown: number,
  hunch: number,
  shoulder: { x: number; y: number },
  rest: { upper: number; lower: number; hand: HandPose },
  sleeve: SleeveCloth
) {
  if (!swing) {
    ctx.fillStyle = '#1a263a';
    ctx.fillRect(KOIGUCHI.x, KOIGUCHI.y - 1.3, 6, 2.6);
    drawArm(ctx, shoulder.x, shoulder.y, rest, '#304d43', rest.hand, { ...sleeve, side: 'front' });
    return;
  }
  const arm = solveArm(shoulder.x, shoulder.y, swing.hand.x, swing.hand.y, BODY.upperArm, BODY.foreArm);
  drawDrawnBlade(ctx, swing, cooldown, hunch);
  drawArm(ctx, shoulder.x, shoulder.y, arm, '#304d43', swordHands(cooldown).front, { ...sleeve, side: 'front' });
}

export function drawBackArm(
  ctx: CanvasRenderingContext2D,
  swing: SwordPose,
  shoulderX: number,
  walking: { upper: number; lower: number },
  hand: HandPose,
  cooldown: number,
  sleeve: SleeveCloth
) {
  const arm = swing ? solveArm(shoulderX, SHOULDER.y, swing.saya, KOIGUCHI.y, BODY.upperArm, BODY.foreArm) : walking;
  drawArm(ctx, shoulderX, SHOULDER.y, arm, '#141d30', swing ? swordHands(cooldown).back : hand, {
    ...sleeve,
    side: 'back',
  });
}
