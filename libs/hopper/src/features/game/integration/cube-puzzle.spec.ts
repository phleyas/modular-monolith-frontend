import * as ecs from '../data/world';
import fc from 'fast-check';
import { initialState, tick } from '../sim/game';
import { ZONE_W } from '../../../shared/level/generate';
import { groundPieces } from '../../../shared/level/level';
import { GROUND, widthOf } from '../../../shared/level/constants';
import type { Input } from '../../../shared/level/types';
import { idle, seed, inputs, place, placeCrate, setPlatforms } from '../../../test-helpers';
import type { GameState } from '../data/world';

describe('cube puzzle', () => {
  const room = (levelSeed: number) => {
    const state = initialState(levelSeed);
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
    setPlatforms(state, groundPieces([], widthOf(ecs.session(state))));
    ecs.setHoles(state, []);
    ecs.body(state, ecs.platesOf(state)[0]).y = GROUND - ecs.body(state, ecs.platesOf(state)[0]).h;
    ecs
      .cratesOf(state)
      .forEach((cube, i) =>
        placeCrate(state, cube, {
          x: ecs.body(state, ecs.gateOf(state)).x - 470 + i * 60,
          y: GROUND - ecs.body(state, cube).h,
        })
      );
    return state;
  };
  const stand = (state: GameState, x: number, facing = 1) =>
    place(state, { x, y: GROUND - ecs.body(state, ecs.playerOf(state)).h, vx: 0, vy: 0, ground: true, run: 0, facing });
  const press = (state: GameState, i: Partial<Input> = {}) => {
    tick(state, { ...idle, ...i });
    tick(state, idle);
  };
  const highestJump = (state: GameState) => {
    let top = ecs.body(state, ecs.playerOf(state)).y + ecs.body(state, ecs.playerOf(state)).h;
    tick(state, { ...idle, jump: true });
    for (let frame = 0; frame < 60; frame++) {
      tick(state, idle);
      top = Math.min(top, ecs.body(state, ecs.playerOf(state)).y + ecs.body(state, ecs.playerOf(state)).h);
    }
    return top;
  };

  it('the shelf is out of reach of a plain jump but reachable standing on a cube', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const plain = room(levelSeed);
        stand(plain, ecs.body(plain, ecs.shelfOf(plain)).x - 60);
        expect(highestJump(plain)).toBeGreaterThan(ecs.body(plain, ecs.shelfOf(plain)).y);

        const stepped = room(levelSeed);
        const cube = ecs.cratesOf(stepped)[0];
        placeCrate(stepped, cube, {
          x: ecs.body(stepped, ecs.shelfOf(stepped)).x - 30,
          y: GROUND - ecs.body(stepped, cube).h,
        });
        place(stepped, {
          x: ecs.body(stepped, cube).x,
          y: ecs.body(stepped, cube).y - ecs.body(stepped, ecs.playerOf(stepped)).h,
          vx: 0,
          vy: 0,
          ground: true,
        });
        expect(highestJump(stepped)).toBeLessThan(ecs.body(stepped, ecs.shelfOf(stepped)).y);
      })
    );
  });

  it('the closed gate cannot be passed, even by jumping', () => {
    fc.assert(
      fc.property(seed, fc.integer({ min: 0, max: 60 }), (levelSeed, hold) => {
        const state = room(levelSeed);
        ecs.cratesOf(state).forEach(cube => (ecs.body(state, cube).x = ecs.body(state, ecs.gateOf(state)).x - 470));
        stand(state, ecs.body(state, ecs.gateOf(state)).x - 100);
        for (let frame = 0; frame < 200; frame++)
          tick(state, { ...idle, right: true, jump: (frame + hold) % 60 === 0 });
        expect(ecs.body(state, ecs.playerOf(state)).x + ecs.body(state, ecs.playerOf(state)).w).toBeLessThanOrEqual(
          ecs.body(state, ecs.gateOf(state)).x
        );
        expect(ecs.session(state).open).toBe(false);
      })
    );
  });

  it('a cube can be picked up, carried and dropped in front of you', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = room(levelSeed);
        const cube = ecs.cratesOf(state)[0];
        stand(state, ecs.body(state, cube).x + 2);
        press(state, { grab: true });
        expect(ecs.crate(state, cube).held).toBe(true);
        expect(ecs.crate(state, ecs.cratesOf(state)[1]).held).toBe(false);
        for (let frame = 0; frame < 20; frame++) tick(state, { ...idle, left: true, grab: false });
        expect(ecs.body(state, cube).y + ecs.body(state, cube).h).toBeLessThanOrEqual(
          ecs.body(state, ecs.playerOf(state)).y
        );
        press(state, { grab: true });
        expect(ecs.crate(state, cube).held).toBe(false);
        for (let frame = 0; frame < 30; frame++) tick(state, idle);
        expect(ecs.body(state, cube).y + ecs.body(state, cube).h).toBe(GROUND);
      })
    );
  });

  it('the gate opens only when both plates carry a cube, and taking the key then wins', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = room(levelSeed);
        const [a, b] = ecs.cratesOf(state);
        placeCrate(state, a, {
          x: ecs.body(state, ecs.platesOf(state)[0]).x + 4,
          y: ecs.body(state, ecs.platesOf(state)[0]).y - ecs.body(state, a).h,
        });
        stand(state, 50);
        tick(state, idle);
        expect(ecs.session(state).open).toBe(false);
        placeCrate(state, b, {
          x: ecs.body(state, ecs.platesOf(state)[1]).x + 4,
          y: ecs.body(state, ecs.platesOf(state)[1]).y - ecs.body(state, b).h,
        });
        for (let frame = 0; frame < 30; frame++) tick(state, idle);
        expect(ecs.session(state).open).toBe(true);
        stand(state, ecs.body(state, ecs.gateOf(state)).x - 60);
        for (let frame = 0; frame < 60; frame++) tick(state, { ...idle, right: true });
        expect(ecs.body(state, ecs.playerOf(state)).x).toBeGreaterThan(
          ecs.body(state, ecs.gateOf(state)).x + ecs.body(state, ecs.gateOf(state)).w
        );
      })
    );
  });

  it('cubes never leave the level and always rest on something', () => {
    fc.assert(
      fc.property(seed, inputs, (levelSeed, inputList) => {
        const state = room(levelSeed);
        for (const i of inputList) {
          tick(state, i);
          for (const cube of ecs.cratesOf(state)) {
            expect(ecs.body(state, cube).x).toBeGreaterThanOrEqual(ecs.body(state, ecs.gateOf(state)).x - ZONE_W - 30);
            expect(ecs.body(state, cube).x + ecs.body(state, cube).w).toBeLessThanOrEqual(widthOf(ecs.session(state)));
            expect(ecs.body(state, cube).y + ecs.body(state, cube).h).toBeLessThanOrEqual(GROUND);
          }
        }
      })
    );
  });
});
