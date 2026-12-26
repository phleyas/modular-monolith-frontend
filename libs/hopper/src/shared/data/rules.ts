import type { Box, Cube, Player } from './types';

export const SWING = 10;
export const CLIMB_FRAMES = 28;

export const overlaps = (first: Box, second: Box) =>
  first.x < second.x + second.w &&
  first.x + first.w > second.x &&
  first.y < second.y + second.h &&
  first.y + first.h > second.y;

export const HANG_DROP = 26;
export const isPushing = (player: Player) => !!player.push;
export function startPushing(player: Player) {
  player.push = true;
}
export function stopPushing(player: Player) {
  delete player.push;
}
export const isKicking = (player: Player) => !!player.kick;
export function startKick(player: Player) {
  player.kick = true;
}
export function startSlash(player: Player) {
  delete player.kick;
}
export const WAVE_FRAMES = 180;
export const waveOf = (player: Player) => player.wave;
export function setWave(player: Player, frames: number) {
  player.wave = frames;
}
export function endWave(player: Player) {
  delete player.wave;
}
export const hopOf = (cube: Cube) => cube.hop;
export const isHopping = (cube: Cube) => cube.hop !== undefined;
export function startHop(cube: Cube, to: number) {
  cube.hop = { to };
}
export function endHop(cube: Cube) {
  delete cube.hop;
}
export const slideOf = (cube: Cube) => cube.slide ?? 0;
export function setSlide(cube: Cube, vx: number) {
  if (Math.abs(vx) < 0.1) delete cube.slide;
  else cube.slide = vx;
}
export const overlapsAny = (box: Box, others: Box[]) => others.some(other => overlaps(box, other));
export const pushedAside = (mover: Box, blocker: Box) =>
  mover.x + mover.w / 2 < blocker.x + blocker.w / 2 ? blocker.x - mover.w : blocker.x + blocker.w;
export const floorBelow = (box: Box, surfaces: Box[]) =>
  surfaces
    .filter(surface => surface.y >= box.y + box.h && surface.x < box.x + box.w && box.x < surface.x + surface.w)
    .reduce<number | undefined>((top, surface) => Math.min(top ?? Infinity, surface.y), undefined);
export const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;
