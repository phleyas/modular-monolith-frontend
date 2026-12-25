import fc from 'fast-check';
import { isFloor } from '../../../../../shared/data/level';
import { initialState } from '../game';
import { PUZZLE_GAP, ZONE_W } from '../../../../../shared/data/generate';
import { GROUND } from '../../../../../shared/data/constants';
import { BAND } from '../../../../../shared/data/cave';
import { overlaps } from '../../../../../shared/data/rules';
import { seed } from '../../../../../test-helpers';

describe('puzzle placement', () => {
  it('places the puzzle randomly but always in front of the gate, with nothing overlapping', () => {
    const shelves = new Set<number>();
    const sides = new Set<string>();
    const raised = new Set<boolean>();
    const fetched = new Set<number>();
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        const { shelf, plates, cubes, gate } = state;
        shelves.add(shelf.x);
        const inZone = cubes.filter(cube => cube.x >= gate.x - ZONE_W);
        for (const other of [shelf, ...plates, ...inZone]) {
          expect(other.x).toBeGreaterThanOrEqual(gate.x - ZONE_W);
          expect(other.x + other.w).toBeLessThanOrEqual(gate.x);
        }
        for (const outsideCube of cubes.filter(cube => !inZone.includes(cube)))
          expect(
            state.platforms.some(
              platform =>
                platform.y === outsideCube.y + outsideCube.h &&
                platform.x <= outsideCube.x &&
                outsideCube.x + outsideCube.w <= platform.x + platform.w
            )
          ).toBe(true);
        const under = state.platforms.find(
          platform =>
            platform.y === plates[0].y + plates[0].h && overlaps(platform, { ...plates[0], y: platform.y, h: 1 })
        );
        expect(under).toBeDefined();
        raised.add(under?.y !== GROUND);
        fetched.add(cubes.length - inZone.length);
        const floorPieces = state.platforms.filter(isFloor);
        for (let x = gate.x - ZONE_W; x < gate.x + 100; x += 8)
          expect(floorPieces.some(platform => platform.x <= x && x <= platform.x + platform.w)).toBe(true);
        expect(plates[1].x).toBeGreaterThanOrEqual(shelf.x);
        expect(plates[1].x + plates[1].w).toBeLessThanOrEqual(shelf.x + shelf.w);
        expect(plates[1].y + plates[1].h).toBe(shelf.y);
        expect(overlaps(cubes[0], cubes[1])).toBe(false);
        for (const zoneCube of cubes) expect(overlaps(zoneCube, plates[0])).toBe(false);
        const climbs = state.platforms.filter(
          platform => platform.kind !== 'ground' && platform.y + platform.h > GROUND - BAND
        );
        expect(climbs.every(platform => platform.x + platform.w < gate.x - ZONE_W || platform.x > gate.x + 100)).toBe(
          true
        );
        const floor = [...inZone, plates[0], { ...shelf, x: shelf.x - 58, w: shelf.w + 58 }].sort(
          (first, other) => first.x - other.x
        );
        floor
          .slice(1)
          .forEach((other, i) => expect(other.x - floor[i].x - floor[i].w).toBeGreaterThanOrEqual(PUZZLE_GAP));
        const fronts = [state.key.x < gate.x, state.portalX < gate.x];
        sides.add(fronts.join());
      })
    );
    expect(shelves.size).toBeGreaterThan(5);
    expect([...raised].sort()).toEqual([false, true]);
    expect([...fetched].sort()).toEqual([0, 1, 2]);
    expect([...sides].sort()).toEqual(['false,false', 'false,true', 'true,false']);
  });
});
