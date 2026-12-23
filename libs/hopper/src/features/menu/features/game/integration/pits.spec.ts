import fc from 'fast-check';
import { initialState, step } from '../game';
import { groundPieces, isFloor } from '../../../../../shared/data/level';
import { GROUND } from '../../../../../shared/data/constants';
import { idle, seed } from '../../../../../test-helpers';

describe('pits', () => {
  it('cuts deadly pits into the floor: walking in kills, a running jump clears them, even carrying a cube', () => {
    const counts = new Set<number>();
    fc.assert(
      fc.property(seed, fc.boolean(), (levelSeed, carrying) => {
        const state = initialState(levelSeed);
        state.enemies = [];
        state.holes = [];
        state.key.x = -100;
        const floor = state.platforms.filter(isFloor);
        counts.add(Math.min(floor.length - 1, 3));
        const player = state.player;
        for (let i = 1; i < floor.length; i++) {
          const edge = floor[i - 1].x + floor[i - 1].w;
          expect(floor[i].x - edge).toBeGreaterThanOrEqual(96);
          expect(floor[i].x - edge).toBeLessThanOrEqual(136);
          state.status = 'play';
          Object.assign(player, { x: edge - 160, y: GROUND - player.h, vx: 0, vy: 0, ground: true, run: 0, hang: 0 });
          state.cubes[0].held = carrying;
          for (let frame = 0; frame < 200 && player.x < floor[i].x + 20; frame++)
            step(state, { ...idle, right: true, jump: player.ground && player.x + player.w > edge - 8 });
          expect(state.status).toBe('play');
          expect(player.x).toBeGreaterThanOrEqual(floor[i].x);

          Object.assign(player, { x: edge - 160, y: GROUND - player.h, vx: 0, vy: 0, ground: true, run: 0, hang: 0 });
          state.cubes[0].held = false;
          for (let tick = 0; tick < 300 && state.status === 'play'; tick++) step(state, { ...idle, right: true });
          expect(state.status).toBe('dead');
        }
      })
    );
    expect([...counts].sort()).toEqual([0, 1, 2, 3]);
  });

  it('a cube dropped into a pit comes back next to the shelf', () => {
    const state = initialState(0);
    state.enemies = [];
    state.platforms = groundPieces([{ x: 600, w: 100 }]);
    const cube = state.cubes[0];
    Object.assign(cube, { x: 630, y: GROUND - 200, vy: 0, held: false });
    for (let frame = 0; frame < 200; frame++) step(state, idle);
    expect(cube.x).toBeLessThan(state.shelf.x);
    expect(cube.y + cube.h).toBeLessThanOrEqual(GROUND);
  });
});
