import fc from 'fast-check';
import { initialState, tick } from '../game';
import { ZONE_W } from '../../../../../shared/data/generate';
import { groundPieces } from '../../../../../shared/data/level';
import { GROUND, widthOf } from '../../../../../shared/data/constants';
import type { GameState, Input } from '../../../../../shared/data/types';
import { idle, seed, inputs } from '../../../../../test-helpers';

describe('cube puzzle', () => {
  const room = (levelSeed: number) => {
    const state = initialState(levelSeed);
    state.enemies = [];
    state.platforms = groundPieces([], widthOf(state));
    state.holes = [];
    state.plates[0].y = GROUND - state.plates[0].h;
    state.cubes.forEach((cube, i) => Object.assign(cube, { x: state.gate.x - 470 + i * 60, y: GROUND - cube.h }));
    return state;
  };
  const place = (state: GameState, x: number, facing = 1) =>
    Object.assign(state.player, { x, y: GROUND - state.player.h, vx: 0, vy: 0, ground: true, run: 0, facing });
  const press = (state: GameState, i: Partial<Input> = {}) => {
    tick(state, { ...idle, ...i });
    tick(state, idle);
  };
  const highestJump = (state: GameState) => {
    const player = state.player;
    let top = player.y + player.h;
    tick(state, { ...idle, jump: true });
    for (let frame = 0; frame < 60; frame++) {
      tick(state, idle);
      top = Math.min(top, player.y + player.h);
    }
    return top;
  };

  it('the shelf is out of reach of a plain jump but reachable standing on a cube', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const plain = room(levelSeed);
        place(plain, plain.shelf.x - 60);
        expect(highestJump(plain)).toBeGreaterThan(plain.shelf.y);

        const stepped = room(levelSeed);
        const cube = stepped.cubes[0];
        Object.assign(cube, { x: stepped.shelf.x - 30, y: GROUND - cube.h });
        Object.assign(stepped.player, { x: cube.x, y: cube.y - stepped.player.h, vx: 0, vy: 0, ground: true });
        expect(highestJump(stepped)).toBeLessThan(stepped.shelf.y);
      })
    );
  });

  it('the closed gate cannot be passed, even by jumping', () => {
    fc.assert(
      fc.property(seed, fc.integer({ min: 0, max: 60 }), (levelSeed, hold) => {
        const state = room(levelSeed);
        state.cubes.forEach(cube => (cube.x = state.gate.x - 470));
        place(state, state.gate.x - 100);
        for (let frame = 0; frame < 200; frame++)
          tick(state, { ...idle, right: true, jump: (frame + hold) % 60 === 0 });
        expect(state.player.x + state.player.w).toBeLessThanOrEqual(state.gate.x);
        expect(state.open).toBe(false);
      })
    );
  });

  it('a cube can be picked up, carried and dropped in front of you', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = room(levelSeed);
        const cube = state.cubes[0];
        place(state, cube.x + 2);
        press(state, { grab: true });
        expect(cube.held).toBe(true);
        expect(state.cubes[1].held).toBe(false);
        for (let frame = 0; frame < 20; frame++) tick(state, { ...idle, left: true, grab: false });
        expect(cube.y + cube.h).toBeLessThanOrEqual(state.player.y);
        press(state, { grab: true });
        expect(cube.held).toBe(false);
        for (let frame = 0; frame < 30; frame++) tick(state, idle);
        expect(cube.y + cube.h).toBe(GROUND);
      })
    );
  });

  it('the gate opens only when both plates carry a cube, and taking the key then wins', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = room(levelSeed);
        const [a, b] = state.cubes;
        Object.assign(a, { x: state.plates[0].x + 4, y: state.plates[0].y - a.h });
        place(state, 50);
        tick(state, idle);
        expect(state.open).toBe(false);
        Object.assign(b, { x: state.plates[1].x + 4, y: state.plates[1].y - b.h });
        for (let frame = 0; frame < 30; frame++) tick(state, idle);
        expect(state.open).toBe(true);
        place(state, state.gate.x - 60);
        for (let frame = 0; frame < 60; frame++) tick(state, { ...idle, right: true });
        expect(state.player.x).toBeGreaterThan(state.gate.x + state.gate.w);
      })
    );
  });

  it('cubes never leave the level and always rest on something', () => {
    fc.assert(
      fc.property(seed, inputs, (levelSeed, inputList) => {
        const state = room(levelSeed);
        for (const i of inputList) {
          tick(state, i);
          for (const cube of state.cubes) {
            expect(cube.x).toBeGreaterThanOrEqual(state.gate.x - ZONE_W - 30);
            expect(cube.x + cube.w).toBeLessThanOrEqual(widthOf(state));
            expect(cube.y + cube.h).toBeLessThanOrEqual(GROUND);
          }
        }
      })
    );
  });
});
