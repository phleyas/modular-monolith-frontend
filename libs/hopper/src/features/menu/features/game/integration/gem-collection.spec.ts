import fc from 'fast-check';
import { initialState, step } from '../game';
import { groundPieces } from '../../../../../shared/data/level';
import { widthOf } from '../../../../../shared/data/constants';
import { overlaps } from '../../../../../shared/data/rules';
import { idle, seed } from '../../../../../test-helpers';

describe('gem collection', () => {
  it('a gem overlapping the player is collected', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        state.enemies = [];
        state.platforms = groundPieces([], widthOf(state));
        fc.pre(state.coins.length > 0);
        const gem = state.coins[0];
        Object.assign(state.player, { x: gem.x, y: gem.y });
        step(state, idle);
        expect(overlaps(state.player, gem) || gem.got).toBe(true);
        expect(gem.got).toBe(true);
      })
    );
  });
});
