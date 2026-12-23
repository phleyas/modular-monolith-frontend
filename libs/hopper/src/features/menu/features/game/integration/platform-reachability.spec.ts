import fc from 'fast-check';
import { initialState } from '../game';
import { MOVERS } from '../../../../../shared/data/level';
import { GROUND } from '../../../../../shared/data/constants';
import { seed, jumpLands } from '../../../../../test-helpers';
import { runs } from '../../../../../test-runs';

describe('platform reachability', () => {
  it('every platform is reachable by a real jump from the previous one (or the ground)', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        state.enemies = [];
        // judge moving platforms at their rest spot; in play the player can wait for them to come back
        for (const platform of state.platforms) if (MOVERS[platform.kind]) platform.kind = 'stone';
        const steps = [
          { x: -1000, y: GROUND, w: 0, h: 0 },
          ...state.platforms.filter(platform => platform.kind !== 'ground'),
        ];
        for (const block of state.platforms.filter(platform => platform.kind === 'ground' && platform.y < GROUND)) {
          const up = Array.from({ length: 60 }, (_, hold) => hold).some(h =>
            jumpLands(state, GROUND, block.x - 80, h, 1, block)
          );
          expect(up).toBe(true);
        }
        for (let i = 1; i < steps.length; i++) {
          const first = i === 1 || steps[i].x - steps[i - 1].x - steps[i - 1].w > 200;
          const fromY = first ? GROUND : steps[i - 1].y;
          const x = first ? steps[i].x - 80 : steps[i - 1].x + steps[i - 1].w - 24;
          const ok = Array.from({ length: 60 }, (_, hold) => hold).some(h =>
            jumpLands(state, fromY, x, h, 1, steps[i])
          );
          expect(ok).toBe(true);
        }
      }),
      { numRuns: runs(100) }
    );
  });
});
