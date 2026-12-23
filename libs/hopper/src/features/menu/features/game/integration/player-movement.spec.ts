import fc from 'fast-check';
import { initialState, step } from '../game';
import { GROUND } from '../../../../../shared/data/constants';
import { idle, seed } from '../../../../../test-helpers';

describe('player movement', () => {
  it('the walk blend eases in while walking on the ground and out when stopping, never snapping', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        state.enemies = [];
        Object.assign(state.player, { x: 40, y: GROUND - state.player.h, ground: true });
        let last = 0;
        for (let i = 0; i < 40; i++) {
          step(state, { ...idle, right: true });
          const w = state.player.walk;
          expect(w).toBeGreaterThanOrEqual(last);
          expect(w - last).toBeLessThanOrEqual(0.2 + 1e-9);
          last = w;
        }
        expect(last).toBeGreaterThan(0.95);
        for (let i = 0; i < 40; i++) {
          step(state, idle);
          expect(state.player.walk).toBeLessThanOrEqual(last + 1e-9);
          last = state.player.walk;
        }
        expect(last).toBeLessThan(0.05);
      })
    );
  });

  it('starts at a walk and builds into a run, and stopping resets it', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        state.enemies = [];
        Object.assign(state.player, { x: 40, y: GROUND - state.player.h, ground: true });
        step(state, { ...idle, right: true });
        expect(Math.abs(state.player.vx)).toBeLessThan(2);
        let last = 0;
        for (let i = 0; i < 120; i++) {
          step(state, { ...idle, right: true });
          expect(Math.abs(state.player.vx)).toBeGreaterThanOrEqual(last - 1e-9);
          last = Math.abs(state.player.vx);
        }
        expect(last).toBeGreaterThan(3.4);
        step(state, idle);
        expect(state.player.run).toBe(0);
      })
    );
  });
});
