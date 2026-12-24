import { BODY } from './body';

export const LEG = BODY.leg;
export const REACH = 12;
export const HIP = 27;
const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;
// run 0 = walk, 0.25..0.75 = jog, 1 = sprint; all three fitted to HumanML3D walking and running clips
const stage = (run: number, walk: number, jog: number, sprint: number) => {
  if (run < 0.25) return lerp(walk, jog, run * 4);
  if (run < 0.75) return jog;
  return lerp(jog, sprint, (run - 0.75) * 4);
};

const smooth = (amount: number) => amount * amount * (3 - 2 * amount);

const stanceAt = (run: number) => stage(run, 0.55, 0.33, 0.28);
const reachAt = (run: number) => stage(run, 12.5, 11, REACH);
export const strideLength = (scale: number, run = 1) => ((2 * reachAt(run)) / stanceAt(run)) * scale;

export function gait(distance: number, side: -1 | 1, scale: number, run = 1) {
  const stanceShare = stanceAt(run);
  const reach = reachAt(run);
  const strides = distance / strideLength(scale, run);
  const phase = (((strides + (side === 1 ? 0.5 : 0)) % 1) + 1) % 1;
  const hip = stage(run, 29, 28, HIP) + stage(run, 1.2, -1.5, -3) * Math.cos(4 * Math.PI * (strides - stanceShare / 2));
  const stance = phase < stanceShare;
  const phaseProgress = stance ? phase / stanceShare : (phase - stanceShare) / (1 - stanceShare);
  const center = stage(run, -1, -3, -4);
  const x = center + (stance ? reach - 2 * reach * phaseProgress : -reach + 2 * reach * smooth(phaseProgress));
  const lift = stage(run, 5.5, 12, 15.5) * (stance ? 0 : Math.sin(Math.PI * Math.pow(phaseProgress, 0.75)));
  const roll = stance
    ? stage(run, 0.45, 0.15, -0.15) - stage(run, 0.95, 0.65, 0.35) * smooth(phaseProgress)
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

export const ARM_SWING = 1;

export function armPose(distance: number, side: -1 | 1, scale: number, run = 1) {
  const strides = distance / strideLength(scale, run);
  const phase = strides + (side === 1 ? 0.5 : 0);
  const upper = stage(run, 0.32, 0.6, ARM_SWING) * Math.sin(2 * Math.PI * (phase - stanceAt(run) / 2));
  const lower = upper + stage(run, 0.35, 1.4, 1.25) + Math.max(0, upper) * 0.4;
  return { upper, lower };
}
