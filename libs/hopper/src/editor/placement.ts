import { BLOCK, DEFAULT_PUZZLE, HOLE_W, KINDS, PORTAL_H, PORTAL_W, PUZZLE, SLIME_H } from '../level/data/level';
import { GROUND, LEVEL_W } from '../shared/data/constants';
import type { Box, LevelDef } from '../shared/data/types';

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

export const SLIME = { w: 24, h: SLIME_H };
export const GEM_SIZE = 16;

export type Draft = { -readonly [K in keyof LevelDef]: LevelDef[K] };
type Place = (level: Draft, point: { x: number; y: number }, i: number) => void;
const puzzleOf = (level: LevelDef) => level.puzzle ?? DEFAULT_PUZZLE;
const surfaces = (level: LevelDef) => [...level.platforms, { ...PUZZLE.shelf, ...puzzleOf(level).shelf }];

export const addPlatform = (kind: string): Place | undefined => {
  const kindInfo = KINDS.find(kindInfo => kindInfo.kind === kind);
  if (!kindInfo) return undefined;
  const w = kindInfo.blocks[0] * BLOCK;
  return (level, point) =>
    level.platforms.push({
      ...clampPos(point.x - w / 2, point.y - kindInfo.h / 2, w),
      w,
      h: kindInfo.h,
      kind: kindInfo.kind,
    });
};

export const ADD: Record<string, Place> = {
  gem: (level, point) => level.gems.push(clampPos(point.x - GEM_SIZE / 2, point.y - GEM_SIZE / 2, GEM_SIZE)),
  slime: (level, point) =>
    level.slimeXs.push(landingSpot(point.x - SLIME.w / 2, point.y, SLIME.w, SLIME.h, level.platforms)),
};

export const MOVE: Record<string, Place> = {
  portal: (level, point) => {
    const spot = landingSpot(point.x - PORTAL_W / 2, point.y, PORTAL_W, PORTAL_H, surfaces(level));
    level.portalX = clampPortal(spot.x);
    level.portalY = spot.y + PORTAL_H;
  },
  key: (level, point) => (level.key = clampPos(point.x - 10, point.y - 10, 20)),
  cube: (level, point, i) => {
    const puzzle = puzzleOf(level);
    const cubes = [...puzzle.cubes];
    cubes[i] = cubeSpot(point.x - 14, point.y, surfaces(level), puzzle.gateX);
    level.puzzle = { ...puzzle, cubes };
  },
  shelf: (level, point) => {
    const puzzle = puzzleOf(level);
    const shelf = clampPos(point.x - PUZZLE.shelf.w / 2, point.y - PUZZLE.shelf.h / 2, PUZZLE.shelf.w);
    level.puzzle = { ...puzzle, shelf, plateX: [puzzle.plateX[0], shelf.x + PLATE_ON_SHELF] };
  },
  plate: (level, point) => {
    const puzzle = puzzleOf(level);
    const plate = landingSpot(point.x - 18, point.y, 36, 6, surfaces(level));
    level.puzzle = { ...puzzle, plateX: [plate.x, puzzle.plateX[1]], plateY: plate.y };
  },
  gate: (level, point) => (level.puzzle = { ...puzzleOf(level), gateX: clampX(point.x - 8, 16) }),
  p: (level, point, i) => {
    const platform = level.platforms[i];
    level.platforms[i] = { ...platform, ...clampPos(point.x - platform.w / 2, point.y - platform.h / 2, platform.w) };
  },
  g: (level, point, i) => (level.gems[i] = clampPos(point.x - GEM_SIZE / 2, point.y - GEM_SIZE / 2, GEM_SIZE)),
  s: (level, point, i) =>
    (level.slimeXs[i] = landingSpot(point.x - SLIME.w / 2, point.y, SLIME.w, SLIME.h, level.platforms)),
  h: (level, point, i) => {
    const spot = landingSpot(point.x - HOLE_W / 2, point.y, HOLE_W, 0, surfaces(level));
    const holes = [...(level.holes ?? [])];
    holes[i >> 1] = { ...holes[i >> 1], [i % 2 ? 'to' : 'from']: spot };
    level.holes = holes;
  },
};
