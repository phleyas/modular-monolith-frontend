import fc from 'fast-check';
import { initialState, tick } from '../game';
import { GROUND, widthOf } from '../../../../../shared/data/constants';
import { groundPieces } from '../../../../../shared/data/level';
import { overlaps } from '../../../../../shared/data/rules';
import { idle, seed } from '../../../../../test-helpers';

describe('portal and key gem', () => {
  it('the sealed portal can be walked past, and stepping into it with the key gem wins', () => {
    fc.assert(
      fc.property(seed, fc.integer({ min: -10, max: 50 }), (levelSeed, dx) => {
        const sealed = initialState(levelSeed);
        const x = sealed.portalX + dx;
        sealed.enemies = [];
        sealed.holes = [];
        sealed.platforms = [
          ...groundPieces([], widthOf(sealed)),
          ...sealed.platforms.filter(platform => platform.kind !== 'ground'),
        ];
        sealed.key.x = -100;
        Object.assign(sealed.player, { x, y: sealed.portalY - sealed.player.h, ground: true });
        for (let frame = 0; frame < 30; frame++) tick(sealed, { ...idle, right: true });
        expect(sealed.status).toBe('play');
        expect(sealed.player.x).toBeGreaterThanOrEqual(Math.min(x + 1, widthOf(sealed) - sealed.player.w));

        const open = initialState(levelSeed);
        open.enemies = [];
        open.key.got = true;
        Object.assign(open.player, { x, y: open.portalY - open.player.h, ground: true });
        tick(open, idle);
        expect(open.status).toBe('win');
      })
    );
  });

  it('the key gem and the portal are placed at many different spots, on the floor and up on platforms', () => {
    const keys = new Set<string>();
    const portals = new Set<string>();
    fc.assert(
      fc.property(seed, levelSeed => {
        const { key, portalX, portalY } = initialState(levelSeed);
        keys.add(`${key.x},${key.y}`);
        portals.add(`${portalX},${portalY}`);
      })
    );
    for (const [spots, floor] of [
      [keys, GROUND - 40],
      [portals, GROUND],
    ] as const) {
      expect(spots.size).toBeGreaterThan(70);
      expect([...spots].filter(keyName => Number(keyName.split(',')[1]) < floor).length).toBeGreaterThan(15);
    }
  });

  it('the key gem or the portal sits behind the gate, both on a platform or the floor, and the key gem is worth 100', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        const gem = state.key;
        const past = state.gate.x + state.gate.w;
        expect(gem.x > past || state.portalX > past).toBe(true);
        const door = { x: state.portalX, y: state.portalY - 100, w: 60, h: 100 };
        expect(overlaps(gem, door)).toBe(false);
        expect(state.platforms.some(platform => overlaps(platform, door))).toBe(false);
        expect(state.coins.some(coin => overlaps(coin, gem))).toBe(false);
        const tops = state.platforms
          .filter(platform => platform.x <= gem.x && gem.x + gem.w <= platform.x + platform.w)
          .map(platform => platform.y);
        expect(tops).toContain(gem.y + 40);
        state.enemies = [];
        Object.assign(state.player, { x: gem.x, y: gem.y });
        tick(state, idle);
        expect(gem.got).toBe(true);
        expect(state.score).toBeGreaterThanOrEqual(100);
      })
    );
  });
});
