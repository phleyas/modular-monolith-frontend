import { BODY } from './body';

export const LEG = BODY.leg;
export const REACH = 12;
const LIFT = 14;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const HIP = 28.5;
const BOB = 2.2;
const STANCE = 0.3;
const WALK_STANCE = 0.6;
const WALK_REACH = 11;
const WALK_HIP = 29;

const smooth = (k: number) => k * k * (3 - 2 * k);

const stanceAt = (run: number) => lerp(WALK_STANCE, STANCE, run);
const reachAt = (run: number) => lerp(WALK_REACH, REACH, run);
export const strideLength = (scale: number, run = 1) => ((2 * reachAt(run)) / stanceAt(run)) * scale;

export function gait(distance: number, side: -1 | 1, scale: number, run = 1) {
  const st = stanceAt(run);
  const reach = reachAt(run);
  const s = distance / strideLength(scale, run);
  const u = (((s + (side === 1 ? 0.5 : 0)) % 1) + 1) % 1;
  const hip = lerp(WALK_HIP, HIP, run) + lerp(0.8, -BOB, run) * Math.cos(4 * Math.PI * (s - st / 2));
  const stance = u < st;
  const k = stance ? u / st : (u - st) / (1 - st);
  const x = stance ? reach - 2 * reach * k : -reach + 2 * reach * smooth(k);
  const lift = lerp(3, LIFT, run) * (stance ? 0 : Math.sin(Math.PI * Math.pow(k, 0.75)));
  const roll = stance ? lerp(0.45, -0.15, run) - lerp(0.95, 0.35, run) * smooth(k) : -0.5 + 0.95 * smooth(k);
  return { x, y: hip - lift, hip, stance, roll };
}

export function solveLeg(fx: number, fy: number) {
  const d = Math.min(Math.hypot(fx, fy), 2 * LEG - 0.01);
  const a = Math.acos(Math.min(1, Math.max(-1, d / (2 * LEG))));
  const theta = Math.atan2(fx, fy);
  const knee = { x: Math.sin(theta + a) * LEG, y: Math.cos(theta + a) * LEG };
  const foot = { x: Math.sin(theta) * d, y: Math.cos(theta) * d };
  return { knee, foot };
}

export const ARM_SWING = 0.8;

export function armPose(distance: number, side: -1 | 1, scale: number, run = 1) {
  const s = distance / strideLength(scale, run);
  const u = s + (side === 1 ? 0.5 : 0);
  const upper = ARM_SWING * lerp(0.4, 1, run) * Math.sin(2 * Math.PI * (u - stanceAt(run) / 2));
  const lower = upper + lerp(0.15, 1.25, run) + Math.max(0, upper) * 0.4;
  return { upper, lower };
}
