import * as ecs from '../data/world';
import fc from 'fast-check';
import { initialState, tick } from '../sim/game';
import type { GameState } from '../data/world';
import { idle, seed, place } from '../../../test-helpers';
import { runs } from '../../../test-runs';

// from just under each gem: climbing the rock face it sits by, or jumping from the floor under it
const collects = (base: GameState, i: number) => {
  const gem = ecs.gemsOf(base)[i];
  const faceRight = ecs
    .platformsOf(base)
    .some(
      rock =>
        ecs.surface(base, rock).kind === 'rock' &&
        ecs.body(base, rock).x === ecs.body(base, gem).x + ecs.body(base, gem).w + 4
    );
  const faceLeft = ecs
    .platformsOf(base)
    .some(
      rock =>
        ecs.surface(base, rock).kind === 'rock' &&
        ecs.body(base, rock).x + ecs.body(base, rock).w === ecs.body(base, gem).x - 4
    );
  const dir = (faceRight ? 1 : 0) - (faceLeft ? 1 : 0);
  const tries = [...(dir ? [-1] : []), 0, 4, 8, 14, 20];
  return tries.some(hold => {
    const state = structuredClone(base);
    const climbing = hold < 0;
    place(state, {
      x: ecs.body(state, gem).x + ecs.body(state, gem).w / 2 - ecs.body(state, ecs.playerOf(state)).w / 2,
      y: ecs.body(state, gem).y - 10,
      vx: 0,
      vy: 0,
      facing: dir || 1,
    });
    if (climbing)
      place(state, {
        x:
          dir > 0
            ? ecs.body(state, gem).x + ecs.body(state, gem).w + 4 - ecs.body(state, ecs.playerOf(state)).w
            : ecs.body(state, gem).x - 4,
        y: ecs.body(state, gem).y + 60,
      });
    for (let frame = 0; frame < 120 && !ecs.pickup(state, ecs.gemsOf(state)[i]).got; frame++)
      tick(
        state,
        climbing
          ? { ...idle, right: dir > 0, left: dir < 0, jump: frame > 2 }
          : { ...idle, jump: frame > 40 && frame < 40 + hold }
      );
    return ecs.pickup(state, ecs.gemsOf(state)[i]).got;
  });
};

describe('gem reachability', () => {
  it('every gem in a random level can be collected, none is buried in rock, a block or the gate', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
        ecs.setHoles(state, []);
        ecs.gemsOf(state).forEach((gem, i) => expect({ gem, ok: collects(state, i) }).toEqual({ gem, ok: true }));
      }),
      { numRuns: runs(20) }
    );
  });
});
