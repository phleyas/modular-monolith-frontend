import { SWING } from '../../../../../../../shared/data/rules';

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (start: number, end: number, progress: number) => {
  const amount = clamp01((progress - start) / (end - start));
  return amount * amount * (3 - 2 * amount);
};
const easeOut = (start: number, end: number, progress: number) =>
  1 - (1 - clamp01((progress - start) / (end - start))) ** 3;

export const BLADE = 30;
export const BLADE_ARC = 7;
export const KOIGUCHI = { x: 5, y: -3 };
export const bladeY = (theta: number, length: number) =>
  ((Math.sin(theta) * BLADE_ARC - (1 - theta / Math.PI) * 9) * length) / BLADE;
export const SHOULDER = { x: 3.5, y: -17.5 };
const DRAW_LENGTH = 11;

export function swordPose(cooldown: number) {
  const progress = clamp01(1 - cooldown / (2 * SWING));
  const drawn = easeOut(0.04, 0.2, progress) * (1 - smooth(0.8, 0.95, progress));
  const theta = Math.PI * (1 - easeOut(0.2, 0.42, progress) + smooth(0.95, 1, progress));
  return {
    hip: 10 * easeOut(0.02, 0.2, progress) * (1 - smooth(0.6, 1, progress)),
    lean: 0.4 * easeOut(0.08, 0.28, progress) * (1 - smooth(0.6, 1, progress)),
    d: drawn,
    theta,
    hand: { x: KOIGUCHI.x + DRAW_LENGTH * drawn, y: KOIGUCHI.y - 2.5 * drawn },
    saya: KOIGUCHI.x - (BLADE - DRAW_LENGTH) * drawn,
    cutting: progress > 0.18 && progress < 0.46,
  };
}

export function solveArm(
  shoulderX: number,
  shoulderY: number,
  handX: number,
  handY: number,
  upper: number,
  fore: number
) {
  const dx = handX - shoulderX;
  const dy = handY - shoulderY;
  const reachDist = Math.min(Math.hypot(dx, dy), upper + fore - 0.01);
  const aim = Math.atan2(dx, dy);
  const bend = Math.acos(
    Math.min(1, Math.max(-1, (upper * upper + reachDist * reachDist - fore * fore) / (2 * upper * reachDist)))
  );
  const upperAngle = aim - bend;
  const elbowX = shoulderX + Math.sin(upperAngle) * upper;
  const elbowY = shoulderY + Math.cos(upperAngle) * upper;
  const targetX = shoulderX + Math.sin(aim) * reachDist;
  const targetY = shoulderY + Math.cos(aim) * reachDist;
  return { upper: upperAngle, lower: Math.atan2(targetX - elbowX, targetY - elbowY) };
}
