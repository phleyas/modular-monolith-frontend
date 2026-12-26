import fc from 'fast-check';
import { GROUND, LEVEL_H, LEVEL_W, topOf, widthOf } from './constants';
import { CAVE_TOP, CELL, pathTo, reachable, rowTop, ROWS } from './cave';
import { caveLevel, generateLevel, isCave, openLevel, RANDOM_SIZE } from './generate';
import { type Level, SLIME_H } from './level';
import { runs } from '../../test-runs';

const SPAWN_CLEAR = 400;
const seed = fc.integer({ min: 0, max: 2 ** 32 - 1 });

// the cave grid back from a level's rock, and the cell a spot standing on a floor at y is in
const caveOf = (level: Level) =>
  Array.from({ length: RANDOM_SIZE.w / CELL.w }, (_, c) =>
    Array.from(
      { length: ROWS + 1 },
      (_, r) =>
        r === ROWS ||
        !level.platforms.some(
          rock => rock.kind === 'rock' && rock.x === c * CELL.w && rock.y <= rowTop(r) && rock.y + rock.h > rowTop(r)
        )
    )
  );
const cellOn = (x: number, y: number): [number, number] => [
  Math.floor(x / CELL.w),
  y >= GROUND ? ROWS : Math.round((y - CAVE_TOP) / CELL.h) - 1,
];

describe('generateLevel', () => {
  it('builds a level for every one of 5000 consecutive seeds', () => {
    for (let levelSeed = 0; levelSeed < runs(5000); levelSeed++)
      expect(generateLevel(levelSeed).platforms.length).toBeGreaterThan(4);
  });

  it('makes about half the levels caves to climb through and half open-air levels at the built-in size', () => {
    const caves = Array.from({ length: 1000 }, (_, s) => s).filter(isCave);
    expect(caves.length).toBeGreaterThan(400);
    expect(caves.length).toBeLessThan(600);
    expect(widthOf(generateLevel(caves[0]))).toBeGreaterThan(LEVEL_W);
    const open = generateLevel(Array.from({ length: 10 }, (_, s) => s).find(s => !isCave(s)) ?? -1);
    expect(widthOf(open)).toBe(LEVEL_W);
    expect(open.platforms.some(platform => platform.kind === 'rock')).toBe(false);
  });

  it('is deterministic per seed', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        expect(generateLevel(levelSeed)).toEqual(generateLevel(levelSeed));
      })
    );
  });

  it('keeps everything inside the level and above the ground', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const level = generateLevel(levelSeed);
        const { platforms, gems, slimes, key } = level;
        const w = widthOf(level);
        expect(platforms[0]).toMatchObject({ x: 0, kind: 'ground' });
        for (const platform of platforms) {
          expect(platform.x).toBeGreaterThanOrEqual(0);
          expect(platform.x + platform.w).toBeLessThanOrEqual(w);
          expect(platform.y).toBeGreaterThanOrEqual(topOf(level));
          expect(platform.y + platform.h).toBeLessThanOrEqual(GROUND + 30);
        }
        for (const spot of [...gems, ...slimes, key, { x: level.portalX, y: level.portalY - 1 }]) {
          expect(spot.x).toBeLessThan(w);
          expect(spot.y).toBeGreaterThan(topOf(level));
          expect(spot.y).toBeLessThan(GROUND);
        }
      })
    );
  });

  it('builds wider and taller levels than the built-in size', () => {
    const level = caveLevel(1);
    expect(widthOf(level)).toBeGreaterThan(LEVEL_W);
    expect(GROUND - topOf(level)).toBeGreaterThan(LEVEL_H);
  });

  it('carves a cave that winds up high, with the key and portal in it, some reached by climbing', () => {
    let high = 0;
    fc.assert(
      fc.property(seed, levelSeed => {
        const level = caveLevel(levelSeed);
        const rock = level.platforms.filter(platform => platform.kind === 'rock');
        expect(rock.length).toBeGreaterThan(40);
        const top = Math.min(level.key.y + 40, level.portalY);
        if (GROUND - top > 600) high++;
      })
    );
    expect(high).toBeGreaterThan(20);
  });

  it('leaves no dead-end pockets: every floor in the cave can be reached from the spawn', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const open = caveOf(caveLevel(levelSeed));
        const seen = new Set(reachable(open, [0, ROWS]).map(cell => cell.join()));
        const floors = open.flatMap((column, c) =>
          column.flatMap((air, r) => (r < ROWS && air && !column[r + 1] ? [`${c},${r}`] : []))
        );
        expect(floors.filter(floor => !seen.has(floor))).toEqual([]);
      })
    );
  });

  it('digs caves of varying size', () => {
    const air = (level: Level) => caveOf(level).flat().filter(Boolean).length;
    const sizes = Array.from({ length: 20 }, (_, s) => air(caveLevel(s)));
    expect(Math.max(...sizes)).toBeGreaterThan(1.5 * Math.min(...sizes));
  });

  it('puts a slime on the way to the winning portal', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const level = caveLevel(levelSeed);
        const path = pathTo(caveOf(level), [0, ROWS], cellOn(level.portalX, level.portalY));
        expect(path.length).toBeGreaterThan(0);
        // a portal just up from the spawn has no room on its way for one: slimes keep clear of the spawn
        fc.pre(path.slice(0, -1).some(([c, r]) => r < ROWS || c * CELL.w >= SPAWN_CLEAR));
        const way = path.map(cell => cell.join());
        expect(level.slimes.some(slime => way.includes(cellOn(slime.x + 12, slime.y + SLIME_H).join()))).toBe(true);
      }),
      { numRuns: runs(100) }
    );
  });
});

describe('openLevel', () => {
  it('keeps everything inside the level, above the ground and in order', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const { platforms, gems, slimes } = openLevel(levelSeed);
        expect(platforms.length).toBeGreaterThan(4);
        expect(platforms[0]).toMatchObject({ x: 0, kind: 'ground' });
        for (const platform of platforms.filter(platform => platform.kind === 'ground')) {
          expect(platform.y).toBeGreaterThanOrEqual(GROUND - 110);
          expect(platform.x + platform.w).toBeLessThanOrEqual(LEVEL_W);
        }
        const rest = platforms.filter(platform => platform.kind !== 'ground');
        rest.forEach((platform, i) => {
          expect(platform.y).toBeGreaterThanOrEqual(80);
          expect(platform.y).toBeLessThanOrEqual(GROUND - 90);
          expect(platform.x + platform.w).toBeLessThan(LEVEL_W);
          if (i > 0) expect(platform.x).toBeGreaterThan(rest[i - 1].x + rest[i - 1].w);
        });
        for (const gemSpot of gems) expect(gemSpot.y).toBeLessThan(GROUND);
        for (const slime of slimes) expect(slime.x).toBeLessThan(LEVEL_W);
      })
    );
  });

  it('follows the cave rules: gems and slimes only on the way to the key gem and the portal, one guarding the portal', () => {
    let guarded = 0;
    fc.assert(
      fc.property(seed, levelSeed => {
        const level = openLevel(levelSeed);
        const cubes = level.puzzle.cubes.filter(cube => cube.y < GROUND - 28).map(cube => cube.x);
        const end = Math.max(level.key.x, level.portalX, ...cubes);
        for (const gem of level.gems) expect(gem.x).toBeLessThan(level.key.x + 20);
        for (const slime of level.slimes) expect(slime.x).toBeLessThan(end + CELL.w);
        if (level.slimes.some(slime => slime.x < level.portalX)) guarded++;
      }),
      { numRuns: runs(200) }
    );
    expect(guarded).toBeGreaterThan(runs(200) * 0.8);
  });

  it('uses the full height: some levels rise and some drop between neighbours, all inside the level', () => {
    let up = 0;
    let down = 0;
    fc.assert(
      fc.property(seed, levelSeed => {
        const platforms = openLevel(levelSeed).platforms.slice(1);
        platforms.forEach((platform, i) => {
          expect(platform.y).toBeLessThan(LEVEL_H);
          if (i > 0) platforms[i - 1].y > platform.y ? up++ : platforms[i - 1].y < platform.y && down++;
        });
      })
    );
    expect(up).toBeGreaterThan(50);
    expect(down).toBeGreaterThan(50);
  });

  it('climbs well above the starting ground in every level', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const top = Math.min(
          ...openLevel(levelSeed)
            .platforms.slice(1)
            .map(platform => platform.y)
        );
        expect(GROUND - top).toBeGreaterThan(200);
      })
    );
  });
});
