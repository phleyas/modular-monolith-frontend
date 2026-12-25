import fc from 'fast-check';
import { GROUND, LEVEL_H, LEVEL_W, topOf, widthOf } from './constants';
import { CAVE_TOP, CELL, pathTo, reachable, rowTop, ROWS } from './cave';
import { generateLevel, RANDOM_SIZE } from './generate';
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
    const level = generateLevel(1);
    expect(widthOf(level)).toBeGreaterThan(LEVEL_W);
    expect(GROUND - topOf(level)).toBeGreaterThan(LEVEL_H);
  });

  it('carves a cave that winds up high, with the key and portal in it, some reached by climbing', () => {
    let high = 0;
    fc.assert(
      fc.property(seed, levelSeed => {
        const level = generateLevel(levelSeed);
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
        const open = caveOf(generateLevel(levelSeed));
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
    const sizes = Array.from({ length: 20 }, (_, s) => air(generateLevel(s)));
    expect(Math.max(...sizes)).toBeGreaterThan(1.5 * Math.min(...sizes));
  });

  it('puts a slime on the way to the winning portal', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const level = generateLevel(levelSeed);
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
