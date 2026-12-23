import fc from 'fast-check';
import { initialState, step } from '../game';
import { GROUND } from '../../../../../shared/data/constants';
import { overlaps } from '../../../../../shared/data/rules';
import type { Box, GameState } from '../../../../../shared/data/types';
import { idle, seed, jumpLands } from '../../../../../test-helpers';
import { runs } from '../../../../../test-runs';

describe('puzzle solvability', () => {
  it('every puzzle is solvable with real moves and the level can then be won', () => {
    const goTo = (state: GameState, x: number, y: number, done: () => boolean) => {
      stand(state, x, y);
      for (let frame = 0; frame < 30 && !done(); frame++) step(state, idle);
      expect(done()).toBe(true);
    };
    const stand = (state: GameState, x: number, floorY: number, facing = 1) =>
      Object.assign(state.player, { x, y: floorY - state.player.h, vx: 0, vy: 0, ground: true, facing, hang: 0 });
    const grab = (state: GameState) => {
      step(state, { ...idle, grab: true });
      for (let frame = 0; frame < 20; frame++) step(state, idle);
    };
    const carry = (state: GameState, box: Box, x: number, floorY: number) => {
      stand(state, box.x + 2, box.y + box.h);
      grab(state);
      expect(box).toMatchObject({ held: true });
      stand(state, x - 26, floorY);
      grab(state);
      expect(box).toMatchObject({ held: false });
    };
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        state.enemies = [];
        const { shelf, plates } = state;
        const [upper, stepCube] = state.cubes;
        carry(state, stepCube, shelf.x - 32, GROUND);
        expect(stepCube.y + stepCube.h).toBe(GROUND);
        stand(state, upper.x + 2, upper.y + upper.h);
        grab(state);
        const onShelf = Array.from({ length: 60 }, (_, h) => h).some(h =>
          jumpLands(state, stepCube.y, stepCube.x, h, 1, shelf)
        );
        expect(onShelf).toBe(true);
        expect(upper.held).toBe(true);
        stand(state, plates[1].x - 26, shelf.y);
        grab(state);
        expect(overlaps(upper, plates[1])).toBe(true);
        const plateTop = plates[0].y + plates[0].h;
        if (plateTop !== GROUND) {
          stepCube.held = true;
          const block = state.platforms.find(
            platform => platform.y === plateTop && platform.x <= plates[0].x && plates[0].x <= platform.x + platform.w
          );
          if (!block) throw new Error('plate floats');
          const hops = Array.from({ length: 60 }, (_, h) => h);
          expect(hops.some(h => jumpLands(state, GROUND, block.x - 80, h, 1, block))).toBe(true);
          stepCube.held = false;
        }
        carry(state, stepCube, plates[0].x, plateTop);
        for (let frame = 0; frame < 30; frame++) step(state, idle);
        expect(state.open).toBe(true);
        goTo(state, state.key.x, state.key.y + 40, () => state.key.got);
        goTo(state, state.portalX + 20, state.portalY, () => state.status === 'win');
      }),
      { numRuns: runs(300) }
    );
  });
});
