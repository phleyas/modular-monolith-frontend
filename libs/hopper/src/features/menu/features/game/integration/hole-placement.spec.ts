import fc from 'fast-check';
import { initialState } from '../game';
import { GROUND } from '../../../../../shared/data/constants';
import { overlaps } from '../../../../../shared/data/rules';
import { seed } from '../../../../../test-helpers';

describe('hole placement', () => {
  it('places holes randomly, each pair on one side of the gate, clear of the puzzle, key gem and portal', () => {
    const counts = new Set<number>();
    const spots = new Set<number>();
    const raisedMouth = new Set<boolean>();
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        const holes = state.holes ?? [];
        counts.add(holes.length);
        const { gate, key } = state;
        const door = { x: state.portalX, y: 0, w: 60, h: GROUND + 1 };
        const puzzle = [state.shelf, ...state.plates, ...state.cubes].map(other => ({ ...other, y: 0, h: GROUND + 1 }));
        for (const { from, to } of holes) {
          spots.add(from.x);
          expect(from.x < gate.x).toBe(to.x < gate.x);
          expect(Math.abs(from.x - to.x)).toBeGreaterThanOrEqual(200);
          for (const mouthSpot of [from, to]) {
            const mouth = { x: mouthSpot.x, y: 0, w: 48, h: GROUND + 1 };
            raisedMouth.add(mouthSpot.y !== GROUND);
            expect(
              state.platforms.some(
                platform =>
                  platform.y === mouthSpot.y && platform.x <= mouthSpot.x && mouthSpot.x + 48 <= platform.x + platform.w
              )
            ).toBe(true);
            for (const obstacle of [door, { ...key, y: 0, h: GROUND + 1 }, gate, ...puzzle])
              expect(overlaps(mouth, obstacle)).toBe(false);
          }
        }
      })
    );
    expect([...counts].sort()).toEqual([0, 1, 2]);
    expect(spots.size).toBeGreaterThan(30);
    expect([...raisedMouth].sort()).toEqual([false, true]);
  });
});
