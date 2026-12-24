import { BODY } from './body';
import { SHOULDER, solveArm } from './sword';
import { armPose, gait, solveLeg, strideLength } from './gait';
import type { KickPose } from './kick';
import { climbHands, REST_OPEN, type HandPose } from './hands';
import { CLIMB_FRAMES, isPushing, lerp } from '../../../../../../../shared/data/rules';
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

const impacts = new WeakMap<object, { vy: number; air: boolean; k: number }>();
export function impactOf(player: Player) {
  const impact = impacts.get(player) ?? { vy: 0, air: false, k: 0 };
  impact.k *= 0.88;
  if (player.ground && impact.air && impact.vy > 3) impact.k = Math.min(1, impact.vy / 11);
  impact.air = !player.ground;
  impact.vy = player.vy;
  impacts.set(player, impact);
  return impact.k;
}

// HumanML3D jumps: the hip sinks ~4.5 into the landing; the boots stay on the floor, so the knees bend
const LAND_SINK = 4.5;

function groundLeg(dist: number, side: -1 | 1, run: number, walk: number, hipShift: number | null, squash: number) {
  const stride = gait(dist, side, SCALE, run);
  const shift = hipShift ?? 0;
  const step = shift * (side === 1 ? 0.8 : 0.35);
  const lift = hipShift !== null && side === 1 ? Math.sin((Math.PI * shift) / 10) * 4 : 0;
  const footX = lerp(side * 3, stride.x, walk) - shift + step;
  const footY = lerp(HIP_STAND, stride.y, walk) - lift - squash * LAND_SINK;
  return { ...solveLeg(footX, footY), side, roll: stride.roll * walk };
}

function kickLeg(planted: { foot: { x: number; y: number }; roll: number }, kick: KickPose) {
  const leg = solveLeg(lerp(planted.foot.x, kick.foot.x, kick.up), lerp(planted.foot.y, kick.foot.y, kick.up));
  // sole turned to the target: toe square to the shin, pointing up
  const shin = Math.atan2(leg.foot.y - leg.knee.y, leg.foot.x - leg.knee.x);
  return { ...leg, side: 1 as const, roll: lerp(planted.roll, Math.PI / 2 - shin, kick.up) };
}

export const climbOf = (player: Player) => (player.climb ? player.climb.t / CLIMB_FRAMES : undefined);

export function gripOf(player: Player) {
  if (!player.climb) return undefined;
  const rise = (player.climb.y0 - player.y) / SCALE;
  const forward = ((player.x - player.climb.x0) * player.facing) / SCALE;
  return { x: 9.4 - forward, y: -16.5 + rise };
}

// HumanML3D running leaps (41 clips): feet trail behind the hip after take-off, swing under it at the apex,
// and reach forward to land; foot (x, y below the hip) for the lead (front) and trail (back) leg
const LEAP = {
  takeoff: { lead: [-10, 25.5], trail: [-11, 27] },
  // fast clips (>90/s) split the legs in the air; the trail foot stays tucked behind so the landing is a stride, not feet together
  apex: { lead: [5.8, 23.5], trail: [-2, 19] },
  reach: { lead: [11.8, 27.8], trail: [-4, 23] },
};
const JUMP_VY = 11;

function leapFoot(vy: number, front: boolean) {
  const key = (k: keyof typeof LEAP) => LEAP[k][front ? 'lead' : 'trail'];
  // vy runs -11 (take-off) through 0 (apex) to positive (falling toward the floor)
  const [a, b, t] =
    vy < 0 ? [key('takeoff'), key('apex'), 1 + vy / JUMP_VY] : [key('apex'), key('reach'), Math.min(1, vy / 8)];
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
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
  if (hang) {
    const swingAngle = 0.25 * side * 0.7 + 0.35;
    return { ...solveLeg(Math.sin(swingAngle) * 15, Math.cos(swingAngle) * 31), side, roll: 0.3 };
  }
  const [footX, footY] = leapFoot(vy, side === 1);
  return { ...solveLeg(footX, footY), side, roll: vy < 0 ? -0.4 : 0.3 };
}

const AIR_ARMS = {
  hang: { front: { upper: 2.62, lower: 2.62 }, back: { upper: 2.55, lower: 2.55 } },
  // HumanML3D running leaps: forearms swung up through the take-off, then both arms drop back to brace the landing
  rise: { front: { upper: 0.2, lower: 1.4 }, back: { upper: 0, lower: 1.3 } },
  fall: { front: { upper: -0.5, lower: 0.4 }, back: { upper: -0.6, lower: 0.2 } },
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

// HumanML3D pushing clips: both hands at chest height in front, elbows bent, trunk leaning in (upper quartile, for a heavy cube)
const PUSH_ARM = { upper: 0.8, lower: 1.8 };
const PUSH_LEAN = 0.35;

function baseHunch(air: boolean, vy: number, breathe: number, run: number, walk: number) {
  if (air) return vy < 0 ? 0.2 : 0.16;
  return lerp(0.05 + breathe * 0.015, 0.2 * run * run, walk);
}

function walkArm(time: number, dist: number, side: -1 | 1, run: number, walk: number) {
  // HumanML3D idle: arms hang slightly behind the body and drift ~0.03 rad with the breath
  const sway = Math.sin(time / 25) * 0.03;
  const idle = { upper: -0.14 + side * 0.04 + sway, lower: 0.15 + side * 0.04 + sway };
  const swung = armPose(dist, side === 1 ? -1 : 1, SCALE, run);
  return { upper: lerp(idle.upper, swung.upper, walk), lower: lerp(idle.lower, swung.lower, walk) };
}

export function hunchOf(player: Player, air: boolean, breathe: number, run: number, walk: number) {
  if (player.hang) return (climbOf(player) ?? 0) * 0.5;
  return baseHunch(air, player.vy, breathe, run, walk) + (!air && isPushing(player) ? PUSH_LEAN : 0);
}

// landing squash (0..1) and the kick in progress, if any
type Extra = { squash?: number; kick?: KickPose };

function rawLimbs(
  player: Player,
  time: number,
  dist: number,
  run: number,
  walk: number,
  slashShift: number | null,
  { squash = 0, kick }: Extra
) {
  const sides = [-1, 1] as const;
  if (!player.ground)
    return {
      legs: sides.map(side => airLeg(player.vy, side, !!player.hang, climbOf(player))),
      armAngles: (side: -1 | 1) => airArm(player.vy, side, !!player.hang, gripOf(player)),
      hipY: -27,
    };
  return {
    legs: sides.map(side => {
      const leg = groundLeg(dist, side, run, walk, slashShift, squash);
      return side === 1 && kick ? kickLeg(leg, kick) : leg;
    }),
    armAngles: (side: -1 | 1) => (isPushing(player) ? PUSH_ARM : walkArm(time, dist, side, run, walk)),
    hipY: -lerp(HIP_STAND, gait(dist, -1, SCALE, run).hip, walk) + squash * LAND_SINK,
  };
}

const TRANSITION_FRAMES = 9;
type Limbs = ReturnType<typeof rawLimbs>;
type Settled = { legs: LegPose[]; arms: [ArmAngles, ArmAngles]; hipY: number };
type ArmAngles = { upper: number; lower: number };
const eased = new WeakMap<object, { mode: string; age: number; from: Settled; last: Settled }>();

const modeOf = (player: Player) => {
  if (player.ground) return isPushing(player) ? 'push' : 'ground';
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
  slashShift: number | null,
  extra: Extra = {}
): Limbs {
  const target = rawLimbs(player, time, dist, run, walk, slashShift, extra);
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
  if (isPushing(player)) return { open: 1 };
  const fist = player.vx ? gaitBlend(player.run) : 0;
  return { open: REST_OPEN * (1 - fist), fist };
};
export type LegPose = ReturnType<typeof airLeg>;
