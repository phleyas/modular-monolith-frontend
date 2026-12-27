import * as ecs from '../data/world';
import fc from 'fast-check';
import { isFloor } from '../../../shared/level/level';
import { initialState } from '../sim/game';
import { PUZZLE_GAP, ZONE_W } from '../../../shared/level/generate';
import { GROUND } from '../../../shared/level/constants';
import { BAND } from '../../../shared/level/cave';
import { overlaps } from '../../../shared/level/rules';
import { seed } from '../../../test-helpers';

describe('puzzle placement', () => {
  it('places the puzzle randomly but always in front of the gate, with nothing overlapping', () => {
    const shelves = new Set<number>();
    const sides = new Set<string>();
    const raised = new Set<boolean>();
    const fetched = new Set<number>();
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        const shelf = ecs.shelfOf(state);
        const plates = ecs.platesOf(state);
        const cubes = ecs.cratesOf(state);
        shelves.add(ecs.body(state, ecs.shelfOf(state)).x);
        const inZone = cubes.filter(cube => ecs.body(state, cube).x >= ecs.body(state, ecs.gateOf(state)).x - ZONE_W);
        for (const other of [shelf, ...plates, ...inZone]) {
          expect(ecs.body(state, other).x).toBeGreaterThanOrEqual(ecs.body(state, ecs.gateOf(state)).x - ZONE_W);
          expect(ecs.body(state, other).x + ecs.body(state, other).w).toBeLessThanOrEqual(
            ecs.body(state, ecs.gateOf(state)).x
          );
        }
        for (const outsideCube of cubes.filter(cube => !inZone.includes(cube)))
          expect(
            ecs
              .platformsOf(state)
              .some(
                platform =>
                  ecs.body(state, platform).y === ecs.body(state, outsideCube).y + ecs.body(state, outsideCube).h &&
                  ecs.body(state, platform).x <= ecs.body(state, outsideCube).x &&
                  ecs.body(state, outsideCube).x + ecs.body(state, outsideCube).w <=
                    ecs.body(state, platform).x + ecs.body(state, platform).w
              )
          ).toBe(true);
        const under = ecs.platformsOf(state).find(
          platform =>
            ecs.body(state, platform).y ===
              ecs.body(state, ecs.platesOf(state)[0]).y + ecs.body(state, ecs.platesOf(state)[0]).h &&
            overlaps(ecs.body(state, platform), {
              ...ecs.body(state, ecs.platesOf(state)[0]),
              y: ecs.body(state, platform).y,
              h: 1,
            })
        );
        expect(under).toBeDefined();
        raised.add(under !== undefined && ecs.body(state, under).y !== GROUND);
        fetched.add(cubes.length - inZone.length);
        const floorPieces = ecs
          .platformsOf(state)
          .filter(platform => isFloor({ ...ecs.body(state, platform), kind: ecs.surface(state, platform).kind }));
        for (
          let x = ecs.body(state, ecs.gateOf(state)).x - ZONE_W;
          x < ecs.body(state, ecs.gateOf(state)).x + 100;
          x += 8
        )
          expect(
            floorPieces.some(
              platform =>
                ecs.body(state, platform).x <= x && x <= ecs.body(state, platform).x + ecs.body(state, platform).w
            )
          ).toBe(true);
        expect(ecs.body(state, ecs.platesOf(state)[1]).x).toBeGreaterThanOrEqual(ecs.body(state, ecs.shelfOf(state)).x);
        expect(
          ecs.body(state, ecs.platesOf(state)[1]).x + ecs.body(state, ecs.platesOf(state)[1]).w
        ).toBeLessThanOrEqual(ecs.body(state, ecs.shelfOf(state)).x + ecs.body(state, ecs.shelfOf(state)).w);
        expect(ecs.body(state, ecs.platesOf(state)[1]).y + ecs.body(state, ecs.platesOf(state)[1]).h).toBe(
          ecs.body(state, ecs.shelfOf(state)).y
        );
        expect(overlaps(ecs.body(state, cubes[0]), ecs.body(state, cubes[1]))).toBe(false);
        for (const zoneCube of cubes)
          expect(overlaps(ecs.body(state, zoneCube), ecs.body(state, ecs.platesOf(state)[0]))).toBe(false);
        const climbs = ecs
          .platformsOf(state)
          .filter(
            platform =>
              ecs.surface(state, platform).kind !== 'ground' &&
              ecs.body(state, platform).y + ecs.body(state, platform).h > GROUND - BAND
          );
        expect(
          climbs.every(
            platform =>
              ecs.body(state, platform).x + ecs.body(state, platform).w <
                ecs.body(state, ecs.gateOf(state)).x - ZONE_W ||
              ecs.body(state, platform).x > ecs.body(state, ecs.gateOf(state)).x + 100
          )
        ).toBe(true);
        const floor = [
          ...inZone.map(cube => ecs.body(state, cube)),
          ecs.body(state, ecs.platesOf(state)[0]),
          {
            ...ecs.body(state, ecs.shelfOf(state)),
            x: ecs.body(state, ecs.shelfOf(state)).x - 58,
            w: ecs.body(state, ecs.shelfOf(state)).w + 58,
          },
        ].sort((first, other) => first.x - other.x);
        floor
          .slice(1)
          .forEach((other, i) => expect(other.x - floor[i].x - floor[i].w).toBeGreaterThanOrEqual(PUZZLE_GAP));
        const fronts = [
          ecs.body(state, ecs.keyEntity(state)).x < ecs.body(state, ecs.gateOf(state)).x,
          ecs.portalX(state) < ecs.body(state, ecs.gateOf(state)).x,
        ];
        sides.add(fronts.join());
      })
    );
    expect(shelves.size).toBeGreaterThan(5);
    expect([...raised].sort()).toEqual([false, true]);
    expect([...fetched].sort()).toEqual([0, 1, 2]);
    expect([...sides].sort()).toEqual(['false,false', 'false,true', 'true,false']);
  });
});
