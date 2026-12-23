import fc from 'fast-check';
import { overlaps } from '../../../../../../shared/data/rules';
import { seed, inputs, run } from '../../../../../../test-helpers';

describe('gate', () => {
  it('the gate only opens on a frame where every plate carries a resting cube, stays open, and at most one cube is held', () => {
    fc.assert(
      fc.property(seed, inputs, (levelSeed, inputList) =>
        run(levelSeed, inputList, (state, before) => {
          expect(state.cubes.filter(cube => cube.held).length).toBeLessThanOrEqual(1);
          if (before.open) expect(state.open).toBe(true);
          if (state.open && !before.open)
            for (const plate of state.plates)
              expect(state.cubes.some(cube => !cube.held && overlaps(cube, plate))).toBe(true);
        })
      )
    );
  });
});
