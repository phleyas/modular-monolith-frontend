import fc from 'fast-check';
import { initialState, step } from '../game';
import { GROUND } from '../../../../../shared/data/constants';
import { idle, seed } from '../../../../../test-helpers';

describe('player movement', () => {
  it('a player embedded in a wide solid is settled on top, not flung sideways across it', () => {
    const state = initialState(1);
    state.enemies = [];
    state.holes = [];
    state.platforms = [{ x: 0, y: GROUND, w: 4800, h: 30, kind: 'ground' }];
    Object.assign(state.player, { x: 1054, y: GROUND - 20, vx: 0, vy: 0, ground: false, hang: 0 });
    step(state, idle);
    expect(state.player.x).toBe(1054);
    expect(state.player.y + state.player.h).toBe(GROUND);
  });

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
