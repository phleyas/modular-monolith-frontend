import * as ecs from '../data/world';
import fc from 'fast-check';
import { initialState, tick } from '../sim/game';
import { groundPieces } from '../../../shared/level/level';
import { widthOf } from '../../../shared/level/constants';
import { overlaps } from '../../../shared/level/rules';
import { idle, seed, place, setPlatforms } from '../../../test-helpers';

describe('gem collection', () => {
  it('a gem overlapping the player is collected', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
        setPlatforms(state, groundPieces([], widthOf(ecs.session(state))));
        fc.pre(ecs.gemsOf(state).length > 0);
        const gem = ecs.gemsOf(state)[0];
        place(state, { x: ecs.body(state, gem).x, y: ecs.body(state, gem).y });
        tick(state, idle);
        expect(overlaps(ecs.body(state, ecs.playerOf(state)), ecs.body(state, gem)) || ecs.pickup(state, gem).got).toBe(
          true
        );
        expect(ecs.pickup(state, gem).got).toBe(true);
      })
    );
  });
});
