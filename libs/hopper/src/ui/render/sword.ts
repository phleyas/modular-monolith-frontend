import { SWING } from '../../data/game';

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, p: number) => {
  const u = clamp01((p - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const easeOut = (a: number, b: number, p: number) => 1 - (1 - clamp01((p - a) / (b - a))) ** 3;

export const BLADE = 30;
export const ARC = 7; // vertical swing of the tip: the horizontal cut seen from the side is an ellipse, not a line
export const KOIGUCHI = { x: 5, y: -3 }; // the scabbard mouth at the front of the hip, in torso coordinates
// Height of a point `l` along the blade, relative to the hand: dips in the middle of the cut and finishes higher
// than it began, so the tip traces a curve (a rising crescent) rather than a straight or drooping line.
export const bladeY = (theta: number, l: number) => ((Math.sin(theta) * ARC - (1 - theta / Math.PI) * 9) * l) / BLADE;
export const SHOULDER = { x: 3.5, y: -17.5 };
const DRAW = 11; // how far the hand moves forward; the scabbard is pulled back the rest of the blade's length

// An iaido draw-cut (nukitsuke) from the hip: the hand grips the hilt at the hip, the hips drive forward, the
// hand draws forward while the scabbard is pulled back (saya-biki), then at saya-banare the blade turns flat and
// cuts across the front at waist height, and it returns to the scabbard. Each stage starts after the one before:
// hips (0.02-0.2), torso (0.08-0.28), draw (0.04-0.2), cut (0.2-0.42), hold, return sweep (0.6-0.82), sheath
// (0.8-1). The draw is quick and the cut lands inside the hit window (cooldown > SWING, p < 0.5).
// `theta` is the blade direction in the horizontal plane seen from the side: PI = pointing back along
// the scabbard, PI/2 = pointing at the viewer, 0 = pointing forward. The game's cooldown runs 2 * SWING -> 0.
export function swordPose(cooldown: number) {
  const p = clamp01(1 - cooldown / (2 * SWING));
  const d = easeOut(0.04, 0.2, p) * (1 - smooth(0.8, 0.95, p));
  const theta = Math.PI * (1 - easeOut(0.2, 0.42, p) + smooth(0.95, 1, p));
  return {
    hip: 10 * easeOut(0.02, 0.2, p) * (1 - smooth(0.6, 1, p)),
    lean: 0.4 * easeOut(0.08, 0.28, p) * (1 - smooth(0.6, 1, p)),
    d,
    theta,
    hand: { x: KOIGUCHI.x + DRAW * d, y: KOIGUCHI.y - 2.5 * d },
    saya: KOIGUCHI.x - (BLADE - DRAW) * d,
    // only the forward cut leaves a trail, not the return to the scabbard
    cutting: p > 0.18 && p < 0.46,
  };
}

// Two-bone arm to a hand target, elbow bending down and back. Angles are from straight down, positive forward,
// matching drawArm. The hand is clamped to the arm's reach.
export function solveArm(sx: number, sy: number, hx: number, hy: number, upper: number, fore: number) {
  const dx = hx - sx;
  const dy = hy - sy;
  const d = Math.min(Math.hypot(dx, dy), upper + fore - 0.01);
  const a = Math.atan2(dx, dy);
  const bend = Math.acos(Math.min(1, Math.max(-1, (upper * upper + d * d - fore * fore) / (2 * upper * d))));
  const u = a - bend;
  const ex = sx + Math.sin(u) * upper;
  const ey = sy + Math.cos(u) * upper;
  const tx = sx + Math.sin(a) * d;
  const ty = sy + Math.cos(a) * d;
  return { upper: u, lower: Math.atan2(tx - ex, ty - ey) };
}
