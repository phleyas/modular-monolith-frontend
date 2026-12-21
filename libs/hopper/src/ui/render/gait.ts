import { BODY } from './body';

export const LEG = BODY.leg;
// Pose Method running: the foot lands under the body (no overstriding), so the step is short and the cadence high.
export const REACH = 9;
const LIFT = 14;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const HIP = 28.5;
const BOB = 1.5;
// Running: each foot is on the ground about 30% of the cycle; the rest is swing, with a flight phase (both feet
// off the ground) after each toe-off. The body is lowest at mid-stance and rises through flight.
const STANCE = 0.3;
const WALK_STANCE = 0.6;
const WALK_REACH = 11;
const WALK_HIP = 29;

const smooth = (k: number) => k * k * (3 - 2 * k);

// Cycle driven by distance travelled (not time), so a planted foot stays put on the ground while the body
// passes over it. In swing the heel kicks up towards the buttock early, then the leg reaches forward to land.
// Coordinates are local, hip at the origin, x forward, y down.
// `run` blends a walk (0: a foot is always planted, short low steps) into the run (1).
const stanceAt = (run: number) => lerp(WALK_STANCE, STANCE, run);
const reachAt = (run: number) => lerp(WALK_REACH, REACH, run);
export const strideLength = (scale: number, run = 1) => ((2 * reachAt(run)) / stanceAt(run)) * scale;

export function gait(distance: number, side: -1 | 1, scale: number, run = 1) {
  const st = stanceAt(run);
  const reach = reachAt(run);
  const s = distance / strideLength(scale, run);
  const u = (((s + (side === 1 ? 0.5 : 0)) % 1) + 1) % 1;
  // Walking vaults over a straight leg: the body is highest at mid-stance. Running bends the knee and the body
  // is lowest there.
  const hip = lerp(WALK_HIP, HIP, run) + lerp(0.8, -BOB, run) * Math.cos(4 * Math.PI * (s - st / 2));
  const stance = u < st;
  const k = stance ? u / st : (u - st) / (1 - st);
  const x = stance ? reach - 2 * reach * k : -reach + 2 * reach * smooth(k);
  const lift = lerp(3, LIFT, run) * (stance ? 0 : Math.sin(Math.PI * Math.pow(k, 0.75)));
  // Foot angle (positive = toe up): pushes off toe-down; in swing the toe points down
  // while the heel kicks up, then lifts again to land.
  // Running lands on the ball of the foot (toe-down), walking on the heel.
  const roll = stance ? lerp(0.45, -0.15, run) - lerp(0.95, 0.35, run) * smooth(k) : -0.5 + 0.95 * smooth(k);
  return { x, y: hip - lift, hip, stance, roll };
}

// Two-bone IK with the knee bending forward.
export function solveLeg(fx: number, fy: number) {
  const d = Math.min(Math.hypot(fx, fy), 2 * LEG - 0.01);
  const a = Math.acos(Math.min(1, Math.max(-1, d / (2 * LEG))));
  const theta = Math.atan2(fx, fy);
  const knee = { x: Math.sin(theta + a) * LEG, y: Math.cos(theta + a) * LEG };
  const foot = { x: Math.sin(theta) * d, y: Math.cos(theta) * d };
  return { knee, foot };
}

export const ARM_SWING = 0.6;

// Arm angles from straight down (positive = forward). The arm swings opposite its same-side leg: it reaches
// furthest forward as that leg reaches furthest back. The elbow stays bent near 90 degrees, closing a little
// more as the arm comes forward.
export function armPose(distance: number, side: -1 | 1, scale: number, run = 1) {
  const s = distance / strideLength(scale, run);
  const u = s + (side === 1 ? 0.5 : 0);
  const upper = ARM_SWING * lerp(0.4, 1, run) * Math.sin(2 * Math.PI * (u - stanceAt(run) / 2));
  const lower = upper + lerp(0.15, 1.25, run) + Math.max(0, upper) * 0.4;
  return { upper, lower };
}
