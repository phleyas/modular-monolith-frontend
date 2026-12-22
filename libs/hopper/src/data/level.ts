import type { Hole, Pit, Platform, PlatformKind, Puzzle } from './types';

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
  pits?: Pit[];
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

export const isFloor = (p: Platform) => p.kind === 'ground' && p.y === GROUND;
export const groundPieces = (pits: readonly Pit[] = []): Platform[] => {
  const edges = [0, ...[...pits].sort((a, b) => a.x - b.x).flatMap(p => [p.x, p.x + p.w]), LEVEL_W];
  return edges
    .filter((_, i) => i % 2 === 0)
    .map((x, i) => ({ x, y: GROUND, w: edges[i * 2 + 1] - x, h: 30, kind: 'ground' as const }))
    .filter(p => p.w > 0);
};

export const SLIME_H = 24;
export const slimePoint = (s: number | { x: number; y: number }) =>
  typeof s === 'number' ? { x: s, y: GROUND - SLIME_H } : { ...s };

export const customLevel = (
  d: Pick<Level, 'platforms' | 'gems'> & { slimeXs: (number | { x: number; y: number })[] } & Partial<
      Pick<Level, 'key' | 'portalX' | 'portalY' | 'puzzle' | 'holes' | 'pits'>
    >
): Level => ({
  platforms: [...groundPieces(d.pits), ...d.platforms.map(p => ({ ...p }))],
  gems: d.gems.map(g => ({ ...g })),
  slimes: d.slimeXs.map(slimePoint),
  key: { ...(d.key ?? PUZZLE.key) },
  portalX: d.portalX ?? PORTAL_X,
  portalY: d.portalY ?? GROUND,
  puzzle: structuredClone(d.puzzle ?? DEFAULT_PUZZLE),
  holes: structuredClone(d.holes ?? []),
  pits: structuredClone(d.pits ?? []),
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
    ...(pz.plateY === undefined ? {} : { plateY: pz.plateY }),
    gateX: pz.gateX + dx,
  },
});

export const ZONE_W = 900;
const ZONE = { from: PUZZLE.gate.x - ZONE_W, to: PUZZLE.gate.x - 4 };
const CUBE = PUZZLE.cubes[0].w;
const PLATE = PUZZLE.plates[0].w;
const PLATE_H = PUZZLE.plates[0].h;
const STAND = 30;
const RUN_UP = 80;
const SHIFT = { min: -1400, max: LEVEL_W - 3600 };
export const PUZZLE_GAP = 90;
const GAP = PUZZLE_GAP;
const HEADROOM = 60;
export const PIT_W = { min: 96, max: 136 };
const MARGIN = 160;
const SPAWN_CLEAR = 400;

type Spot = { x: number; y: number; w: number; h: number };
const hit = (a: Spot, b: Spot) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const acrossX = (a: { x: number; w: number }, b: { x: number; w: number }) => a.x < b.x + b.w && b.x < a.x + a.w;
const grid = (lo: number, hi: number) =>
  Array.from({ length: Math.max(0, Math.floor((hi - lo) / 8) + 1) }, (_, i) => lo + i * 8);
const pickOf =
  (rnd: () => number) =>
  <T>(xs: T[]) =>
    xs[Math.floor(rnd() * xs.length)];

function randomPuzzle(rnd: () => number): { puzzle: Puzzle; pedestal?: Platform } {
  const pick = pickOf(rnd);
  for (;;) {
    const shelfX = pick(grid(ZONE.from + STAND + CUBE, ZONE.to - PUZZLE.shelf.w));
    const taken = [{ x: shelfX - STAND - CUBE, w: STAND + CUBE + PUZZLE.shelf.w }];
    const free = (w: number) => (x: number) => taken.every(t => x + w + GAP <= t.x || x >= t.x + t.w + GAP);
    const raised = rnd() < 0.5;
    const before = raised ? RUN_UP + 40 : STAND;
    const after = raised ? 24 : 0;
    const plate = pick(
      grid(ZONE.from + before, ZONE.to - PLATE - after).filter(x => free(before + PLATE + after)(x - before))
    );
    if (plate === undefined) continue;
    taken.push({ x: plate - before, w: before + PLATE + after });
    const rise = 48 + Math.floor(rnd() * 7) * 8;
    const pedestal = raised
      ? { x: plate - 40, y: GROUND - rise, w: 40 + PLATE + after, h: rise, kind: 'ground' as const }
      : undefined;
    const cubes = PUZZLE.cubes.map(() => {
      const x = pick(grid(ZONE.from, ZONE.to - CUBE).filter(free(CUBE)));
      if (x !== undefined) taken.push({ x, w: CUBE });
      return { x, y: GROUND - CUBE };
    });
    if (cubes.every(c => c.x !== undefined))
      return {
        puzzle: {
          cubes,
          shelf: { x: shelfX, y: SHELF_Y },
          plateX: [plate, shelfX + pick(grid(28, 48))],
          ...(pedestal ? { plateY: pedestal.y - PLATE_H } : {}),
          gateX: PUZZLE.gate.x,
        },
        pedestal,
      };
  }
}

function climb(rnd: () => number, from: number, to: number, platforms: Platform[], gems: Level['gems']) {
  let x = from;
  let prevTop = GROUND;
  const peak = PEAK * (0.8 + rnd() * 0.6);
  const humps = 1 + Math.floor(rnd() * 3);
  while (x < to) {
    const walkway = rnd() < 0.15 && x + 20 * BLOCK < to;
    const k = walkway ? KINDS[3] : pickKind(rnd());
    const blocks = walkway ? [10, 20] : k.blocks;
    const w = (blocks[0] + Math.floor(rnd() * (blocks[1] - blocks[0] + 1))) * BLOCK;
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

function floorFeatures(rnd: () => number, areas: (readonly [number, number])[], blocked: { x: number; w: number }[]) {
  const pits: Pit[] = [];
  const blocks: Platform[] = [];
  for (const [lo, hi] of areas)
    for (let x = lo + MARGIN + rnd() * 200; x < hi - MARGIN; ) {
      const pit = rnd() < 0.5;
      const w = pit
        ? PIT_W.min + Math.floor(rnd() * ((PIT_W.max - PIT_W.min) / 8 + 1)) * 8
        : (5 + Math.floor(rnd() * 10)) * BLOCK;
      const span = { x: x - MARGIN, w: w + 2 * MARGIN };
      if (x + w > hi - MARGIN || blocked.some(b => acrossX(span, b))) {
        x += 40;
        continue;
      }
      const rise = 40 + Math.floor(rnd() * 8) * 8;
      if (pit) pits.push({ x: Math.round(x), w });
      else blocks.push({ x: Math.round(x), y: GROUND - rise, w, h: rise, kind: 'ground' });
      x += w + 2 * MARGIN + rnd() * 300;
    }
  return { pits, blocks };
}

function patrol(rnd: () => number, from: number, to: number, slimes: Level['slimes'], fits: (x: number) => boolean) {
  for (let sx = from + rnd() * 100; sx < to; sx += 160 + rnd() * 140)
    if (fits(Math.round(sx))) slimes.push({ x: Math.round(sx), y: GROUND - SLIME_H });
}

function spotIn(
  rnd: () => number,
  solid: Platform[],
  floor: Platform[],
  [from, to]: readonly [number, number],
  [w, h]: readonly [number, number],
  avoid: Spot[]
) {
  const fits = (x: number, y: number) =>
    ![...solid, ...avoid].some(o => hit({ x: x - 24, y: y - h - HEADROOM, w: w + 48, h: h + HEADROOM }, o));
  const raised = solid
    .filter(p => p.w >= w && p.x >= from && p.x + p.w <= to)
    .map(p => ({ x: Math.round(p.x + rnd() * (p.w - w)), y: p.y }))
    .filter(s => fits(s.x, s.y));
  const ground = grid(from, to - w)
    .filter(x => floor.some(p => p.x <= x && x + w <= p.x + p.w))
    .map(x => ({ x, y: GROUND }))
    .filter(s => fits(s.x, s.y));
  const list = rnd() < 0.5 && raised.length ? raised : ground;
  const any = [...raised, ...ground];
  if (!any.length && solid.length) return spotIn(rnd, [], floor, [from, to], [w, h], avoid);
  return list.length ? list[Math.floor(rnd() * list.length)] : any[0];
}

function fetchSpots(rnd: () => number, solid: Platform[], before: number) {
  return solid
    .filter(p => p.x + p.w < before && p.w >= CUBE + 64 && p.kind !== 'ledge')
    .map(p => ({ x: Math.round(p.x + 32 + rnd() * (p.w - CUBE - 64)), y: p.y - CUBE }))
    .filter(c => !solid.some(o => hit({ x: c.x, y: c.y - HEADROOM, w: CUBE, h: CUBE + HEADROOM }, o)));
}

function randomHoles(
  rnd: () => number,
  areas: (readonly [number, number])[],
  keepOut: { x: number; w: number }[],
  floor: Platform[],
  raised: Platform[]
) {
  const pick = pickOf(rnd);
  const free = (x: number) => !keepOut.some(o => acrossX({ x, w: HOLE_W }, o));
  const holes: Hole[] = [];
  for (let n = Math.floor(rnd() * 3); n > 0; n--) {
    const [lo, hi] = pick(areas);
    const ground = grid(lo, hi - HOLE_W)
      .filter(x => floor.some(p => p.x <= x && x + HOLE_W <= p.x + p.w))
      .map(x => ({ x, y: GROUND }));
    const tops = raised
      .filter(p => p.w >= HOLE_W + 80 && p.x >= lo && p.x + p.w <= hi)
      .map(p => ({ x: Math.round(p.x + (p.w - HOLE_W) / 2), y: p.y }));
    const mouths = [...ground, ...tops].filter(m => free(m.x));
    const up = mouths.filter(m => m.y !== GROUND);
    const from = pick(rnd() < 0.5 && up.length ? up : mouths);
    const to = from && pick(mouths.filter(m => Math.abs(m.x - from.x) >= 200));
    if (!from || !to) continue;
    holes.push({ from, to });
    keepOut.push({ x: from.x - 60, w: HOLE_W + 120 }, { x: to.x - 60, w: HOLE_W + 120 });
  }
  return holes;
}

export const toDef = ({ platforms, slimes, ...l }: Level) => ({
  ...l,
  platforms: platforms.filter(p => !isFloor(p)),
  slimeXs: slimes,
});

export function generateLevel(seed: number): Level {
  const rnd = rng(seed);
  const dx = Math.round((SHIFT.min + rnd() * (SHIFT.max - SHIFT.min)) / 8) * 8;
  const { puzzle, pedestal } = randomPuzzle(rnd);
  const finale = finaleAt(dx, puzzle);
  const zone = ZONE.from + dx;
  const gate = finale.puzzle.gateX;
  const solid: Platform[] = [];
  const gems: Level['gems'] = [];
  climb(rnd, 200 + rnd() * 100, zone - 240, solid, gems);
  climb(rnd, gate + 140, LEVEL_W - 380, solid, gems);
  const starts = solid.filter((p, i, ps) => i === 0 || p.x - ps[i - 1].x - ps[i - 1].w > 200);
  const front = [150, zone - 20] as const;
  const behind = [gate + 40, LEVEL_W - 10] as const;
  const { pits, blocks } = floorFeatures(
    rnd,
    [
      [SPAWN_CLEAR, zone - 40],
      [gate + 60, LEVEL_W],
    ],
    [
      ...starts.map(p => ({ x: p.x - 140, w: 160 })),
      ...solid.filter(p => p.y + p.h > GROUND - 230).map(p => ({ x: p.x - 40, w: p.w + 80 })),
    ]
  );
  if (pedestal) solid.push({ ...pedestal, x: pedestal.x + dx });
  solid.push(...blocks);
  const floor = groundPieces(pits);
  const standsOnFloor = (x: number, w: number) =>
    floor.some(p => p.x <= x && x + w <= p.x + p.w) && !blocks.some(b => acrossX({ x, w }, b));
  const pick = pickOf(rnd);
  const spare = fetchSpots(rnd, solid, zone - 40);
  const cubes = finale.puzzle.cubes.map(c => {
    const away = rnd() < 0.4 ? pick(spare) : undefined;
    if (away) spare.splice(spare.indexOf(away), 1);
    return away ?? c;
  });
  const boxes = cubes.map(c => ({ ...c, w: CUBE, h: CUBE }));
  const slimes: Level['slimes'] = [];
  const slimeFits = (x: number) => standsOnFloor(x - 20, 64);
  patrol(rnd, 450, zone - 60, slimes, slimeFits);
  patrol(rnd, gate + 200, LEVEL_W - 180, slimes, slimeFits);
  for (const p of solid)
    if (p.w >= 256 && p.kind !== 'ground') slimes.push({ x: Math.round(p.x + p.w / 2), y: p.y - SLIME_H });
  const keyBehind = rnd() < 0.5;
  const [portalArea, keyArea] = keyBehind ? [rnd() < 0.5 ? front : behind, behind] : [behind, front];
  const portal = spotIn(rnd, solid, floor, portalArea, [PORTAL_W, PORTAL_H], boxes);
  const door = { x: portal.x, y: portal.y - PORTAL_H, w: PORTAL_W, h: PORTAL_H };
  const spot = spotIn(rnd, solid, floor, keyArea, [20, 40], [door, ...boxes]);
  const key = { x: spot.x, y: spot.y - 40 };
  const near = (g: { x: number; y: number }, b: Spot) => hit({ x: g.x - 12, y: g.y - 12, w: 40, h: 40 }, b);
  const clear = gems.filter(g => !near(g, { ...key, w: 20, h: 20 }) && !boxes.some(b => near(g, b)));
  const keepOut = [
    ...starts.map(p => ({ x: p.x - 140, w: 160 })),
    ...solid.filter(p => p.y + p.h > GROUND - 50).map(p => ({ x: p.x - 60, w: p.w + 120 })),
    ...pits.map(p => ({ x: p.x - 60, w: p.w + 120 })),
    ...boxes.map(b => ({ x: b.x - 40, w: CUBE + 80 })),
    { x: key.x - 60, w: 140 },
    { x: portal.x - 60, w: PORTAL_W + 120 },
  ];
  const holes = randomHoles(
    rnd,
    [
      [500, zone - 80],
      [gate + 80, LEVEL_W - 90],
    ],
    keepOut,
    floor,
    solid
  );
  return {
    platforms: [...floor, ...solid],
    gems: clear,
    slimes,
    ...finale,
    puzzle: { ...finale.puzzle, cubes },
    key,
    portalX: portal.x,
    portalY: portal.y,
    holes,
    pits,
  };
}
