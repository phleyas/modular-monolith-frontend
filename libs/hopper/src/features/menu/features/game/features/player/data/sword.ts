import { lerp, SWING } from '../../../../../../../shared/data/rules';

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
// HumanML3D sword/bat/axe swings (77 clips), sword hand relative to the shoulder (x forward, y down): wound up above
// the shoulder, at shoulder height ~11 in front when fastest, then out and down to ~14 in front and 6-9 below;
// here the blade is first drawn along the hip, then cuts up into that path. [progress, x, y] in body space
const DRAW_LENGTH = 11;
const DRAW_END = 0.2;
const HAND_PATH = [
  [DRAW_END, KOIGUCHI.x + DRAW_LENGTH, KOIGUCHI.y - 2.5],
  [0.3, 15, -18],
  [0.45, 18, -9],
  [0.8, 14, -7],
  [0.95, 5, -3],
] as const;
export const SLASH_LEAN = 0.2;

function handAt(progress: number) {
  const next = HAND_PATH.findIndex(([at]) => at > progress);
  if (next < 0) return { x: HAND_PATH[HAND_PATH.length - 1][1], y: HAND_PATH[HAND_PATH.length - 1][2] };
  const [a, b] = [HAND_PATH[Math.max(0, next - 1)], HAND_PATH[next]];
  const t = smooth(a[0], b[0], progress);
  return { x: lerp(a[1], b[1], t), y: lerp(a[2], b[2], t) };
}

export function swordPose(cooldown: number) {
  const progress = clamp01(1 - cooldown / (2 * SWING));
  const drawn = easeOut(0.04, 0.2, progress) * (1 - smooth(0.8, 0.95, progress));
  const theta = Math.PI * (1 - easeOut(0.2, 0.42, progress) + smooth(0.95, 1, progress));
  const hand =
    progress < DRAW_END ? { x: KOIGUCHI.x + DRAW_LENGTH * drawn, y: KOIGUCHI.y - 2.5 * drawn } : handAt(progress);
  return {
    hip: 6 * easeOut(0.02, 0.2, progress) * (1 - smooth(0.6, 1, progress)),
    // how far the trunk blends toward SLASH_LEAN, whatever it was doing before (running already leans in)
    lean: easeOut(0.08, 0.28, progress) * (1 - smooth(0.6, 1, progress)),
    d: drawn,
    theta,
    hand,
    // the back hand pulls the scabbard back along the hip as the blade comes out, then holds it there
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
