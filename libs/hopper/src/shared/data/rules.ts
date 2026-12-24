import type { Box } from './types';

export const SWING = 10;
export const CLIMB_FRAMES = 28;

export const overlaps = (first: Box, second: Box) =>
  first.x < second.x + second.w &&
  first.x + first.w > second.x &&
  first.y < second.y + second.h &&
  first.y + first.h > second.y;

export const HANG_DROP = 26;
// players leaning on a cube this frame, for the pose; not saved
const pushing = new WeakSet<object>();
export const isPushing = (player: object) => pushing.has(player);
export function startPushing(player: object) {
  pushing.add(player);
}
export function stopPushing(player: object) {
  pushing.delete(player);
}
// players whose current attack is a kick rather than a slash, chosen when the attack starts; not saved
const kicking = new WeakSet<object>();
export const isKicking = (player: object) => kicking.has(player);
export function startKick(player: object) {
  kicking.add(player);
}
export function startSlash(player: object) {
  kicking.delete(player);
}
// HumanML3D one-hand waves: ~2 s of waving, plus the turn to the camera and back
export const WAVE_FRAMES = 180;
// frames since each player started waving at the camera; not saved
const waving = new WeakMap<object, number>();
export const waveOf = (player: object) => waving.get(player);
export function setWave(player: object, frames: number) {
  waving.set(player, frames);
}
export function endWave(player: object) {
  waving.delete(player);
}
// cubes hopping out of a pit; they pass through the player so they never shove anyone in; not saved
const hops = new WeakMap<object, { to: number; drift?: number; falling?: boolean }>();
export const hopOf = (cube: object) => hops.get(cube);
export const isHopping = (cube: object) => hops.has(cube);
export function startHop(cube: object, to: number) {
  hops.set(cube, { to });
}
export function endHop(cube: object) {
  hops.delete(cube);
}
// sideways speed of cubes knocked by a slash or kick; not saved
const slides = new WeakMap<object, number>();
export const slideOf = (cube: object) => slides.get(cube) ?? 0;
export function setSlide(cube: object, vx: number) {
  if (Math.abs(vx) < 0.1) slides.delete(cube);
  else slides.set(cube, vx);
}
export const overlapsAny = (box: Box, others: Box[]) => others.some(other => overlaps(box, other));
export const pushedAside = (mover: Box, blocker: Box) =>
  mover.x + mover.w / 2 < blocker.x + blocker.w / 2 ? blocker.x - mover.w : blocker.x + blocker.w;
// top of the nearest surface under the box's feet, or undefined over a pit
export const floorBelow = (box: Box, surfaces: Box[]) =>
  surfaces
    .filter(surface => surface.y >= box.y + box.h && surface.x < box.x + box.w && box.x < surface.x + surface.w)
    .reduce<number | undefined>((top, surface) => Math.min(top ?? Infinity, surface.y), undefined);
export const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;
