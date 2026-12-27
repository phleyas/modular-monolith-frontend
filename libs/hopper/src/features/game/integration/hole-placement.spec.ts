import * as ecs from '../data/world';
import fc from 'fast-check';
import { initialState } from '../sim/game';
import { isCave, SPUR_CLEAR } from '../../../shared/level/generate';
import { SPUR } from '../../../shared/level/cave';
import { GROUND } from '../../../shared/level/constants';
import { overlaps } from '../../../shared/level/rules';
import { seed } from '../../../test-helpers';

describe('hole placement', () => {
  it('places holes randomly (more in caves), each pair on one side of the gate, clear of the puzzle, key gem, portal and hanging rock', () => {
    const counts = { cave: new Set<number>(), open: new Set<number>() };
    const spots = new Set<number>();
    const raisedMouth = new Set<boolean>();
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        const holes = ecs.holeList(state);
        counts[isCave(levelSeed) ? 'cave' : 'open'].add(holes.length);
        const gate = ecs.body(state, ecs.gateOf(state));
        const key = ecs.body(state, ecs.keyEntity(state));
        const door = { x: ecs.portalX(state), y: 0, w: 60, h: GROUND + 1 };
        const puzzle = [ecs.shelfOf(state), ...ecs.platesOf(state), ...ecs.cratesOf(state)].map(other => ({
          ...ecs.body(state, other),
          y: 0,
          h: GROUND + 1,
        }));
        for (const { from, to } of holes) {
          spots.add(from.x);
          expect(from.x < gate.x).toBe(to.x < gate.x);
          expect(Math.abs(from.x - to.x)).toBeGreaterThanOrEqual(200);
          for (const mouthSpot of [from, to]) {
            const mouth = { x: mouthSpot.x, y: 0, w: 48, h: GROUND + 1 };
            raisedMouth.add(mouthSpot.y !== GROUND);
            expect(
              ecs
                .platformsOf(state)
                .some(
                  platform =>
                    ecs.body(state, platform).y === mouthSpot.y &&
                    ecs.body(state, platform).x <= mouthSpot.x &&
                    mouthSpot.x + 48 <= ecs.body(state, platform).x + ecs.body(state, platform).w
                )
            ).toBe(true);
            const spurs = ecs
              .platformsOf(state)
              .filter(
                platform => ecs.surface(state, platform).kind === 'rock' && ecs.body(state, platform).w === SPUR.w
              )
              .map(spur => ({
                x: ecs.body(state, spur).x - SPUR_CLEAR + 1,
                y: 0,
                w: ecs.body(state, spur).w + 2 * SPUR_CLEAR - 2,
                h: GROUND + 1,
              }));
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
