import * as ecs from '../data/world';
import { initialState, tick } from '../sim/game';
import { levelOf } from '../../../shared/level/generate';
import { GROUND } from '../../../shared/level/constants';
import { idle } from '../../../test-helpers';
import { runs } from '../../../test-runs';

describe('arriving out of a pit', () => {
  it('rises out of a void pit in the open floor and settles on its edge, without travelling', () => {
    let emerged = 0;
    for (let levelSeed = 0; levelSeed < runs(300); levelSeed++) {
      const x = (levelSeed * 97) % 9000;
      const level = levelOf('open', levelSeed, x);
      // a level with no bare floor in front of the gate for a pit has the hero stand instead
      if (!level.emerge) continue;
      emerged++;
      const pit = level.pits?.find(({ x: from, w }) => from <= (level.spawnX ?? -1) && (level.spawnX ?? 0) < from + w);
      expect({ levelSeed, pit: pit?.kind }).toEqual({ levelSeed, pit: 'void' });
      const state = initialState(levelSeed, level);
      for (let frame = 0; frame < 120; frame++) {
        tick(state, idle);
        expect({ levelSeed, status: ecs.session(state).status }).toEqual({ levelSeed, status: 'play' });
      }
      const hero = ecs.body(state, ecs.playerOf(state));
      expect({ levelSeed, grounded: ecs.grounded(state, ecs.playerOf(state)).on, feet: hero.y + hero.h }).toEqual({
        levelSeed,
        grounded: true,
        feet: GROUND,
      });
      const { x: from = 0, w = 0 } = pit ?? {};
      expect({ levelSeed, inside: hero.x >= from && hero.x + hero.w <= from + w }).toEqual({
        levelSeed,
        inside: false,
      });
    }
    expect(emerged).toBeGreaterThan(runs(300) * 0.95);
  });
});
