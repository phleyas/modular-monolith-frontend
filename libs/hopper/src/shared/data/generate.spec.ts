import fc from 'fast-check';
import { GROUND, LEVEL_H, LEVEL_W } from './constants';
import { generateLevel } from './generate';
import { runs } from '../../test-runs';

const seed = fc.integer({ min: 0, max: 2 ** 32 - 1 });

describe('generateLevel', () => {
  it('builds a level for every one of 20000 consecutive seeds', () => {
    for (let levelSeed = 0; levelSeed < runs(20000); levelSeed++)
      expect(generateLevel(levelSeed).platforms.length).toBeGreaterThan(4);
  });

  it('is deterministic per seed', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        expect(generateLevel(levelSeed)).toEqual(generateLevel(levelSeed));
      })
    );
  });

  it('keeps everything inside the level, above the ground and in order', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const { platforms, gems, slimes } = generateLevel(levelSeed);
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
        for (const gemSpot of gems)
          expect(
            rest.some(
              platform => gemSpot.x >= platform.x && gemSpot.x <= platform.x + platform.w && gemSpot.y < platform.y
            )
          ).toBe(true);
        for (const slime of slimes) expect(slime.x).toBeLessThan(LEVEL_W);
      })
    );
  });

  it('uses the full height: some levels rise and some drop between neighbours, all inside the level', () => {
    let up = 0;
    let down = 0;
    fc.assert(
      fc.property(seed, levelSeed => {
        const platforms = generateLevel(levelSeed).platforms.slice(1);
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
          ...generateLevel(levelSeed)
            .platforms.slice(1)
            .map(platform => platform.y)
        );
        expect(GROUND - top).toBeGreaterThan(200);
      })
    );
  });
});
