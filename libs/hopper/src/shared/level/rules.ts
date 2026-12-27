import type { Box } from './types';

export const SWING = 10;
export const CLIMB_FRAMES = 28;

export const overlaps = (first: Box, second: Box) =>
  first.x < second.x + second.w &&
  first.x + first.w > second.x &&
  first.y < second.y + second.h &&
  first.y + first.h > second.y;

export const HANG_DROP = 26;
export const WAVE_FRAMES = 180;
export const overlapsAny = (box: Box, others: readonly Box[]) => others.some(other => overlaps(box, other));
export const pushedAside = (mover: Box, blocker: Box) =>
  mover.x + mover.w / 2 < blocker.x + blocker.w / 2 ? blocker.x - mover.w : blocker.x + blocker.w;
export const floorBelow = (box: Box, surfaces: Box[]) =>
  surfaces
    .filter(surface => surface.y >= box.y + box.h && surface.x < box.x + box.w && box.x < surface.x + surface.w)
    .reduce<number | undefined>((top, surface) => Math.min(top ?? Infinity, surface.y), undefined);
export const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;
