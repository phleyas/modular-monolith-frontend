import { GROUND, LEVEL_W as OPEN_W } from './constants';
import type { Hole, Pit, PitKind, Platform, Puzzle, Realm } from './types';
import {
  BLOCK,
  DRIFT,
  finaleAt,
  groundPieces,
  HOLE_W,
  KINDS,
  type Level,
  PUZZLE,
  SHELF_Y,
  SLIME_H,
  PORTAL_H,
  PORTAL_W,
  MOVERS,
} from './level';
import {
  BAND,
  CAVE_TOP,
  carve,
  type Cave,
  cavePlatforms,
  CELL,
  type Cell,
  floorOf,
  pathTo,
  reachable,
  rowTop,
  ROWS,
  SPUR,
} from './cave';

const MIN_TOP = 80;
const MAX_RISE = 80;
const MAX_DROP = 100;
const MAX_GAP = 110;
const CLIMB_PEAK = 400;
const WANDER = 90;
const COLS = 75;
export const RANDOM_SIZE = { w: COLS * CELL.w, top: CAVE_TOP };
const LEVEL_W = RANDOM_SIZE.w;
const colOf = (x: number) => Math.floor(x / CELL.w);
// the cell whose floor is at y
const cellAt = (x: number, y: number): Cell => [colOf(x), Math.round((y - CAVE_TOP) / CELL.h) - 1];
export function seededRandom(seed: number) {
  let seedState = seed >>> 0;
  return () => {
    seedState = (seedState + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(seedState ^ (seedState >>> 15), 1 | seedState);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
export const ZONE_W = 900;
const ZONE = { from: PUZZLE.gate.x - ZONE_W, to: PUZZLE.gate.x - 4 };
const CUBE = PUZZLE.cubes[0].w;
const PLATE = PUZZLE.plates[0].w;
const PLATE_H = PUZZLE.plates[0].h;
const SHELF_STAND = 30;
const RUN_UP = 80;
const SHIFT = { min: -1400, max: LEVEL_W - 3600 };
const OPEN_SHIFT = { min: -1400, max: OPEN_W - 3600 };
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

// caves hold only water; in the open every other pit is water, so a level with two pits has both kinds
const caveKind = (): PitKind => 'water';
const openKind = (i: number): PitKind => (i % 2 ? 'water' : 'void');

function floorFeatures(
  random: () => number,
  areas: (readonly [number, number])[],
  blocked: { x: number; w: number }[],
  pitKind: (i: number) => PitKind
) {
  const pits: Pit[] = [];
  const blocks: Platform[] = [];
  for (const [lo, hi] of areas)
    for (let x = lo + MARGIN + random() * 200; x < hi - MARGIN;) {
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
      if (pit) pits.push({ x: Math.round(x), w, kind: pitKind(pits.length) });
      else blocks.push({ x: Math.round(x), y: GROUND - rise, w, h: rise, kind: 'ground' });
      x += w + 2 * MARGIN + random() * 300;
    }
  return { pits, blocks };
}

function patrol(random: () => number, from: number, to: number, slimes: Level['slimes'], fits: (x: number) => boolean) {
  for (let slimeX = from + random() * 300; slimeX < to; slimeX += 450 + random() * 450)
    if (fits(Math.round(slimeX))) slimes.push({ x: Math.round(slimeX), y: GROUND - SLIME_H });
}

function climb(random: () => number, from: number, to: number, platforms: Platform[]) {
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
    x += w + 50 + random() * (MAX_GAP - 50);
    prevTop = top;
  }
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
  raised: Platform[],
  [least, most] = [0, 2]
) {
  const pick = pickOf(random);
  const free = (x: number) => !keepOut.some(zone => acrossX({ x, w: HOLE_W }, zone));
  const holes: Hole[] = [];
  const wanted = least + Math.floor(random() * (most - least + 1));
  // a pick with no room for its far end is tried again elsewhere, a few times
  for (let tries = 0; holes.length < wanted && tries < wanted * 16; tries++) {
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

// gems along the way to the key gem (the gate opens on the way), up the faces it climbs, never in side passages
function trailTo(random: () => number, open: Cave, keyCell: Cell) {
  const path = pathTo(open, [0, ROWS], keyCell);
  return path.slice(0, -1).flatMap(([c, r], i) => {
    const [n, t] = path[i + 1];
    const onStrip = r === ROWS;
    const chance = onStrip ? 0.3 : 0.65;
    const standing = random() < chance ? floorGems(random, c * CELL.w, CELL.w, floorOf(r)) : [];
    if (t >= r - Number(onStrip)) return standing;
    // climbing: some rows of the face, at any height, just off the rock where the body passes
    const x = n > c ? (c + 1) * CELL.w - 20 : c * CELL.w + 4;
    const rows = Array.from({ length: Math.min(r, ROWS - 1) - t }, (_, k) => t + 1 + k).filter(() => random() < 0.5);
    return [...standing, ...rows.map(k => ({ x, y: Math.round(rowTop(k) + 8 + random() * (CELL.h - 40)) }))];
  });
}

// on route ledges at least two cells wide, so a slime has room to patrol; never right at a goal,
// and the way up to the portal gets one if the strip gave it none, on any floor along it if it has no such ledge
function caveSlimes(random: () => number, open: Cave, paths: Cell[][], goals: Cell[], portalGuarded: boolean) {
  const ledge = (c: number, r: number) => open[c]?.[r] && !open[c][r + 1];
  const awayFromGoals = ([c, r]: Cell) => !goals.some(([gc, gr]) => gr === r && gc === c);
  const spots = (path: Cell[]) =>
    path
      .filter(([c, r]) => r < ROWS && ledge(c, r) && (ledge(c - 1, r) || ledge(c + 1, r)))
      .filter(([c, r]) => !goals.some(([gc, gr]) => gr === r && Math.abs(gc - c) <= 1));
  const chosen = new Map<number, Cell>();
  for (const [i, path] of paths.entries()) {
    const list = spots(path);
    const picked = list.filter(() => random() < 0.12);
    const anyFloor = path.filter(
      ([c, r]) => (r === ROWS ? c * CELL.w >= SPAWN_CLEAR : ledge(c, r)) && awayFromGoals([c, r])
    );
    const fallback = list.length ? list : anyFloor;
    if (i === 1 && !portalGuarded && !picked.length && fallback.length)
      picked.push(fallback[Math.floor(random() * fallback.length)]);
    for (const cell of picked) chosen.set(cell[0] * 100 + cell[1], cell);
  }
  return [...chosen.values()].map(([c, r]) => ({
    x: Math.round(c * CELL.w + 20 + random() * (CELL.w - 64)),
    y: floorOf(r) - SLIME_H,
  }));
}

const TOTAL_WEIGHT = KINDS.reduce((sum, kind) => sum + kind.weight, 0);
const pickKind = (roll: number) => {
  let remaining = roll * TOTAL_WEIGHT;
  return KINDS.find(kind => (remaining -= kind.weight) < 0) ?? KINDS[0];
};
// far enough from the rock at either end of a hollow that a climber fits past, even when it drifts
const FACE_GAP = 64;
const FLOAT_RISE = 90;

// platforms of every kind in the cave's taller hollows (two rows of air over a rock floor), a jump above the floor
// never through the doorway of the portal or over the key gem
function floaters(random: () => number, open: Cave, avoid: Spot[]) {
  const platforms: Platform[] = [];
  const airUnder = (c: number, r: number) => r + 2 < ROWS && open[c][r] && open[c][r + 1] && !open[c][r + 2];
  for (let r = 1; r < ROWS - 1; r++)
    for (let c = 0; c < open.length; c++) {
      if (!airUnder(c, r)) continue;
      const from = c;
      while (c < open.length && airUnder(c, r)) c++;
      const platform = floater(random, (c - from) * CELL.w, from * CELL.w, rowTop(r + 2));
      if (platform && !avoid.some(box => hit(box, platform))) platforms.push(platform);
    }
  return platforms;
}

// one platform of a random kind in a hollow `span` wide from x `left`, over the floor at `floor`
function floater(random: () => number, span: number, left: number, floor: number): Platform | undefined {
  const kind = pickKind(random());
  const inset = FACE_GAP + (MOVERS[kind.kind] === 'x' ? DRIFT : 0);
  const room = span - 2 * inset;
  const blocks = kind.blocks[0] + Math.floor(random() * (kind.blocks[1] - kind.blocks[0] + 1));
  const w = Math.min(blocks, Math.floor(room / BLOCK)) * BLOCK;
  if (w < BLOCK || random() < 0.35) return undefined;
  const x = Math.round(left + inset + random() * (room - w));
  return { x, y: floor - FLOAT_RISE, w, h: Math.min(kind.h, FLOAT_RISE - 40), kind: kind.kind };
}

const GEM_GAP = 28;
// caves are long winding mazes, so they get more holes to cut through them
const CAVE_HOLES: [number, number] = [2, 4];
export const SPUR_CLEAR = 96;

// one gem or a short row of up to three, on a floor `w` wide from x `left` or floating at jump height over it
function floorGems(random: () => number, left: number, w: number, floor: number) {
  const count = Math.min(1 + Math.floor(random() * random() * 3), 1 + Math.floor(Math.max(0, w - 48) / GEM_GAP));
  const x = left + 16 + random() * Math.max(0, w - 48 - (count - 1) * GEM_GAP);
  const y = floor - (random() < 0.3 ? 70 : 30);
  return Array.from({ length: count }, (_, k) => ({ x: Math.round(x + k * GEM_GAP), y }));
}

// half the random levels are caves to climb through, half the open-air layout without climbing
export const isCave = (seed: number) => seededRandom(~seed)() < 0.5;
// the level after this one: every player who reaches the portal of a level gets the same next one
export const nextSeed = (seed: number) => (Math.imul(seed, 1664525) + 1013904223) >>> 0;
export const generateLevel = (seed: number): Level => levelOf(isCave(seed) ? 'cave' : 'open', seed);
export const levelOf = (realm: Realm, seed: number, arriveX?: number): Level => ({
  ...(realm === 'cave' ? caveLevel(seed, arriveX) : openLevel(seed, arriveX)),
  seed,
});
// the cave under one pit of an open level: always the same one
// where the hero drops in: where they fell, kept inside the pit (the hero is 24 wide)
export const dropX = (fellAtX: number, pitX: number, pitW: number) =>
  Math.min(Math.max(fellAtX, pitX), pitX + pitW - 24);
// how far the hero may land from where they fell: one hero width, for a pit against the rock beside the way out
export const LAND_TOLERANCE = 24;
// how far from where the hero lands the way out may be
const EXIT_NEAR = 200;
const caveSeedAt = (openSeed: number, pitX: number, attempt: number) =>
  (Math.imul(openSeed ^ Math.round(pitX), 2654435761) + 1 + attempt * 7919) >>> 0;
// the first of that pit's cave seeds that has room under the whole pit, so the hero can drop in wherever they fell
// (not in the gate, a water pit or a rock)
export function caveSeed(openSeed: number, pitX: number, pitW: number) {
  const fits = (candidate: number) =>
    [pitX, pitX + pitW / 2 - 12, pitX + pitW - 24].every(landX => {
      const cave = caveLevel(candidate, landX);
      return (
        Math.abs((cave.spawnX ?? Infinity) - landX) <= LAND_TOLERANCE &&
        Math.abs((cave.exitX ?? Infinity) + CELL.w / 2 - landX) <= EXIT_NEAR
      );
    });
  for (let attempt = 0; attempt < 400; attempt++)
    if (fits(caveSeedAt(openSeed, pitX, attempt))) return caveSeedAt(openSeed, pitX, attempt);
  return caveSeedAt(openSeed, pitX, 0);
}
// an open level again, as the hero climbs back out of the pit they fell through
export function openReturn(openSeed: number, pitX: number): Level {
  const level = levelOf('open', openSeed);
  // a pit that only exists because the hero once arrived there is rebuilt the same way
  return level.pits?.some(({ x }) => x === pitX)
    ? { ...level, ...emergeAt(level, pitX) }
    : levelOf('open', openSeed, pitX);
}
// where the hero rises out of the pit at pitX
export function emergeAt({ pits }: { pits?: readonly { x: number; w: number }[] }, pitX: number) {
  const pit = pits?.find(({ x }) => x === pitX);
  return pit ? { spawnX: pit.x + pit.w - EMERGE_OVER, emerge: true } : {};
}

const STAND_W = 24;
const ARRIVAL_PIT_W = 112;
// how far the hero starts over the pit's far edge: half in, so rising straight up they land on the floor
const EMERGE_OVER = 12;

// the void pit a hero climbs out of, nearest to `wantedX`: on bare floor in front of the puzzle, clear of everything else
function arrivalPit(wantedX: number, to: number, taken: Spot[]) {
  const spots = grid(SPAWN_CLEAR, to - ARRIVAL_PIT_W).filter(
    x => !taken.some(spot => acrossX({ x: x - MARGIN / 2, w: ARRIVAL_PIT_W + MARGIN }, spot))
  );
  return spots.reduce<number | undefined>(
    (best, x) => (best === undefined || Math.abs(x - wantedX) < Math.abs(best - wantedX) ? x : best),
    undefined
  );
}
const GATE_MARGIN = 100;
// the nearest x to `wantedX` where a hero stands on the floor: clear of pits, blocks, rock and slimes, in front of the gate
function arrival(wantedX: number | undefined, level: Level) {
  if (wantedX === undefined) return {};
  const { platforms, pits = [] } = level;
  const { gateX } = level.puzzle;
  const levelW = level.w ?? OPEN_W;
  // the hero drops in from above, so only the spawn itself must be free (a rock below is landed on); always in front of the gate, where the way out is
  const ok = (x: number) =>
    x >= 0 &&
    x + STAND_W <= levelW - 40 &&
    x + STAND_W <= gateX - GATE_MARGIN &&
    !pits.some(pit => acrossX({ x: x - 8, w: STAND_W + 16 }, pit)) &&
    !platforms.some(platform => hit({ x: x - 8, y: GROUND - 230, w: STAND_W + 16, h: 30 }, platform));
  const spots = grid(0, levelW - 40 - STAND_W).filter(ok);
  const x = spots.reduce(
    (best, spot) => (Math.abs(spot - wantedX) < Math.abs(best - wantedX) ? spot : best),
    spots[0] ?? 50
  );
  return { spawnX: x };
}

export function caveLevel(seed: number, arriveX?: number): Level {
  const random = seededRandom(seed);
  // arriving from a pit, the puzzle lies beyond the landing, so there is floor for the way out beside it
  const lowest =
    arriveX === undefined ? SHIFT.min : Math.min(SHIFT.max, Math.max(SHIFT.min, arriveX + 400 - ZONE.from));
  const dx = Math.round((lowest + random() * (SHIFT.max - lowest)) / 8) * 8;
  const { puzzle, pedestal } = randomPuzzle(random);
  const finale = finaleAt(dx, puzzle);
  const zone = ZONE.from + dx;
  const gate = finale.puzzle.gateX;
  const gateCols = [colOf(gate), colOf(gate + PUZZLE.gate.w)];
  const blocked = (c: number) => gateCols.includes(c);
  const noOpening = (c: number) =>
    c < colOf(SPAWN_CLEAR) || c >= COLS - 1 || (c >= colOf(zone) - 1 && c <= gateCols[1] + 1);
  const halves: [number, number][] = [
    [1, gateCols[0] - 1],
    [gateCols[1] + 1, COLS - 2],
  ];
  // the way out, in the front part near the spawn, up the rock face on its right
  const exitFrom = colOf(SPAWN_CLEAR);
  const anywhere = exitFrom + Math.floor(random() * Math.max(1, colOf(zone) - 1 - exitFrom));
  // arriving from a pit, the way out is the column the hero lands in, or the nearest the cave allows
  const exit =
    arriveX === undefined
      ? anywhere
      : Math.min(Math.max(exitFrom, colOf(zone) - 2), Math.max(exitFrom, colOf(arriveX + 12)));
  let open: Cave;
  let front: Cell[];
  let behind: Cell[];
  for (;;) {
    open = carve(random, COLS, halves, noOpening, exit);
    front = reachable(open, [0, ROWS], blocked).filter(([c, r]) => r < ROWS && c < gateCols[0]);
    behind = reachable(open, [COLS - 1, ROWS], blocked).filter(([c, r]) => r < ROWS && c > gateCols[1]);
    if (front.length && behind.length) break;
  }
  const pick = pickOf(random);
  const keyBehind = random() < 0.5;
  // reachable lists cells nearest first: the gem goes in the far half, so the trail of gems to it is long
  const far = (cells: Cell[]) => cells[Math.floor((0.5 + random() * 0.5) * cells.length)];
  const keyCell = far(keyBehind ? behind : front);
  // not up the spawn's own shaft, where no slime can stand on the way to it
  const portalCell = pick(
    (keyBehind ? [...front, ...behind] : behind).filter(cell => cell !== keyCell && cell[0] >= colOf(SPAWN_CLEAR))
  );
  const key = { x: keyCell[0] * CELL.w + 24 + Math.round(random() * 64), y: floorOf(keyCell[1]) - 40 };
  const portal = { x: portalCell[0] * CELL.w + 8 + Math.round(random() * 26), y: floorOf(portalCell[1]) };
  const free = (cells: Cell[]) => cells.filter(cell => cell !== keyCell && cell !== portalCell);
  const floorsOf = (cells: Cell[]): Platform[] =>
    cells.map(([c, r]) => ({ x: c * CELL.w, y: floorOf(r), w: CELL.w, h: 0, kind: 'rock' }));
  // a column of gems up the shaft marks the way out
  const beacon = Array.from({ length: Math.floor(ROWS / 2) }, (_, k) => ({
    x: (exit + 1) * CELL.w - 20,
    y: Math.round(rowTop(ROWS - 1 - 2 * k) + CELL.h / 2),
  }));
  const gems = [...trailTo(random, open, keyCell).filter(gem => gem.x > SPAWN_CLEAR), ...beacon];
  const openings = open.flatMap((column, c) => (column[ROWS - 1] ? [{ x: c * CELL.w - 40, w: CELL.w + 80 }] : []));
  const { pits, blocks } = floorFeatures(
    random,
    [
      [SPAWN_CLEAR, zone - 40],
      [gate + 60, LEVEL_W],
    ],
    openings,
    caveKind
  );
  const solid = [
    ...cavePlatforms(open),
    ...floaters(random, open, [
      { x: portal.x - 20, y: portal.y - 120, w: PORTAL_W + 40, h: 120 },
      { x: key.x - 20, y: key.y - 40, w: 60, h: 80 },
    ]),
    ...(pedestal ? [{ ...pedestal, x: pedestal.x + dx }] : []),
    ...blocks,
  ];
  const floor = groundPieces(pits, LEVEL_W);
  const standsOnFloor = (x: number, w: number) =>
    floor.some(platform => platform.x <= x && x + w <= platform.x + platform.w) &&
    !blocks.some(platform => acrossX({ x, w }, platform));
  const spare = fetchSpots(random, floorsOf(free(front)), zone - 40);
  const cubes = finale.puzzle.cubes.map(defaultSpot => {
    const away = random() < 0.4 ? pick(spare) : undefined;
    if (away) spare.splice(spare.indexOf(away), 1);
    return away ?? defaultSpot;
  });
  const near = (gem: { x: number; y: number }, cube: { x: number; y: number }) =>
    hit({ x: gem.x - 12, y: gem.y - 12, w: 40, h: 40 }, { ...cube, w: CUBE, h: CUBE });
  const inside = (gem: { x: number; y: number }) =>
    [
      // a floating platform keeps gems clear of all it can sweep through and of the space under it to jump from
      ...solid.map(platform =>
        platform.kind === 'rock'
          ? platform
          : { x: platform.x - DRIFT, y: platform.y - DRIFT, w: platform.w + 2 * DRIFT, h: platform.h + 2 * DRIFT + 40 }
      ),
      ...pits.map(pit => ({ x: pit.x - 24, y: GROUND - 90, w: pit.w + 48, h: 90 })),
      { x: gate - 24, y: CAVE_TOP, w: PUZZLE.gate.w + 48, h: GROUND - CAVE_TOP },
    ].some(platform => hit({ x: gem.x - 4, y: gem.y - 4, w: 24, h: 24 }, platform));
  const clear = gems.filter(gem => !inside(gem) && !cubes.some(cube => near(gem, cube)));
  const keepOut = [
    ...pits.map(pit => ({ x: pit.x - 60, w: pit.w + 120 })),
    ...blocks.map(block => ({ x: block.x - 60, w: block.w + 120 })),
    ...(pedestal ? [{ x: pedestal.x + dx - 60, w: pedestal.w + 120 }] : []),
    ...cubes.map(cube => ({ x: cube.x - 40, w: CUBE + 80 })),
    { x: key.x - 60, w: 140 },
    { x: portal.x - 60, w: PORTAL_W + 120 },
    ...clear.filter(gem => gem.y > GROUND - BAND).map(gem => ({ x: gem.x - 60, w: 136 })),
    // the rock hanging beside each way up into the cave
    ...solid
      .filter(rock => rock.kind === 'rock' && rock.w === SPUR.w)
      .map(spur => ({ x: spur.x - SPUR_CLEAR, w: spur.w + 2 * SPUR_CLEAR })),
  ];
  const holes = randomHoles(
    random,
    [
      [500, zone - 80],
      [gate + 80, LEVEL_W - 90],
    ],
    keepOut,
    floor,
    floorsOf(free([...front, ...behind])),
    CAVE_HOLES
  );
  // slimes only along the ways to the key gem, the portal and cubes up in the cave, never in side passages
  const cubeCells = cubes.filter(cube => cube.y < GROUND - CUBE).map(cube => cellAt(cube.x, cube.y + CUBE));
  const goals = [keyCell, portalCell, ...cubeCells];
  const paths = goals.map(goal => pathTo(open, [0, ROWS], goal));
  const route = new Set(paths.flat().map(([c, r]) => c * 100 + r));
  const onRoute = (x: number, r: number) => route.has(colOf(x) * 100 + r) && route.has(colOf(x + 24) * 100 + r);
  const slimes: Level['slimes'] = [];
  const slimeFits = (x: number) => onRoute(x, ROWS) && standsOnFloor(x - 20, 64);
  patrol(random, 450, zone - 60, slimes, slimeFits);
  patrol(random, gate + 200, LEVEL_W - 180, slimes, slimeFits);
  const portalWay = new Set(paths[1].map(([c, r]) => c * 100 + r));
  const portalGuarded = slimes.some(slime => portalWay.has(colOf(slime.x + 12) * 100 + ROWS));
  slimes.push(...caveSlimes(random, open, paths, goals, portalGuarded));
  const level: Level = {
    ...RANDOM_SIZE,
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
    realm: 'cave',
    exitX: exit * CELL.w,
  };
  return { ...level, ...arrival(arriveX, level) };
}

// the open-air layout: humps of floating platforms over the ground, at the built-in size
export function openLevel(seed: number, arriveX?: number): Level {
  const random = seededRandom(seed);
  const dx = Math.round((OPEN_SHIFT.min + random() * (OPEN_SHIFT.max - OPEN_SHIFT.min)) / 8) * 8;
  const { puzzle, pedestal } = randomPuzzle(random);
  const finale = finaleAt(dx, puzzle);
  const zone = ZONE.from + dx;
  const gate = finale.puzzle.gateX;
  const solid: Platform[] = [];
  climb(random, 200 + random() * 100, zone - 240, solid);
  climb(random, gate + 140, OPEN_W - 380, solid);
  const steps = [...solid];
  const starts = solid.filter(
    (platform, i, platforms) => i === 0 || platform.x - platforms[i - 1].x - platforms[i - 1].w > 200
  );
  const front = [150, zone - 20] as const;
  const behind = [gate + 40, OPEN_W - 10] as const;
  const { pits, blocks } = floorFeatures(
    random,
    [
      [SPAWN_CLEAR, zone - 40],
      [gate + 60, OPEN_W],
    ],
    [
      ...starts.map(platform => ({ x: platform.x - 140, w: 160 })),
      ...solid
        .filter(platform => platform.y + platform.h > GROUND - 230)
        .map(platform => ({ x: platform.x - 40, w: platform.w + 80 })),
    ],
    openKind
  );
  const emerge =
    arriveX === undefined
      ? undefined
      : arrivalPit(arriveX, zone - 40, [
          ...pits.map(pit => ({ ...pit, y: GROUND, h: 1 })),
          ...blocks,
          ...solid.filter(platform => platform.y + platform.h > GROUND - 100),
          ...(pedestal ? [{ ...pedestal, x: pedestal.x + dx }] : []),
        ]);
  if (emerge !== undefined) pits.push({ x: emerge, w: ARRIVAL_PIT_W, kind: 'void' });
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
  const keyBehind = random() < 0.5;
  const [portalArea, keyArea] = keyBehind ? [random() < 0.5 ? front : behind, behind] : [behind, front];
  const portal = spotIn(random, solid, floor, portalArea, [PORTAL_W, PORTAL_H], boxes);
  const door = { x: portal.x, y: portal.y - PORTAL_H, w: PORTAL_W, h: PORTAL_H };
  const spot = spotIn(random, solid, floor, keyArea, [20, 40], [door, ...boxes]);
  const key = { x: spot.x, y: spot.y - 40 };
  const near = (gem: { x: number; y: number }, box: Spot) => hit({ x: gem.x - 12, y: gem.y - 12, w: 40, h: 40 }, box);
  const onGround = openTrail(random, floor, key.x).filter(
    gem =>
      ![
        ...solid.map(platform => ({
          x: platform.x - DRIFT,
          y: platform.y - DRIFT,
          w: platform.w + 2 * DRIFT,
          h: platform.h + 2 * DRIFT + 40,
        })),
        ...pits.map(pit => ({ x: pit.x - 24, y: GROUND - 90, w: pit.w + 48, h: 90 })),
        { x: gate - 24, y: 0, w: PUZZLE.gate.w + 48, h: GROUND },
      ].some(box => hit({ x: gem.x - 4, y: gem.y - 4, w: 24, h: 24 }, box))
  );
  const upHigh = steps
    .filter(step => step.x + step.w <= key.x + 20)
    .flatMap(step => (random() < 0.65 ? floorGems(random, step.x, step.w, step.y) : []));
  const clear = [...onGround, ...upHigh].filter(
    gem => !near(gem, { ...key, w: 20, h: 20 }) && !boxes.some(box => near(gem, box))
  );
  const raisedCubes = cubes.filter(cube => cube.y < GROUND - CUBE).map(cube => cube.x);
  const slimes = openSlimes(
    random,
    steps,
    x => standsOnFloor(x - 20, 64),
    [key.x, portal.x, ...raisedCubes],
    portal.x,
    [zone, gate]
  );
  const keepOut = [
    ...starts.map(platform => ({ x: platform.x - 140, w: 160 })),
    ...solid
      .filter(platform => platform.y + platform.h > GROUND - 50)
      .map(platform => ({ x: platform.x - 60, w: platform.w + 120 })),
    ...pits.map(pit => ({ x: pit.x - 60, w: pit.w + 120 })),
    ...boxes.map(box => ({ x: box.x - 40, w: CUBE + 80 })),
    { x: key.x - 60, w: 140 },
    { x: portal.x - 60, w: PORTAL_W + 120 },
    ...clear.filter(gem => gem.y > GROUND - BAND).map(gem => ({ x: gem.x - 60, w: 136 })),
  ];
  const holes = randomHoles(
    random,
    [
      [500, zone - 80],
      [gate + 80, OPEN_W - 90],
    ],
    keepOut,
    floor,
    solid
  );
  const level: Level = {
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
    realm: 'open',
  };
  return {
    ...level,
    ...(emerge === undefined
      ? arrival(arriveX, level)
      : { spawnX: emerge + ARRIVAL_PIT_W - EMERGE_OVER, emerge: true }),
  };
}

// the cave rules in the open: gems on the ground on the way to the key gem, now and then in a short row or up high
function openTrail(random: () => number, floor: Platform[], to: number) {
  return grid(SPAWN_CLEAR, to - CELL.w)
    .filter(x => x % CELL.w === 0 && floor.some(piece => piece.x <= x && x + CELL.w <= piece.x + piece.w))
    .flatMap(x => (random() < 0.3 ? floorGems(random, x, CELL.w, GROUND) : []));
}

// the cave rules in the open: slimes only on the way to a goal, now and then on a walkway but never right at a goal,
// and one on the way to the portal if none happened to be
function openSlimes(
  random: () => number,
  steps: Platform[],
  onFloor: (x: number) => boolean,
  goals: number[],
  portalX: number,
  [zone, gate]: number[]
) {
  const end = Math.max(...goals);
  const away = (x: number) => goals.every(goal => Math.abs(goal - x) > CELL.w * 1.5);
  const slimes: Level['slimes'] = [];
  const fits = (x: number) => x + 24 <= end && onFloor(x);
  patrol(random, 450, zone - 60, slimes, fits);
  patrol(random, gate + 200, OPEN_W - 180, slimes, fits);
  const walkways = steps
    .filter(step => step.w >= 2 * CELL.w && step.x + step.w <= end + CELL.w)
    .flatMap(step =>
      Array.from({ length: Math.floor(step.w / CELL.w) }, (_, k) => ({
        x: Math.round(step.x + k * CELL.w + 20 + random() * (CELL.w - 64)),
        y: step.y - SLIME_H,
      }))
    )
    .filter(spot => away(spot.x));
  slimes.push(...walkways.filter(() => random() < 0.12));
  if (!slimes.some(slime => slime.x < portalX)) {
    const ground = grid(SPAWN_CLEAR, portalX - 64)
      .filter(x => onFloor(x) && away(x))
      .map(x => ({ x, y: GROUND - SLIME_H }));
    const ways = [...walkways, ...ground].filter(spot => spot.x + 24 < portalX);
    if (ways.length) slimes.push(pickOf(random)(ways));
  }
  return slimes;
}
