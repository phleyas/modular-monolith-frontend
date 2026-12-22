import type { Hole, Platform, PlatformKind, Puzzle } from './types';

export const GROUND = 1050;
export const LEVEL_W = 3200;
export const LEVEL_H = 1080;
export const BLOCK = 32;
const MIN_TOP = 80;
const MAX_RISE = 80;
const MAX_DROP = 100;
const MAX_GAP = 110;
const PEAK = 400;
const WANDER = 40;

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
];
const TOTAL_WEIGHT = KINDS.reduce((n, k) => n + k.weight, 0);

function pickKind(r: number) {
  let n = r * TOTAL_WEIGHT;
  return KINDS.find(k => (n -= k.weight) < 0) ?? KINDS[0];
}

export const DEFAULT_PUZZLE: Puzzle = {
  cubes: PUZZLE.cubes.map(({ x, y }) => ({ x, y })),
  shelf: { x: PUZZLE.shelf.x, y: PUZZLE.shelf.y },
  plateX: PUZZLE.plates.map(p => p.x),
  gateX: PUZZLE.gate.x,
};

export const PORTAL_X = LEVEL_W - 120;
export const PORTAL_H = 100;
export const PORTAL_W = 60;
export const HOLE_W = 48;

export interface Level {
  platforms: Platform[];
  gems: { x: number; y: number }[];
  key: { x: number; y: number };
  slimes: { x: number; y: number }[];
  portalX: number;
  portalY: number;
  puzzle: Puzzle;
  holes?: Hole[];
}

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const groundPlatform = (): Platform => ({ x: 0, y: GROUND, w: LEVEL_W, h: 30, kind: 'ground' });

export const SLIME_H = 24;
export const slimePoint = (s: number | { x: number; y: number }) =>
  typeof s === 'number' ? { x: s, y: GROUND - SLIME_H } : { ...s };

export const customLevel = (
  d: Pick<Level, 'platforms' | 'gems'> & { slimeXs: (number | { x: number; y: number })[] } & Partial<
      Pick<Level, 'key' | 'portalX' | 'portalY' | 'puzzle' | 'holes'>
    >
): Level => ({
  platforms: [groundPlatform(), ...d.platforms.map(p => ({ ...p }))],
  gems: d.gems.map(g => ({ ...g })),
  slimes: d.slimeXs.map(slimePoint),
  key: { ...(d.key ?? PUZZLE.key) },
  portalX: d.portalX ?? PORTAL_X,
  portalY: d.portalY ?? GROUND,
  puzzle: structuredClone(d.puzzle ?? DEFAULT_PUZZLE),
  holes: structuredClone(d.holes ?? []),
});

export const finaleAt = (dx: number): Pick<Level, 'key' | 'portalX' | 'portalY' | 'puzzle'> => ({
  key: { x: PUZZLE.key.x + dx, y: PUZZLE.key.y },
  portalX: PORTAL_X + dx,
  portalY: GROUND,
  puzzle: {
    cubes: DEFAULT_PUZZLE.cubes.map(c => ({ x: c.x + dx, y: c.y })),
    shelf: { x: DEFAULT_PUZZLE.shelf.x + dx, y: DEFAULT_PUZZLE.shelf.y },
    plateX: DEFAULT_PUZZLE.plateX.map(x => x + dx),
    gateX: DEFAULT_PUZZLE.gateX + dx,
  },
});

export function generateLevel(seed: number): Level {
  const rnd = rng(seed);
  const platforms: Platform[] = [groundPlatform()];
  const gems: Level['gems'] = [];
  let x = 200 + rnd() * 100;
  let prevTop = GROUND;
  while (x < LEVEL_W - 700) {
    const k = pickKind(rnd());
    const w = (k.blocks[0] + Math.floor(rnd() * (k.blocks[1] - k.blocks[0] + 1))) * BLOCK;
    const wanted = GROUND - 90 - PEAK * Math.sin((Math.PI * x) / (LEVEL_W - 700)) + (rnd() - 0.5) * 2 * WANDER;
    const step = Math.min(MAX_DROP, Math.max(-MAX_RISE, wanted - prevTop));
    const top = Math.round(Math.min(GROUND - 90, Math.max(MIN_TOP, prevTop + step)));
    platforms.push({ x: Math.round(x), y: top, w, h: k.h, kind: k.kind });
    if (rnd() < 0.5) gems.push({ x: Math.round(x + w / 2 - 8), y: top - 30 });
    x += w + 50 + rnd() * (MAX_GAP - 50);
    prevTop = top;
  }
  const slimes: Level['slimes'] = [];
  for (let sx = 450 + rnd() * 100; sx < LEVEL_W - 300; sx += 160 + rnd() * 140)
    slimes.push({ x: Math.round(sx), y: GROUND - SLIME_H });
  return { platforms, gems, slimes, key: PUZZLE.key, portalX: PORTAL_X, portalY: GROUND, puzzle: DEFAULT_PUZZLE };
}
