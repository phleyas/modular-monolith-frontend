import { PORTAL_W } from '../../../../../shared/data/level';
import { GROUND, LEVEL_W } from '../../../../../shared/data/constants';
import type { Box } from '../../../../../shared/data/types';

const GRID = 8;
export const SNAP = 24;
const snap = (value: number) => Math.round(value / GRID) * GRID;
const inLevel = (x: number, w: number) => Math.min(Math.max(snap(x), 0), Math.floor((LEVEL_W - w) / GRID) * GRID);

export const clampPos = (x: number, y: number, w: number) => ({
  x: inLevel(x, w),
  y: Math.min(Math.max(snap(y), 0), GROUND - 60),
});

export const landingSpot = (x: number, y: number, w: number, h: number, platforms: Box[]) => {
  const left = inLevel(x, w);
  const tops = platforms
    .filter(platform => platform.x < left + w && platform.x + platform.w > left && platform.y + SNAP >= y)
    .map(platform => platform.y);
  return { x: left, y: Math.min(GROUND, ...tops) - h };
};

export const cubeSpot = (x: number, y: number, platforms: Box[], gateX: number) => {
  const w = 28;
  const gateW = 16;
  const spot = landingSpot(x, y, w, w, platforms);
  if (spot.x < gateX + gateW && spot.x + w > gateX)
    spot.x =
      spot.x + w / 2 < gateX + gateW / 2
        ? Math.floor((gateX - w) / GRID) * GRID
        : Math.ceil((gateX + gateW) / GRID) * GRID;
  return spot;
};

export const clampX = inLevel;

export const clampPortal = (x: number) => Math.min(Math.max(snap(x), 0), LEVEL_W - PORTAL_W);

export const PLATE_ON_SHELF = 25;
