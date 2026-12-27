import * as ecs from '../data/world';
import fc from 'fast-check';
import { initialState, tick } from '../sim/game';
import { GROUND, widthOf } from '../../../shared/level/constants';
import { groundPieces } from '../../../shared/level/level';
import { overlaps } from '../../../shared/level/rules';
import { spawnPlatform } from '../data/spawn';
import { idle, seed, place, placeCrate } from '../../../test-helpers';

describe('portal and key gem', () => {
  it('the sealed portal can be walked past, and stepping into it with the key gem wins', () => {
    fc.assert(
      fc.property(seed, fc.integer({ min: -10, max: 50 }), (levelSeed, dx) => {
        const sealed = initialState(levelSeed);
        const x = ecs.portalX(sealed) + dx;
        ecs.removeWhere(sealed, entity => ecs.has(sealed, entity, 'enemy'));
        ecs.setHoles(sealed, []);
        {
          const next = [
            ...groundPieces([], widthOf(ecs.session(sealed))).map(piece => spawnPlatform(sealed, piece)),
            ...ecs.platformsOf(sealed).filter(platform => ecs.surface(sealed, platform).kind !== 'ground'),
          ];
          ecs.removeWhere(
            sealed,
            entity => ecs.has(sealed, entity, 'platform') && !ecs.has(sealed, entity, 'shelf') && !next.includes(entity)
          );
        }
        ecs.body(sealed, ecs.keyEntity(sealed)).x = -100;
        place(sealed, { x, y: ecs.portalY(sealed) - ecs.body(sealed, ecs.playerOf(sealed)).h, ground: true });
        for (let frame = 0; frame < 30; frame++) tick(sealed, { ...idle, right: true });
        expect(ecs.session(sealed).status).toBe('play');
        expect(ecs.body(sealed, ecs.playerOf(sealed)).x).toBeGreaterThanOrEqual(
          Math.min(x + 1, widthOf(ecs.session(sealed)) - ecs.body(sealed, ecs.playerOf(sealed)).w)
        );

        const open = initialState(levelSeed);
        ecs.removeWhere(open, entity => ecs.has(open, entity, 'enemy'));
        ecs.pickup(open, ecs.keyEntity(open)).got = true;
        place(open, { x, y: ecs.portalY(open) - ecs.body(open, ecs.playerOf(open)).h, ground: true });
        tick(open, idle);
        expect(ecs.session(open).status).toBe('win');
      })
    );
  });

  it('lets held cubes loose so they fall', () => {
    const state = initialState(1);
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
    const player = ecs.playerOf(state);
    const cube = ecs.cratesOf(state)[0];
    placeCrate(state, cube, {
      x: ecs.body(state, player).x,
      y: ecs.body(state, player).y - ecs.body(state, cube).h - 2,
      held: true,
    });
    ecs.session(state).status = 'win';
    tick(state, idle);
    expect(ecs.crate(state, cube).held).toBe(false);
    const floated = ecs.body(state, cube).y;
    for (let i = 0; i < 20; i++) tick(state, idle);
    expect(ecs.body(state, cube).y).toBeGreaterThan(floated);
  });

  it('the key gem and the portal are placed at many different spots, on the floor and up on platforms', () => {
    const keys = new Set<string>();
    const portals = new Set<string>();
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        keys.add(`${ecs.body(state, ecs.keyEntity(state)).x},${ecs.body(state, ecs.keyEntity(state)).y}`);
        const portalX = ecs.portalX(state);
        const portalY = ecs.portalY(state);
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
        const gem = ecs.keyEntity(state);
        const past = ecs.body(state, ecs.gateOf(state)).x + ecs.body(state, ecs.gateOf(state)).w;
        expect(ecs.body(state, gem).x > past || ecs.portalX(state) > past).toBe(true);
        const door = { x: ecs.portalX(state), y: ecs.portalY(state) - 100, w: 60, h: 100 };
        expect(overlaps(ecs.body(state, gem), door)).toBe(false);
        expect(ecs.platformsOf(state).some(platform => overlaps(ecs.body(state, platform), door))).toBe(false);
        expect(ecs.gemsOf(state).some(coin => overlaps(ecs.body(state, coin), ecs.body(state, gem)))).toBe(false);
        const tops = ecs
          .platformsOf(state)
          .filter(
            platform =>
              ecs.body(state, platform).x <= ecs.body(state, gem).x &&
              ecs.body(state, gem).x + ecs.body(state, gem).w <=
                ecs.body(state, platform).x + ecs.body(state, platform).w
          )
          .map(platform => ecs.body(state, platform).y);
        expect(tops).toContain(ecs.body(state, gem).y + 40);
        ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
        place(state, { x: ecs.body(state, gem).x, y: ecs.body(state, gem).y });
        tick(state, idle);
        expect(ecs.pickup(state, gem).got).toBe(true);
        expect(ecs.session(state).score).toBeGreaterThanOrEqual(100);
      })
    );
  });
});
