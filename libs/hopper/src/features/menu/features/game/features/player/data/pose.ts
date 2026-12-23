import { BODY } from './body';
import { SHOULDER, solveArm } from './sword';
import { armPose, gait, solveLeg, strideLength } from './gait';
import { climbHands, REST_OPEN, type HandPose } from './hands';
import { CLIMB_FRAMES, lerp } from '../../../../../../../shared/data/rules';
import type { Player } from '../../../../../../../shared/data/types';

export const SCALE = 0.92;

export const gaitBlend = (run: number) => Math.min(1, Math.max(0, (run - 0.2) / 0.75));

const cycles = new WeakMap<object, { x: number; cycle: number }>();
export function cycleOf(player: Player) {
  const tracked = cycles.get(player) ?? { x: player.x, cycle: 0 };
  if (player.ground) tracked.cycle += Math.abs(player.x - tracked.x) / strideLength(SCALE, gaitBlend(player.run));
  tracked.x = player.x;
  cycles.set(player, tracked);
  return tracked.cycle;
}

const HIP_STAND = BODY.standHip;
const HEM_LAG = 7;

const impacts = new WeakMap<object, { vy: number; air: boolean; k: number }>();
export function impactOf(player: Player) {
  const impact = impacts.get(player) ?? { vy: 0, air: false, k: 0 };
  impact.k *= 0.75;
  if (player.ground && impact.air && impact.vy > 3) impact.k = Math.min(1, impact.vy / 11);
  impact.air = !player.ground;
  impact.vy = player.vy;
  impacts.set(player, impact);
  return impact.k;
}

function groundLeg(dist: number, side: -1 | 1, run: number, walk: number, hipShift: number | null) {
  const stride = gait(dist, side, SCALE, run);
  const shift = hipShift ?? 0;
  const step = shift * (side === 1 ? 0.8 : 0.35);
  const lift = hipShift !== null && side === 1 ? Math.sin((Math.PI * shift) / 10) * 4 : 0;
  const footX = lerp(side * 3, stride.x, walk) - shift + step;
  const footY = lerp(HIP_STAND, stride.y, walk) - lift;
  return { ...solveLeg(footX, footY), side, roll: stride.roll * walk };
}

export const climbOf = (player: Player) => (player.climb ? player.climb.t / CLIMB_FRAMES : undefined);

export function gripOf(player: Player) {
  if (!player.climb) return undefined;
  const rise = (player.climb.y0 - player.y) / SCALE;
  const forward = ((player.x - player.climb.x0) * player.facing) / SCALE;
  return { x: 9.4 - forward, y: -16.5 + rise };
}

function airLeg(vy: number, side: -1 | 1, hang = false, climb?: number) {
  if (climb !== undefined) {
    const progress = Math.min(1, climb / 0.6);
    const front = side === 1;
    return {
      ...solveLeg(lerp(2, front ? 13 : -3, progress), lerp(29, front ? 15 : 24, progress)),
      side,
      roll: front ? -0.4 * progress : 0.2,
    };
  }
  if (hang) vy = 0.5;
  const rising = vy < 0;
  const swingAngle = rising ? 0.9 : 0.25;
  const footX = Math.sin(swingAngle * side * 0.7 + (rising ? 0.15 : 0.35)) * 15;
  const footY = Math.cos(swingAngle * side * 0.7 + (rising ? 0.15 : 0.35)) * (rising ? 26 : 31);
  return { ...solveLeg(footX, footY), side, roll: rising ? -0.4 : 0.3 };
}

const AIR_ARMS = {
  hang: { front: { upper: 2.62, lower: 2.62 }, back: { upper: 2.55, lower: 2.55 } },
  rise: { front: { upper: 2.4, lower: 2.9 }, back: { upper: 1.7, lower: 2.2 } },
  fall: { front: { upper: 0.4, lower: 1 }, back: { upper: -0.5, lower: -0.2 } },
};

function gripArm(side: -1 | 1, grip: { x: number; y: number }) {
  const shoulderX = side === 1 ? SHOULDER.x : -3;
  const gripX = shoulderX + grip.x - (side === 1 ? 0 : 3);
  return solveArm(shoulderX, SHOULDER.y, gripX, SHOULDER.y + grip.y, BODY.upperArm, BODY.foreArm);
}

function airArm(vy: number, side: -1 | 1, hang = false, grip?: { x: number; y: number }) {
  if (grip) return gripArm(side, grip);
  let pose = AIR_ARMS.fall;
  if (hang) pose = AIR_ARMS.hang;
  else if (vy < 0) pose = AIR_ARMS.rise;
  return side === 1 ? pose.front : pose.back;
}

function baseHunch(air: boolean, vy: number, breathe: number, run: number, walk: number) {
  if (air) return vy < 0 ? -0.04 : 0.14;
  return lerp(0.05 + breathe * 0.015, 0.38 * run * run, walk);
}

export function hemMotion(
  vy: number,
  time: number,
  dist: number,
  speed: number,
  run: number,
  walk: number,
  air: boolean
) {
  const legL = gait(dist - HEM_LAG, -1, SCALE, run).x * walk;
  const legR = gait(dist - HEM_LAG, 1, SCALE, run).x * walk;
  const trail = speed * run * 2.5 + (air ? 1 : 0);
  const idleSway = air ? 0 : Math.sin(time / 25) * 0.5 * (1 - walk);
  return {
    hemBack: -trail + legL * 0.45 + idleSway,
    hemFront: -trail + legR * 0.45 - idleSway,
    hemLift: air ? Math.max(-3, Math.min(4, vy * 0.6)) : 0,
  };
}

function walkArm(time: number, dist: number, side: -1 | 1, run: number, walk: number) {
  const sway = Math.sin(time / 25) * 0.05;
  const idle = { upper: side * 0.06 + sway, lower: 0.25 + side * 0.04 + sway };
  const swung = armPose(dist, side === 1 ? -1 : 1, SCALE, run);
  return { upper: lerp(idle.upper, swung.upper, walk), lower: lerp(idle.lower, swung.lower, walk) };
}

export function hunchOf(player: Player, air: boolean, breathe: number, run: number, walk: number) {
  return player.hang ? (climbOf(player) ?? 0) * 0.5 : baseHunch(air, player.vy, breathe, run, walk);
}

function rawLimbs(player: Player, time: number, dist: number, run: number, walk: number, slashShift: number | null) {
  const sides = [-1, 1] as const;
  if (!player.ground)
    return {
      legs: sides.map(side => airLeg(player.vy, side, !!player.hang, climbOf(player))),
      armAngles: (side: -1 | 1) => airArm(player.vy, side, !!player.hang, gripOf(player)),
      hipY: -27,
    };
  return {
    legs: sides.map(side => groundLeg(dist, side, run, walk, slashShift)),
    armAngles: (side: -1 | 1) => walkArm(time, dist, side, run, walk),
    hipY: -lerp(HIP_STAND, gait(dist, -1, SCALE, run).hip, walk),
  };
}

const TRANSITION_FRAMES = 9;
type Limbs = ReturnType<typeof rawLimbs>;
type Settled = { legs: LegPose[]; arms: [ArmAngles, ArmAngles]; hipY: number };
type ArmAngles = { upper: number; lower: number };
const eased = new WeakMap<object, { mode: string; age: number; from: Settled; last: Settled }>();

const modeOf = (player: Player) => {
  if (player.ground) return 'ground';
  if (player.hang) return 'hang';
  return player.vy < 0 ? 'rise' : 'fall';
};
const mix = (a: { x: number; y: number }, b: { x: number; y: number }, t: number) => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
});

export function limbsOf(
  player: Player,
  time: number,
  dist: number,
  run: number,
  walk: number,
  slashShift: number | null
): Limbs {
  const target = rawLimbs(player, time, dist, run, walk, slashShift);
  const now: Settled = {
    legs: target.legs,
    arms: [target.armAngles(-1), target.armAngles(1)],
    hipY: target.hipY,
  };
  const mode = modeOf(player);
  const track = eased.get(player) ?? { mode, age: TRANSITION_FRAMES, from: now, last: now };
  if (track.mode !== mode) Object.assign(track, { mode, age: 0, from: track.last });
  track.age++;
  const linear = Math.min(1, track.age / TRANSITION_FRAMES);
  const t = linear * linear * (3 - 2 * linear);
  const out: Settled =
    linear >= 1
      ? now
      : {
          legs: now.legs.map((leg, i) => {
            const was = track.from.legs[i];
            return {
              ...leg,
              knee: mix(was.knee, leg.knee, t),
              foot: mix(was.foot, leg.foot, t),
              roll: lerp(was.roll, leg.roll, t),
            };
          }),
          arms: now.arms.map((arm, i) => ({
            upper: lerp(track.from.arms[i].upper, arm.upper, t),
            lower: lerp(track.from.arms[i].lower, arm.lower, t),
          })) as [ArmAngles, ArmAngles],
          hipY: lerp(track.from.hipY, now.hipY, t),
        };
  track.last = out;
  eased.set(player, track);
  return { legs: out.legs, armAngles: side => out.arms[side === -1 ? 0 : 1], hipY: out.hipY };
}

export const REST_HAND: HandPose = { open: REST_OPEN };

export const handOf = (player: Player, air: boolean): HandPose => {
  if (player.hang) return climbHands(climbOf(player));
  if (air) return { open: 1 };
  const fist = player.vx ? gaitBlend(player.run) : 0;
  return { open: REST_OPEN * (1 - fist), fist };
};
export type LegPose = ReturnType<typeof airLeg>;
