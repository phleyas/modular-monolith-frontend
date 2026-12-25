import type { Box } from './types';

export const SWING = 10;
export const CLIMB_FRAMES = 28;

export const overlaps = (first: Box, second: Box) =>
  first.x < second.x + second.w &&
  first.x + first.w > second.x &&
  first.y < second.y + second.h &&
  first.y + first.h > second.y;

export const HANG_DROP = 26;
const pushing = new WeakSet<object>();
export const isPushing = (player: object) => pushing.has(player);
export function startPushing(player: object) {
  pushing.add(player);
}
export function stopPushing(player: object) {
  pushing.delete(player);
}
const kicking = new WeakSet<object>();
export const isKicking = (player: object) => kicking.has(player);
export function startKick(player: object) {
  kicking.add(player);
}
export function startSlash(player: object) {
  kicking.delete(player);
}
export const WAVE_FRAMES = 180;
const waving = new WeakMap<object, number>();
export const waveOf = (player: object) => waving.get(player);
export function setWave(player: object, frames: number) {
  waving.set(player, frames);
}
export function endWave(player: object) {
  waving.delete(player);
}
const hops = new WeakMap<object, { to: number; drift?: number; falling?: boolean }>();
export const hopOf = (cube: object) => hops.get(cube);
export const isHopping = (cube: object) => hops.has(cube);
export function startHop(cube: object, to: number) {
  hops.set(cube, { to });
}
export function endHop(cube: object) {
  hops.delete(cube);
}
const slides = new WeakMap<object, number>();
export const slideOf = (cube: object) => slides.get(cube) ?? 0;
export function setSlide(cube: object, vx: number) {
  if (Math.abs(vx) < 0.1) slides.delete(cube);
  else slides.set(cube, vx);
}
export const overlapsAny = (box: Box, others: Box[]) => others.some(other => overlaps(box, other));
export const pushedAside = (mover: Box, blocker: Box) =>
  mover.x + mover.w / 2 < blocker.x + blocker.w / 2 ? blocker.x - mover.w : blocker.x + blocker.w;
export const floorBelow = (box: Box, surfaces: Box[]) =>
  surfaces
    .filter(surface => surface.y >= box.y + box.h && surface.x < box.x + box.w && box.x < surface.x + surface.w)
    .reduce<number | undefined>((top, surface) => Math.min(top ?? Infinity, surface.y), undefined);
export const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;
