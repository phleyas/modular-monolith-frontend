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
export const startPushing = (player: object) => void pushing.add(player);
export const stopPushing = (player: object) => void pushing.delete(player);
// players whose current attack is a kick rather than a slash, chosen when the attack starts; not saved
const kicking = new WeakSet<object>();
export const isKicking = (player: object) => kicking.has(player);
export const startKick = (player: object) => void kicking.add(player);
export const startSlash = (player: object) => void kicking.delete(player);
// HumanML3D one-hand waves: ~2 s of waving, plus the turn to the camera and back
export const WAVE_FRAMES = 180;
// frames since each player started waving at the camera; not saved
const waving = new WeakMap<object, number>();
export const waveOf = (player: object) => waving.get(player);
export const setWave = (player: object, frames: number) => void waving.set(player, frames);
export const endWave = (player: object) => void waving.delete(player);
export const overlapsAny = (box: Box, others: Box[]) => others.some(other => overlaps(box, other));
export const pushedAside = (mover: Box, blocker: Box) =>
  mover.x + mover.w / 2 < blocker.x + blocker.w / 2 ? blocker.x - mover.w : blocker.x + blocker.w;
export const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;
