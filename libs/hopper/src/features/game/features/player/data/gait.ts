import { BODY } from './body';
import { ENTER, RUN, type Clip } from './sprint';

export const LEG = BODY.leg;
const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;

// the run starts as Sprint_Enter, then loops Run_-_sprint
const LOOP = RUN.hip.length - 1;
const FLIGHT = 1.5;

export const strideLength = (scale: number) => (RUN.x[LOOP] - RUN.x[0]) * scale;

const read = (values: readonly number[], frame: number) => {
  const i = Math.min(Math.floor(frame), values.length - 2);
  return lerp(values[i], values[i + 1], frame - i);
};

// the enter clip creeps in a crouch and then lunges, so its frame follows the ground covered, which keeps a planted foot planted
const enterFrameAt = (progress: number) => {
  const target = ENTER.x[0] + progress * (ENTER.x[ENTER.x.length - 1] - ENTER.x[0]);
  const i = Math.max(0, ENTER.x.findIndex(x => x > target) - 1);
  const next = ENTER.x[i + 1] - ENTER.x[i];
  return i + (next > 0 ? (target - ENTER.x[i]) / next : 0);
};

// `run` is 0..1 through the enter clip; from 1 the loop follows the distance run
const frameOf = (distance: number, scale: number, run: number): { clip: Clip; frame: number } => {
  if (run < 1) return { clip: ENTER, frame: enterFrameAt(run) };
  const frame = (distance / strideLength(scale)) * LOOP;
  return { clip: RUN, frame: ((frame % LOOP) + LOOP) % LOOP };
};

export function gait(distance: number, side: -1 | 1, scale: number, run = 1) {
  const { clip, frame } = frameOf(distance, scale, run);
  const leg = side === 1 ? clip.r : clip.l;
  const lift = read(leg.lift, frame);
  const hip = read(clip.hip, frame);
  return { x: read(leg.foot, frame), y: hip - lift, hip, stance: lift < FLIGHT, roll: read(leg.roll, frame) };
}

// the mannequin tilts its torso about 0.7 rad, far past what the hero's short body can carry
const LEAN_SHARE = 0.3;
export const leanAt = (distance: number, scale: number, run = 1) => {
  const { clip, frame } = frameOf(distance, scale, run);
  return read(clip.lean, frame) * LEAN_SHARE;
};

export function solveLeg(footX: number, footY: number) {
  const reachDist = Math.min(Math.hypot(footX, footY), 2 * LEG - 0.01);
  const kneeAngle = Math.acos(Math.min(1, Math.max(-1, reachDist / (2 * LEG))));
  const theta = Math.atan2(footX, footY);
  const knee = { x: Math.sin(theta + kneeAngle) * LEG, y: Math.cos(theta + kneeAngle) * LEG };
  const foot = { x: Math.sin(theta) * reachDist, y: Math.cos(theta) * reachDist };
  return { knee, foot };
}

export function armPose(distance: number, side: -1 | 1, scale: number, run = 1) {
  const { clip, frame } = frameOf(distance, scale, run);
  const arm = side === 1 ? clip.r : clip.l;
  return { upper: read(arm.upper, frame), lower: read(arm.lower, frame) };
}
