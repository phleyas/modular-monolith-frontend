import type { Hole, Platform, PlatformKind, Puzzle } from './types';

export const GROUND = 1050;
export const LEVEL_W = 4800;
export const LEVEL_H = 1080;
export const BLOCK = 32;
const MIN_TOP = 80;
const MAX_RISE = 80;
const MAX_DROP = 100;
const MAX_GAP = 110;
const PEAK = 400;
const WANDER = 90;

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

export const PORTAL_X = 3080;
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

export const finaleAt = (
  dx: number,
  pz: Puzzle = DEFAULT_PUZZLE
): Pick<Level, 'key' | 'portalX' | 'portalY' | 'puzzle'> => ({
  key: { x: PUZZLE.key.x + dx, y: PUZZLE.key.y },
  portalX: PORTAL_X + dx,
  portalY: GROUND,
  puzzle: {
    cubes: pz.cubes.map(c => ({ x: c.x + dx, y: c.y })),
    shelf: { x: pz.shelf.x + dx, y: pz.shelf.y },
    plateX: pz.plateX.map(x => x + dx),
    gateX: pz.gateX + dx,
  },
});

export const ZONE_W = 900;
const ZONE = { from: PUZZLE.gate.x - ZONE_W, to: PUZZLE.gate.x - 4 };
const CUBE = PUZZLE.cubes[0].w;
const PLATE = PUZZLE.plates[0].w;
const STAND = 30;
const SHIFT = { min: -1400, max: LEVEL_W - 3200 };
export const PUZZLE_GAP = 90;
const GAP = PUZZLE_GAP;
const HEADROOM = 60;

function randomPuzzle(rnd: () => number): Puzzle {
  const pick = (xs: number[]) => xs[Math.floor(rnd() * xs.length)];
  const grid = (lo: number, hi: number) => Array.from({ length: Math.floor((hi - lo) / 8) + 1 }, (_, i) => lo + i * 8);
  for (;;) {
    const shelfX = pick(grid(ZONE.from + STAND + CUBE, ZONE.to - PUZZLE.shelf.w));
    const taken = [{ x: shelfX - STAND - CUBE, w: STAND + CUBE + PUZZLE.shelf.w }];
    const free = (w: number) => (x: number) => taken.every(t => x + w + GAP <= t.x || x >= t.x + t.w + GAP);
    const plate = pick(grid(ZONE.from + STAND, ZONE.to - PLATE).filter(x => free(PLATE + STAND)(x - STAND)));
    if (plate === undefined) continue;
    const plateX = [plate, shelfX + pick(grid(28, 48))];
    taken.push({ x: plate - STAND, w: STAND + PLATE });
    const cubes = PUZZLE.cubes.map(() => {
      const x = pick(grid(ZONE.from, ZONE.to - CUBE).filter(free(CUBE)));
      if (x !== undefined) taken.push({ x, w: CUBE });
      return { x, y: GROUND - CUBE };
    });
    if (cubes.every(c => c.x !== undefined))
      return { cubes, shelf: { x: shelfX, y: SHELF_Y }, plateX, gateX: PUZZLE.gate.x };
  }
}

function climb(rnd: () => number, from: number, to: number, platforms: Platform[], gems: Level['gems']) {
  let x = from;
  let prevTop = GROUND;
  const peak = PEAK * (0.8 + rnd() * 0.6);
  const humps = 1 + Math.floor(rnd() * 3);
  while (x < to) {
    const k = pickKind(rnd());
    const w = (k.blocks[0] + Math.floor(rnd() * (k.blocks[1] - k.blocks[0] + 1))) * BLOCK;
    const wave = Math.abs(Math.sin((Math.PI * humps * (x - from)) / (to - from)));
    const wanted = GROUND - 90 - peak * wave + (rnd() - 0.5) * 2 * WANDER;
    const step = Math.min(MAX_DROP, Math.max(-MAX_RISE, wanted - prevTop));
    const top = Math.round(Math.min(GROUND - 90, Math.max(MIN_TOP, prevTop + step)));
    platforms.push({ x: Math.round(x), y: top, w, h: k.h, kind: k.kind });
    if (rnd() < 0.5) gems.push({ x: Math.round(x + w / 2 - 8), y: top - 30 });
    x += w + 50 + rnd() * (MAX_GAP - 50);
    prevTop = top;
  }
}

function patrol(rnd: () => number, from: number, to: number, slimes: Level['slimes']) {
  for (let sx = from + rnd() * 100; sx < to; sx += 160 + rnd() * 140)
    slimes.push({ x: Math.round(sx), y: GROUND - SLIME_H });
}

type Spot = { x: number; y: number; w: number; h: number };
const hit = (a: Spot, b: Spot) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function spotIn(
  rnd: () => number,
  platforms: Platform[],
  from: number,
  to: number,
  w: number,
  h: number,
  avoid: Spot[]
) {
  const solid = platforms.slice(1);
  const fits = (x: number, y: number) =>
    ![...solid, ...avoid].some(o => hit({ x, y: y - h - HEADROOM, w, h: h + HEADROOM }, o));
  const raised = solid
    .filter(p => p.w >= w && p.x >= from && p.x + p.w <= to)
    .map(p => ({ x: Math.round(p.x + rnd() * (p.w - w)), y: p.y }))
    .filter(s => fits(s.x, s.y));
  const floor = Array.from({ length: Math.floor((to - w - from) / 8) + 1 }, (_, i) => ({
    x: from + i * 8,
    y: GROUND,
  })).filter(s => fits(s.x, s.y));
  const list = rnd() < 0.5 && raised.length ? raised : floor;
  return list[Math.floor(rnd() * list.length)];
}

function randomHoles(rnd: () => number, areas: (readonly [number, number])[], keepOut: Spot[]) {
  const free = (x: number) => !keepOut.some(o => x + HOLE_W > o.x && x < o.x + o.w);
  const holes: Hole[] = [];
  for (let n = Math.floor(rnd() * 3); n > 0; n--) {
    const [lo, hi] = areas[Math.floor(rnd() * areas.length)];
    const xs = Array.from({ length: Math.max(0, Math.floor((hi - HOLE_W - lo) / 8) + 1) }, (_, i) => lo + i * 8).filter(
      free
    );
    const from = xs[Math.floor(rnd() * xs.length)];
    const far = xs.filter(x => Math.abs(x - from) >= 200);
    const to = far[Math.floor(rnd() * far.length)];
    if (from === undefined || to === undefined) continue;
    holes.push({ from: { x: from, y: GROUND }, to: { x: to, y: GROUND } });
    keepOut.push({ x: from - 60, y: 0, w: HOLE_W + 120, h: 0 }, { x: to - 60, y: 0, w: HOLE_W + 120, h: 0 });
  }
  return holes;
}

export const toDef = ({ platforms, slimes, ...l }: Level) => ({ ...l, platforms: platforms.slice(1), slimeXs: slimes });

export function generateLevel(seed: number): Level {
  const rnd = rng(seed);
  const dx = Math.round((SHIFT.min + rnd() * (SHIFT.max - SHIFT.min)) / 8) * 8;
  const finale = finaleAt(dx, randomPuzzle(rnd));
  const zone = ZONE.from + dx;
  const gate = finale.puzzle.gateX;
  const platforms: Platform[] = [groundPlatform()];
  const gems: Level['gems'] = [];
  const slimes: Level['slimes'] = [];
  climb(rnd, 200 + rnd() * 100, zone - 240, platforms, gems);
  climb(rnd, gate + 140, LEVEL_W - 380, platforms, gems);
  patrol(rnd, 450, zone - 60, slimes);
  patrol(rnd, gate + 200, LEVEL_W - 180, slimes);
  const front = [150, zone - 20] as const;
  const behind = [gate + 40, LEVEL_W - 10] as const;
  const keyBehind = rnd() < 0.5;
  const [portalArea, keyArea] = keyBehind ? [rnd() < 0.5 ? front : behind, behind] : [behind, front];
  const portal = spotIn(rnd, platforms, ...portalArea, PORTAL_W, PORTAL_H, []);
  const door = { x: portal.x, y: portal.y - PORTAL_H, w: PORTAL_W, h: PORTAL_H };
  const spot = spotIn(rnd, platforms, ...keyArea, 20, 40, [door]);
  const key = { x: spot.x, y: spot.y - 40 };
  const clear = gems.filter(g => Math.abs(g.x - key.x) > 40 || Math.abs(g.y - key.y) > 40);
  const starts = platforms.slice(1).filter((p, i, ps) => i === 0 || p.x - ps[i - 1].x - ps[i - 1].w > 200);
  const low = platforms.slice(1).filter(p => p.y + p.h > GROUND - 50);
  const keepOut = [
    ...starts.map(p => ({ x: p.x - 140, y: 0, w: 160, h: 0 })),
    ...low.map(p => ({ x: p.x - 60, y: 0, w: p.w + 120, h: 0 })),
    { x: key.x - 60, y: 0, w: 140, h: 0 },
    { x: portal.x - 60, y: 0, w: PORTAL_W + 120, h: 0 },
  ];
  const holes = randomHoles(
    rnd,
    [front.map((x, i) => (i ? x - 60 : 500)) as [number, number], [gate + 80, LEVEL_W - 90]],
    keepOut
  );
  return { platforms, gems: clear, slimes, ...finale, key, portalX: portal.x, portalY: portal.y, holes };
}
