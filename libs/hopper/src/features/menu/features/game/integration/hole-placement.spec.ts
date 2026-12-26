import fc from 'fast-check';
import { initialState } from '../game';
import { isCave, SPUR_CLEAR } from '../../../../../shared/data/generate';
import { SPUR } from '../../../../../shared/data/cave';
import { GROUND } from '../../../../../shared/data/constants';
import { overlaps } from '../../../../../shared/data/rules';
import { seed } from '../../../../../test-helpers';

describe('hole placement', () => {
  it('places holes randomly (more in caves), each pair on one side of the gate, clear of the puzzle, key gem, portal and hanging rock', () => {
    const counts = { cave: new Set<number>(), open: new Set<number>() };
    const spots = new Set<number>();
    const raisedMouth = new Set<boolean>();
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        const holes = state.holes ?? [];
        counts[isCave(levelSeed) ? 'cave' : 'open'].add(holes.length);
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
            const spurs = state.platforms
              .filter(platform => platform.kind === 'rock' && platform.w === SPUR.w)
              .map(spur => ({ x: spur.x - SPUR_CLEAR + 1, y: 0, w: spur.w + 2 * SPUR_CLEAR - 2, h: GROUND + 1 }));
            for (const obstacle of [door, { ...key, y: 0, h: GROUND + 1 }, gate, ...puzzle, ...spurs])
              expect(overlaps(mouth, obstacle)).toBe(false);
          }
        }
      })
    );
    // caves are long mazes and get more of them
    expect([...counts.open].sort()).toEqual([0, 1, 2]);
    expect([...counts.cave].sort()).toEqual([2, 3, 4]);
    expect(spots.size).toBeGreaterThan(30);
    expect([...raisedMouth].sort()).toEqual([false, true]);
  });
});
