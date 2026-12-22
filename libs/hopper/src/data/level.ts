import type { Hole, Pit, Platform, PlatformKind, Puzzle } from './types';

export const GROUND = 1050;
export const LEVEL_W = 4800;
export const LEVEL_H = 1080;
export const BLOCK = 32;
const MIN_TOP = 80;
const MAX_RISE = 80;
const MAX_DROP = 100;
const MAX_GAP = 110;
const CLIMB_PEAK = 400;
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
const TOTAL_WEIGHT = KINDS.reduce((sum, kind) => sum + kind.weight, 0);

function pickKind(roll: number) {
  let remaining = roll * TOTAL_WEIGHT;
  return KINDS.find(kind => (remaining -= kind.weight) < 0) ?? KINDS[0];
}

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
}

export function seededRandom(seed: number) {
  let seedState = seed >>> 0;
  return () => {
    seedState = (seedState + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(seedState ^ (seedState >>> 15), 1 | seedState);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export const isFloor = (platform: Platform) => platform.kind === 'ground' && platform.y === GROUND;
export const groundPieces = (pits: readonly Pit[] = []): Platform[] => {
  const edges = [
    0,
    ...[...pits].sort((first, second) => first.x - second.x).flatMap(pit => [pit.x, pit.x + pit.w]),
    LEVEL_W,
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
      Pick<Level, 'key' | 'portalX' | 'portalY' | 'puzzle' | 'holes' | 'pits'>
    >
): Level => ({
  platforms: [...groundPieces(level.pits), ...level.platforms.map(platform => ({ ...platform }))],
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

export const ZONE_W = 900;
const ZONE = { from: PUZZLE.gate.x - ZONE_W, to: PUZZLE.gate.x - 4 };
const CUBE = PUZZLE.cubes[0].w;
const PLATE = PUZZLE.plates[0].w;
const PLATE_H = PUZZLE.plates[0].h;
const SHELF_STAND = 30;
const RUN_UP = 80;
const SHIFT = { min: -1400, max: LEVEL_W - 3600 };
export const PUZZLE_GAP = 90;
const MIN_GAP = PUZZLE_GAP;
const HEADROOM = 60;
export const PIT_W = { min: 96, max: 136 };
const MARGIN = 160;
const SPAWN_CLEAR = 400;

type Spot = { x: number; y: number; w: number; h: number };
const hit = (first: Spot, second: Spot) =>
  first.x < second.x + second.w &&
  second.x < first.x + first.w &&
  first.y < second.y + second.h &&
  second.y < first.y + first.h;
const acrossX = (first: { x: number; w: number }, second: { x: number; w: number }) =>
  first.x < second.x + second.w && second.x < first.x + first.w;
const grid = (from: number, to: number) =>
  Array.from({ length: Math.max(0, Math.floor((to - from) / 8) + 1) }, (_, i) => from + i * 8);
const pickOf =
  (random: () => number) =>
  <T>(items: T[]) =>
    items[Math.floor(random() * items.length)];

function randomPuzzle(random: () => number): { puzzle: Puzzle; pedestal?: Platform } {
  const pick = pickOf(random);
  for (;;) {
    const shelfX = pick(grid(ZONE.from + SHELF_STAND + CUBE, ZONE.to - PUZZLE.shelf.w));
    const taken = [{ x: shelfX - SHELF_STAND - CUBE, w: SHELF_STAND + CUBE + PUZZLE.shelf.w }];
    const free = (w: number) => (x: number) =>
      taken.every(used => x + w + MIN_GAP <= used.x || x >= used.x + used.w + MIN_GAP);
    const raised = random() < 0.5;
    const before = raised ? RUN_UP + 40 : SHELF_STAND;
    const after = raised ? 24 : 0;
    const plate = pick(
      grid(ZONE.from + before, ZONE.to - PLATE - after).filter(x => free(before + PLATE + after)(x - before))
    );
    if (plate === undefined) continue;
    taken.push({ x: plate - before, w: before + PLATE + after });
    const rise = 48 + Math.floor(random() * 7) * 8;
    const pedestal = raised
      ? { x: plate - 40, y: GROUND - rise, w: 40 + PLATE + after, h: rise, kind: 'ground' as const }
      : undefined;
    const cubes = PUZZLE.cubes.map(() => {
      const x = pick(grid(ZONE.from, ZONE.to - CUBE).filter(free(CUBE)));
      if (x !== undefined) taken.push({ x, w: CUBE });
      return { x, y: GROUND - CUBE };
    });
    if (cubes.every(cube => cube.x !== undefined))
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

function climb(random: () => number, from: number, to: number, platforms: Platform[], gems: Level['gems']) {
  let x = from;
  let prevTop = GROUND;
  const peak = CLIMB_PEAK * (0.8 + random() * 0.6);
  const humps = 1 + Math.floor(random() * 3);
  while (x < to) {
    const walkway = random() < 0.15 && x + 20 * BLOCK < to;
    const kindInfo = walkway ? KINDS[3] : pickKind(random());
    const blocks = walkway ? [10, 20] : kindInfo.blocks;
    const w = (blocks[0] + Math.floor(random() * (blocks[1] - blocks[0] + 1))) * BLOCK;
    const wave = Math.abs(Math.sin((Math.PI * humps * (x - from)) / (to - from)));
    const wanted = GROUND - 90 - peak * wave + (random() - 0.5) * 2 * WANDER;
    const step = Math.min(MAX_DROP, Math.max(-MAX_RISE, wanted - prevTop));
    const top = Math.round(Math.min(GROUND - 90, Math.max(MIN_TOP, prevTop + step)));
    platforms.push({ x: Math.round(x), y: top, w, h: kindInfo.h, kind: kindInfo.kind });
    if (random() < 0.5) gems.push({ x: Math.round(x + w / 2 - 8), y: top - 30 });
    x += w + 50 + random() * (MAX_GAP - 50);
    prevTop = top;
  }
}

function floorFeatures(
  random: () => number,
  areas: (readonly [number, number])[],
  blocked: { x: number; w: number }[]
) {
  const pits: Pit[] = [];
  const blocks: Platform[] = [];
  for (const [lo, hi] of areas)
    for (let x = lo + MARGIN + random() * 200; x < hi - MARGIN; ) {
      const pit = random() < 0.5;
      const w = pit
        ? PIT_W.min + Math.floor(random() * ((PIT_W.max - PIT_W.min) / 8 + 1)) * 8
        : (5 + Math.floor(random() * 10)) * BLOCK;
      const span = { x: x - MARGIN, w: w + 2 * MARGIN };
      if (x + w > hi - MARGIN || blocked.some(blocker => acrossX(span, blocker))) {
        x += 40;
        continue;
      }
      const rise = 40 + Math.floor(random() * 8) * 8;
      if (pit) pits.push({ x: Math.round(x), w });
      else blocks.push({ x: Math.round(x), y: GROUND - rise, w, h: rise, kind: 'ground' });
      x += w + 2 * MARGIN + random() * 300;
    }
  return { pits, blocks };
}

function patrol(random: () => number, from: number, to: number, slimes: Level['slimes'], fits: (x: number) => boolean) {
  for (let slimeX = from + random() * 100; slimeX < to; slimeX += 160 + random() * 140)
    if (fits(Math.round(slimeX))) slimes.push({ x: Math.round(slimeX), y: GROUND - SLIME_H });
}

function spotIn(
  random: () => number,
  solid: Platform[],
  floor: Platform[],
  [from, to]: readonly [number, number],
  [w, h]: readonly [number, number],
  avoid: Spot[]
) {
  const fits = (x: number, y: number) =>
    ![...solid, ...avoid].some(obstacle =>
      hit({ x: x - 24, y: y - h - HEADROOM, w: w + 48, h: h + HEADROOM }, obstacle)
    );
  const raised = solid
    .filter(
      platform => !MOVERS[platform.kind] && platform.w >= w && platform.x >= from && platform.x + platform.w <= to
    )
    .map(platform => ({ x: Math.round(platform.x + random() * (platform.w - w)), y: platform.y }))
    .filter(spot => fits(spot.x, spot.y));
  const ground = grid(from, to - w)
    .filter(x => floor.some(platform => platform.x <= x && x + w <= platform.x + platform.w))
    .map(x => ({ x, y: GROUND }))
    .filter(spot => fits(spot.x, spot.y));
  const list = random() < 0.5 && raised.length ? raised : ground;
  const anySpot = [...raised, ...ground];
  if (!anySpot.length && solid.length) return spotIn(random, [], floor, [from, to], [w, h], avoid);
  return list.length ? list[Math.floor(random() * list.length)] : anySpot[0];
}

function fetchSpots(random: () => number, solid: Platform[], before: number) {
  return solid
    .filter(platform => platform.x + platform.w < before && platform.w >= CUBE + 64 && platform.kind !== 'ledge')
    .map(platform => ({ x: Math.round(platform.x + 32 + random() * (platform.w - CUBE - 64)), y: platform.y - CUBE }))
    .filter(
      spot => !solid.some(platform => hit({ x: spot.x, y: spot.y - HEADROOM, w: CUBE, h: CUBE + HEADROOM }, platform))
    );
}

function randomHoles(
  random: () => number,
  areas: (readonly [number, number])[],
  keepOut: { x: number; w: number }[],
  floor: Platform[],
  raised: Platform[]
) {
  const pick = pickOf(random);
  const free = (x: number) => !keepOut.some(zone => acrossX({ x, w: HOLE_W }, zone));
  const holes: Hole[] = [];
  for (let holesLeft = Math.floor(random() * 3); holesLeft > 0; holesLeft--) {
    const [lo, hi] = pick(areas);
    const ground = grid(lo, hi - HOLE_W)
      .filter(x => floor.some(platform => platform.x <= x && x + HOLE_W <= platform.x + platform.w))
      .map(x => ({ x, y: GROUND }));
    const tops = raised
      .filter(
        platform =>
          !MOVERS[platform.kind] && platform.w >= HOLE_W + 80 && platform.x >= lo && platform.x + platform.w <= hi
      )
      .map(platform => ({ x: Math.round(platform.x + (platform.w - HOLE_W) / 2), y: platform.y }));
    const mouths = [...ground, ...tops].filter(mouth => free(mouth.x));
    const up = mouths.filter(mouth => mouth.y !== GROUND);
    const from = pick(random() < 0.5 && up.length ? up : mouths);
    const to = from && pick(mouths.filter(mouth => Math.abs(mouth.x - from.x) >= 200));
    if (!from || !to) continue;
    holes.push({ from, to });
    keepOut.push({ x: from.x - 60, w: HOLE_W + 120 }, { x: to.x - 60, w: HOLE_W + 120 });
  }
  return holes;
}

export const toDef = ({ platforms, slimes, ...l }: Level) => ({
  ...l,
  platforms: platforms.filter(platform => !isFloor(platform)),
  slimeXs: slimes,
});

export function generateLevel(seed: number): Level {
  const random = seededRandom(seed);
  const dx = Math.round((SHIFT.min + random() * (SHIFT.max - SHIFT.min)) / 8) * 8;
  const { puzzle, pedestal } = randomPuzzle(random);
  const finale = finaleAt(dx, puzzle);
  const zone = ZONE.from + dx;
  const gate = finale.puzzle.gateX;
  const solid: Platform[] = [];
  const gems: Level['gems'] = [];
  climb(random, 200 + random() * 100, zone - 240, solid, gems);
  climb(random, gate + 140, LEVEL_W - 380, solid, gems);
  const starts = solid.filter(
    (platform, i, platforms) => i === 0 || platform.x - platforms[i - 1].x - platforms[i - 1].w > 200
  );
  const front = [150, zone - 20] as const;
  const behind = [gate + 40, LEVEL_W - 10] as const;
  const { pits, blocks } = floorFeatures(
    random,
    [
      [SPAWN_CLEAR, zone - 40],
      [gate + 60, LEVEL_W],
    ],
    [
      ...starts.map(platform => ({ x: platform.x - 140, w: 160 })),
      ...solid
        .filter(platform => platform.y + platform.h > GROUND - 230)
        .map(platform => ({ x: platform.x - 40, w: platform.w + 80 })),
    ]
  );
  if (pedestal) solid.push({ ...pedestal, x: pedestal.x + dx });
  solid.push(...blocks);
  const floor = groundPieces(pits);
  const standsOnFloor = (x: number, w: number) =>
    floor.some(platform => platform.x <= x && x + w <= platform.x + platform.w) &&
    !blocks.some(platform => acrossX({ x, w }, platform));
  const pick = pickOf(random);
  const spare = fetchSpots(random, solid, zone - 40);
  const cubes = finale.puzzle.cubes.map(defaultSpot => {
    const away = random() < 0.4 ? pick(spare) : undefined;
    if (away) spare.splice(spare.indexOf(away), 1);
    return away ?? defaultSpot;
  });
  const boxes = cubes.map(spot => ({ ...spot, w: CUBE, h: CUBE }));
  const slimes: Level['slimes'] = [];
  const slimeFits = (x: number) => standsOnFloor(x - 20, 64);
  patrol(random, 450, zone - 60, slimes, slimeFits);
  patrol(random, gate + 200, LEVEL_W - 180, slimes, slimeFits);
  for (const solidPlatform of solid)
    if (solidPlatform.w >= 256 && solidPlatform.kind !== 'ground')
      slimes.push({ x: Math.round(solidPlatform.x + solidPlatform.w / 2), y: solidPlatform.y - SLIME_H });
  const keyBehind = random() < 0.5;
  const [portalArea, keyArea] = keyBehind ? [random() < 0.5 ? front : behind, behind] : [behind, front];
  const portal = spotIn(random, solid, floor, portalArea, [PORTAL_W, PORTAL_H], boxes);
  const door = { x: portal.x, y: portal.y - PORTAL_H, w: PORTAL_W, h: PORTAL_H };
  const spot = spotIn(random, solid, floor, keyArea, [20, 40], [door, ...boxes]);
  const key = { x: spot.x, y: spot.y - 40 };
  const near = (gem: { x: number; y: number }, box: Spot) => hit({ x: gem.x - 12, y: gem.y - 12, w: 40, h: 40 }, box);
  const clear = gems.filter(gem => !near(gem, { ...key, w: 20, h: 20 }) && !boxes.some(box => near(gem, box)));
  const keepOut = [
    ...starts.map(platform => ({ x: platform.x - 140, w: 160 })),
    ...solid
      .filter(platform => platform.y + platform.h > GROUND - 50)
      .map(platform => ({ x: platform.x - 60, w: platform.w + 120 })),
    ...pits.map(pit => ({ x: pit.x - 60, w: pit.w + 120 })),
    ...boxes.map(box => ({ x: box.x - 40, w: CUBE + 80 })),
    { x: key.x - 60, w: 140 },
    { x: portal.x - 60, w: PORTAL_W + 120 },
  ];
  const holes = randomHoles(
    random,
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
