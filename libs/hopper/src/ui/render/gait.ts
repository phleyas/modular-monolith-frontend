import { BODY } from './body';

export const LEG = BODY.leg;
export const REACH = 12;
const LIFT = 14;
const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;
export const HIP = 28.5;
const HIP_BOB = 2.2;
const STANCE = 0.3;
const WALK_STANCE = 0.6;
const WALK_REACH = 11;
const WALK_HIP = 29;

const smooth = (amount: number) => amount * amount * (3 - 2 * amount);

const stanceAt = (run: number) => lerp(WALK_STANCE, STANCE, run);
const reachAt = (run: number) => lerp(WALK_REACH, REACH, run);
export const strideLength = (scale: number, run = 1) => ((2 * reachAt(run)) / stanceAt(run)) * scale;

export function gait(distance: number, side: -1 | 1, scale: number, run = 1) {
  const stanceShare = stanceAt(run);
  const reach = reachAt(run);
  const strides = distance / strideLength(scale, run);
  const phase = (((strides + (side === 1 ? 0.5 : 0)) % 1) + 1) % 1;
  const hip = lerp(WALK_HIP, HIP, run) + lerp(0.8, -HIP_BOB, run) * Math.cos(4 * Math.PI * (strides - stanceShare / 2));
  const stance = phase < stanceShare;
  const phaseProgress = stance ? phase / stanceShare : (phase - stanceShare) / (1 - stanceShare);
  const x = stance ? reach - 2 * reach * phaseProgress : -reach + 2 * reach * smooth(phaseProgress);
  const lift = lerp(3, LIFT, run) * (stance ? 0 : Math.sin(Math.PI * Math.pow(phaseProgress, 0.75)));
  const roll = stance
    ? lerp(0.45, -0.15, run) - lerp(0.95, 0.35, run) * smooth(phaseProgress)
    : -0.5 + 0.95 * smooth(phaseProgress);
  return { x, y: hip - lift, hip, stance, roll };
}

export function solveLeg(footX: number, footY: number) {
  const reachDist = Math.min(Math.hypot(footX, footY), 2 * LEG - 0.01);
  const kneeAngle = Math.acos(Math.min(1, Math.max(-1, reachDist / (2 * LEG))));
  const theta = Math.atan2(footX, footY);
  const knee = { x: Math.sin(theta + kneeAngle) * LEG, y: Math.cos(theta + kneeAngle) * LEG };
  const foot = { x: Math.sin(theta) * reachDist, y: Math.cos(theta) * reachDist };
  return { knee, foot };
}

export const ARM_SWING = 0.8;

export function armPose(distance: number, side: -1 | 1, scale: number, run = 1) {
  const strides = distance / strideLength(scale, run);
  const phase = strides + (side === 1 ? 0.5 : 0);
  const upper = ARM_SWING * lerp(0.4, 1, run) * Math.sin(2 * Math.PI * (phase - stanceAt(run) / 2));
  const lower = upper + lerp(0.15, 1.25, run) + Math.max(0, upper) * 0.4;
  return { upper, lower };
}
