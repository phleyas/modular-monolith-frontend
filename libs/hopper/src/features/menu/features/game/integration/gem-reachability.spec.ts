import fc from 'fast-check';
import { initialState, step } from '../game';
import type { GameState } from '../../../../../shared/data/types';
import { idle, seed } from '../../../../../test-helpers';
import { runs } from '../../../../../test-runs';

// from just under each gem: climbing the rock face it sits by, or jumping from the floor under it
const collects = (base: GameState, i: number) => {
  const gem = base.coins[i];
  const faceRight = base.platforms.some(rock => rock.kind === 'rock' && rock.x === gem.x + gem.w + 4);
  const faceLeft = base.platforms.some(rock => rock.kind === 'rock' && rock.x + rock.w === gem.x - 4);
  const dir = (faceRight ? 1 : 0) - (faceLeft ? 1 : 0);
  const tries = [...(dir ? [-1] : []), 0, 4, 8, 14, 20];
  return tries.some(hold => {
    const state = structuredClone(base);
    const player = state.player;
    const climbing = hold < 0;
    Object.assign(player, { x: gem.x + gem.w / 2 - player.w / 2, y: gem.y - 10, vx: 0, vy: 0, facing: dir || 1 });
    if (climbing) Object.assign(player, { x: dir > 0 ? gem.x + gem.w + 4 - player.w : gem.x - 4, y: gem.y + 60 });
    for (let frame = 0; frame < 120 && !state.coins[i].got; frame++)
      step(
        state,
        climbing
          ? { ...idle, right: dir > 0, left: dir < 0, jump: frame > 2 }
          : { ...idle, jump: frame > 40 && frame < 40 + hold }
      );
    return state.coins[i].got;
  });
};

describe('gem reachability', () => {
  it('every gem in a random level can be collected, none is buried in rock, a block or the gate', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        state.enemies = [];
        state.holes = [];
        state.coins.forEach((gem, i) => expect({ gem, ok: collects(state, i) }).toEqual({ gem, ok: true }));
      }),
      { numRuns: runs(20) }
    );
  });
});
