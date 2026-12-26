import fc from 'fast-check';
import { initialState, tick } from '../game';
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
            tick(state, { ...idle, right: true, jump: player.ground && player.x + player.w > edge - 8 });
          expect(state.status).toBe('play');
          expect(player.x).toBeGreaterThanOrEqual(floor[i].x);

          Object.assign(player, { x: edge - 160, y: GROUND - player.h, vx: 0, vy: 0, ground: true, run: 0, hang: 0 });
          state.cubes[0].held = false;
          for (let frame = 0; frame < 300 && state.status === 'play'; frame++) tick(state, { ...idle, right: true });
          expect(state.status).toBe('dead');
        }
      })
    );
    expect([...counts].sort()).toEqual([0, 1, 2, 3]);
  });

  it('a cube dropped into a pit hops back up onto the nearer edge', () => {
    const state = initialState(0);
    state.enemies = [];
    state.holes = [];
    state.platforms = groundPieces([{ x: 600, w: 120 }]);
    const cube = state.cubes[0];
    for (const [x, side] of [
      [610, 'left'],
      [680, 'right'],
    ] as const) {
      Object.assign(cube, { x, y: GROUND - 200, vy: 0, held: false });
      for (let frame = 0; frame < 300; frame++) tick(state, idle);
      expect(cube.y + cube.h).toBe(GROUND);
      if (side === 'left') expect(cube.x + cube.w).toBeLessThanOrEqual(600);
      else expect(cube.x).toBeGreaterThanOrEqual(720);
    }
  });

  it('a cube hopping out of a pit never shoves the player standing at its edge', () => {
    const state = initialState(0);
    state.enemies = [];
    state.holes = [];
    state.platforms = groundPieces([{ x: 600, w: 120 }]);
    const player = state.player;
    Object.assign(player, { x: 574, y: GROUND - player.h, vx: 0, vy: 0, ground: true });
    const cube = state.cubes[0];
    Object.assign(cube, { x: 610, y: GROUND - 200, vy: 0, held: false });
    for (let frame = 0; frame < 300; frame++) {
      tick(state, idle);
      expect(player.x).toBe(574);
      expect(player.y + player.h).toBe(GROUND);
    }
    expect(state.status).toBe('play');
    expect(cube.y + cube.h).toBe(GROUND);
  });
});
