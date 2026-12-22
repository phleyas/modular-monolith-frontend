import type { Platform, PlatformKind } from './types';

export const GROUND = 1050;
export const LEVEL_W = 3200;
export const LEVEL_H = 1080;
const BLOCK = 32;
const MIN_TOP = 80;
const MAX_RISE = 80;
const MAX_DROP = 100;
const MAX_GAP = 110;
const PEAK = 400; // how far above the start the path climbs at its highest point
const WANDER = 40; // random drift around the climb

// Test chamber at the end of the level. The shelf is higher than a jump, so a cube must be carried under it as a
// step; the second cube is carried up to the shelf's plate, the first one goes on the ground plate. Both plates open the gate.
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
  cubeMin: 2740,
};

// Size in blocks (w) and height in px (h) per kind; weights are the chance of each kind.
const KINDS: { kind: PlatformKind; blocks: [number, number]; h: number; weight: number }[] = [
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

export interface Level {
  platforms: Platform[];
  gems: { x: number; y: number }[];
  key: { x: number; y: number };
  slimeXs: number[];
}

// mulberry32: small seedable PRNG so a level can be reproduced from its seed.
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Each platform is placed within jump range (MAX_RISE up, MAX_DROP down, MAX_GAP across) of the one before it,
// and the first within range of the ground, so every platform is reachable by induction.
// The path climbs toward a peak and descends again, so the level uses the height instead of hugging the ground.
export function generateLevel(seed: number): Level {
  const rnd = rng(seed);
  const platforms: Platform[] = [{ x: 0, y: GROUND, w: LEVEL_W, h: 30, kind: 'ground' }];
  const gems: Level['gems'] = [];
  let x = 200 + rnd() * 100;
  let prevTop = GROUND;
  while (x < LEVEL_W - 700) {
    const k = pickKind(rnd());
    const w = (k.blocks[0] + Math.floor(rnd() * (k.blocks[1] - k.blocks[0] + 1))) * BLOCK;
    // the path climbs toward a peak mid-level and comes back down, drifting around that arc; each step stays within
    // jump range (rise) or a safe drop
    const wanted = GROUND - 90 - PEAK * Math.sin((Math.PI * x) / (LEVEL_W - 700)) + (rnd() - 0.5) * 2 * WANDER;
    const step = Math.min(MAX_DROP, Math.max(-MAX_RISE, wanted - prevTop));
    const top = Math.round(Math.min(GROUND - 90, Math.max(MIN_TOP, prevTop + step)));
    platforms.push({ x: Math.round(x), y: top, w, h: k.h, kind: k.kind });
    if (rnd() < 0.5) gems.push({ x: Math.round(x + w / 2 - 8), y: top - 30 });
    x += w + 50 + rnd() * (MAX_GAP - 50);
    prevTop = top;
  }
  const slimeXs: number[] = [];
  for (let sx = 450 + rnd() * 100; sx < LEVEL_W - 300; sx += 160 + rnd() * 140) slimeXs.push(Math.round(sx));
  return { platforms, gems, slimeXs, key: PUZZLE.key };
}
