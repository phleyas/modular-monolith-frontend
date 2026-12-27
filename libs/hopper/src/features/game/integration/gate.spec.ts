import * as ecs from '../data/world';
import fc from 'fast-check';
import { overlaps } from '../../../shared/level/rules';
import { seed, inputs, run } from '../../../test-helpers';

describe('gate', () => {
  it('the gate only opens on a frame where every plate carries a resting cube, stays open, and at most one cube is held', () => {
    fc.assert(
      fc.property(seed, inputs, (levelSeed, inputList) =>
        run(levelSeed, inputList, (state, before) => {
          expect(ecs.cratesOf(state).filter(cube => ecs.crate(state, cube).held).length).toBeLessThanOrEqual(1);
          if (ecs.session(before).open) expect(ecs.session(state).open).toBe(true);
          if (ecs.session(state).open && !ecs.session(before).open)
            for (const plate of ecs.platesOf(state))
              expect(
                ecs
                  .cratesOf(state)
                  .some(cube => !ecs.crate(state, cube).held && overlaps(ecs.body(state, cube), ecs.body(state, plate)))
              ).toBe(true);
        })
      )
    );
  });
});
