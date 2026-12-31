import type { Hole, Pit, Platform, PlatformKind, Puzzle, Realm } from './types';

import { GROUND, LEVEL_W } from './constants';
import { HANG_DROP } from './rules';
export const BLOCK = 32;

export const SHELF_Y = GROUND - 130;
export const PUZZLE = {
  cubes: [
    { x: 2770, y: GROUND - 28, w: 28, h: 28, vy: 0, held: false },
    { x: 2810, y: GROUND - 28, w: 28, h: 28, vy: 0, held: false },
  ],
  shelf: { x: 2860, y: SHELF_Y, w: 80, h: 14, kind: 'slab' as const },
  plates: [
    { x: 2960, y: GROUND - 6, w: 36, h: 6 },
    { x: 2885, y: SHELF_Y - 6, w: 36, h: 6 },
  ],
  gate: { x: 3010, y: 0, w: 16, h: GROUND },
  key: { x: 3040, y: GROUND - 40 },
};

export const KINDS: { kind: PlatformKind; blocks: [number, number]; h: number; weight: number }[] = [
  { kind: 'stone', blocks: [2, 4], h: BLOCK / 2, weight: 3 },
  { kind: 'moss', blocks: [2, 3], h: BLOCK / 2, weight: 2 },
  { kind: 'ice', blocks: [2, 4], h: BLOCK / 2, weight: 2 },
  { kind: 'slab', blocks: [5, 7], h: BLOCK, weight: 1 },
  { kind: 'ledge', blocks: [1, 2], h: 8, weight: 2 },
  { kind: 'pillar', blocks: [1, 1], h: BLOCK * 2, weight: 1 },
  { kind: 'rock', blocks: [2, 2], h: BLOCK * 8, weight: 0 },
];

export const DEFAULT_PUZZLE: Puzzle = {
  cubes: PUZZLE.cubes.map(({ x, y }) => ({ x, y })),
  shelf: { x: PUZZLE.shelf.x, y: PUZZLE.shelf.y },
  plateX: PUZZLE.plates.map(plate => plate.x),
  gateX: PUZZLE.gate.x,
};

export const PORTAL_X = 3080;
export const PORTAL_H = 100;
export const PORTAL_W = 60;
export const HOLE_W = 48;
// a water pit's surface, below the floor line: under the feet of a hero (30 tall) hanging from the pit's edge,
// so grabbing the edge while falling in saves them
export const DROWN_DEPTH = HANG_DROP + 30 + 8;
export const DRIFT = 32;
export const MOVERS: Partial<Record<PlatformKind, 'x' | 'y'>> = { moss: 'x', ledge: 'y' };

export interface Level {
  platforms: Platform[];
  gems: { x: number; y: number }[];
  key: { x: number; y: number };
  slimes: { x: number; y: number }[];
  portalX: number;
  portalY: number;
  puzzle: Puzzle;
  holes?: Hole[];
  pits?: Pit[];
  w?: number;
  top?: number;
  spawnX?: number;
  realm?: Realm;
  exitX?: number;
  emerge?: boolean;
  seed?: number;
  from?: { seed: number; pitX: number };
}

export const isFloor = (platform: Platform) => platform.kind === 'ground' && platform.y === GROUND;
export const groundPieces = (pits: readonly Pit[] = [], levelW = LEVEL_W): Platform[] => {
  const edges = [
    0,
    ...[...pits].sort((first, second) => first.x - second.x).flatMap(pit => [pit.x, pit.x + pit.w]),
    levelW,
  ];
  return edges
    .filter((_, i) => i % 2 === 0)
    .map((x, i) => ({ x, y: GROUND, w: edges[i * 2 + 1] - x, h: 30, kind: 'ground' as const }))
    .filter(platform => platform.w > 0);
};

export const SLIME_H = 24;
export const slimePoint = (slime: number | { x: number; y: number }) =>
  typeof slime === 'number' ? { x: slime, y: GROUND - SLIME_H } : { ...slime };

export const customLevel = (
  level: Pick<Level, 'platforms' | 'gems'> & { slimeXs: (number | { x: number; y: number })[] } & Partial<
      Pick<
        Level,
        | 'key'
        | 'portalX'
        | 'portalY'
        | 'puzzle'
        | 'holes'
        | 'pits'
        | 'w'
        | 'top'
        | 'spawnX'
        | 'realm'
        | 'exitX'
        | 'emerge'
        | 'seed'
        | 'from'
      >
    >
): Level => ({
  ...(level.w === undefined ? {} : { w: level.w }),
  ...(level.top === undefined ? {} : { top: level.top }),
  ...(level.spawnX === undefined ? {} : { spawnX: level.spawnX }),
  ...(level.realm === undefined ? {} : { realm: level.realm }),
  ...(level.exitX === undefined ? {} : { exitX: level.exitX }),
  ...(level.emerge === undefined ? {} : { emerge: level.emerge }),
  ...(level.seed === undefined ? {} : { seed: level.seed }),
  ...(level.from === undefined ? {} : { from: level.from }),
  platforms: [...groundPieces(level.pits, level.w), ...level.platforms.map(platform => ({ ...platform }))],
  gems: level.gems.map(gemSpot => ({ ...gemSpot })),
  slimes: level.slimeXs.map(slimePoint),
  key: { ...(level.key ?? PUZZLE.key) },
  portalX: level.portalX ?? PORTAL_X,
  portalY: level.portalY ?? GROUND,
  puzzle: structuredClone(level.puzzle ?? DEFAULT_PUZZLE),
  holes: structuredClone(level.holes ?? []),
  pits: structuredClone(level.pits ?? []),
});

export const finaleAt = (
  dx: number,
  puzzle: Puzzle = DEFAULT_PUZZLE
): Pick<Level, 'key' | 'portalX' | 'portalY' | 'puzzle'> => ({
  key: { x: PUZZLE.key.x + dx, y: PUZZLE.key.y },
  portalX: PORTAL_X + dx,
  portalY: GROUND,
  puzzle: {
    cubes: puzzle.cubes.map(cube => ({ x: cube.x + dx, y: cube.y })),
    shelf: { x: puzzle.shelf.x + dx, y: puzzle.shelf.y },
    plateX: puzzle.plateX.map(x => x + dx),
    ...(puzzle.plateY === undefined ? {} : { plateY: puzzle.plateY }),
    gateX: puzzle.gateX + dx,
  },
});

export const toDef = ({ platforms, slimes, ...l }: Level) => ({
  ...l,
  platforms: platforms.filter(platform => !isFloor(platform)),
  slimeXs: slimes,
});
