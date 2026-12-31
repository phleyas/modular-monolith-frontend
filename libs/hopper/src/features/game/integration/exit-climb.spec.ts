import * as ecs from '../data/world';
import { initialState, tick } from '../sim/game';
import { caveLevel } from '../../../shared/level/generate';
import { CELL, SPUR } from '../../../shared/level/cave';
import { GROUND } from '../../../shared/level/constants';
import { idle, place } from '../../../test-helpers';
import { runs } from '../../../test-runs';

const bare = (levelSeed: number) => {
  const level = caveLevel(levelSeed);
  const state = initialState(levelSeed, level);
  ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
  ecs.setHoles(state, []);
  return { level, state };
};

describe('climbing', () => {
  it('gets out of the exit shaft by holding right and jump from the strip beside it', () => {
    const stuck: number[] = [];
    for (let levelSeed = 0; levelSeed < runs(40); levelSeed++) {
      const { level, state } = bare(levelSeed);
      place(state, { x: (level.exitX ?? 0) + CELL.w - 70, y: GROUND - 30, vx: 0, vy: 0, ground: true, facing: 1 });
      for (let frame = 0; frame < 2500 && ecs.session(state).status === 'play'; frame++)
        tick(state, { ...idle, right: true, jump: true });
      if (ecs.session(state).travel?.realm !== 'open') stuck.push(levelSeed);
    }
    expect(stuck).toEqual([]);
  }, 120000);

  it('does not grip the far side of a hanging rock, where a ceiling stops the climb and the hero would hang for ever', () => {
    const stuck: string[] = [];
    for (let levelSeed = 0; levelSeed < runs(30); levelSeed++) {
      const { level, state } = bare(levelSeed);
      for (const spur of level.platforms.filter(platform => platform.kind === 'rock' && platform.w === SPUR.w)) {
        // the climbable side is the one in the opening; this is the other one, under the rock beside it
        const side = (spur.x + spur.w) % CELL.w === 0 ? 1 : -1;
        place(state, {
          x: side > 0 ? spur.x - 70 : spur.x + spur.w + 46,
          y: GROUND - 30,
          vx: 0,
          vy: 0,
          ground: true,
          facing: side,
          hang: 0,
          cling: 0,
        });
        place(state, { climb: undefined });
        let longest = 0;
        for (let frame = 0; frame < 200; frame++) {
          tick(state, { ...idle, right: side > 0, left: side < 0, jump: true });
          longest = Math.max(longest, ecs.cling(state, ecs.playerOf(state))?.frames ?? 0);
        }
        if (longest > 100) stuck.push(`${levelSeed}@${spur.x}`);
      }
    }
    expect(stuck).toEqual([]);
  }, 120000);
});
