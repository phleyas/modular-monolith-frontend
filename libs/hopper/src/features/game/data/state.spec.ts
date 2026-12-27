import * as ecs from './world';
import fc from 'fast-check';
import { seedState } from '../../../test-helpers';
import { setSlide, slideOf } from './state';

describe('setSlide', () => {
  it('keeps a speed of at least 0.1 and drops anything slower to 0', () => {
    fc.assert(
      fc.property(fc.double({ min: -20, max: 20, noNaN: true }), vx => {
        const state = seedState({
          player: { x: 0, y: 0, w: 24, h: 30 },
          cubes: [{ x: 0, y: 0, w: 1, h: 1 }],
        });
        setSlide(state, ecs.cratesOf(state)[0], vx);
        expect(slideOf(state, ecs.cratesOf(state)[0])).toBe(Math.abs(vx) < 0.1 ? 0 : vx);
      })
    );
  });
});
