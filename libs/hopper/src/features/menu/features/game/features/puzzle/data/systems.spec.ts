import fc from 'fast-check';
import { GROUND, LEVEL_W } from '../../../../../../../shared/data/constants';
import type { Box, GameState } from '../../../../../../../shared/data/types';
import { isPushing, overlaps } from '../../../../../../../shared/data/rules';
import * as ecs from '../../../../../../../shared/ecs/world';
import { grabAction, MAX_HELD, platesPressed, cubeSystem } from './systems';

const box = (x: number, y: number, w = 28, h = 28): Box => ({ x, y, w, h });
const stateWith = (cube: Box & { held?: boolean; vy?: number }, extra: Partial<GameState> = {}) =>
  ({
    player: { x: 100, y: GROUND - 40, w: 24, h: 40, vx: 0, facing: 1 },
    platforms: [{ x: 0, y: GROUND, w: 4000, h: 30, kind: 'ground' }],
    shelf: box(3000, 500, 100, 16),
    gate: box(3500, 0, 16, GROUND),
    plates: [box(300, GROUND - 6, 40, 6)],
    cubes: [{ vy: 0, held: false, ...cube }],
    open: false,
    grabbed: false,
    ...extra,
  }) as unknown as GameState;

describe('puzzle rules', () => {
  it('a cube falls onto the floor and rests there', () => {
    const state = stateWith(box(600, GROUND - 200));
    for (let i = 0; i < 100; i++) cubeSystem(ecs.simOf(state), false);
    expect(state.cubes[0].y + state.cubes[0].h).toBe(GROUND);
  });

  it('grabbing next to a cube picks it up, grabbing again drops it in front', () => {
    const state = stateWith(box(110, GROUND - 28));
    cubeSystem(ecs.simOf(state), true);
    expect(state.cubes[0].held).toBe(true);
    cubeSystem(ecs.simOf(state), false);
    cubeSystem(ecs.simOf(state), true);
    expect(state.cubes[0].held).toBe(false);
    expect(state.cubes[0].x).toBeGreaterThan(state.player.x);
  });

  it('a held grab does not toggle again until the button is released', () => {
    const state = stateWith(box(110, GROUND - 28));
    cubeSystem(ecs.simOf(state), true);
    cubeSystem(ecs.simOf(state), true);
    expect(state.cubes[0].held).toBe(true);
  });

  it('a cube that falls out of the level comes back beside the shelf', () => {
    const state = stateWith(box(600, 5000));
    cubeSystem(ecs.simOf(state), false);
    expect(state.cubes[0].x).toBeLessThan(state.shelf.x);
  });

  it('plates are pressed only when every plate carries a resting cube', () => {
    const state = stateWith(box(305, GROUND - 28));
    expect(platesPressed(ecs.simOf(state))).toBe(true);
    state.cubes[0].held = true;
    expect(platesPressed(ecs.simOf(state))).toBe(false);
  });

  it('marks the player as pushing only while walking into a cube', () => {
    const state = stateWith(box(120, GROUND - 28));
    Object.assign(state.player, { vx: 2 });
    cubeSystem(ecs.simOf(state), false);
    expect(isPushing(state.player)).toBe(true);
    Object.assign(state.player, { vx: 0 });
    cubeSystem(ecs.simOf(state), false);
    expect(isPushing(state.player)).toBe(false);
  });

  it('a cube is never pushed or dropped into the other player', () => {
    const state = stateWith(box(122, GROUND - 28));
    const other = box(150, GROUND - 40, 24, 40);
    Object.assign(state.player, { vx: 2 });
    cubeSystem(ecs.simOf(state), false, [other]);
    expect(state.cubes[0].x).toBe(122);
    Object.assign(state.player, { vx: 0 });
    state.cubes[0].held = true;
    cubeSystem(ecs.simOf(state), true, [{ ...other, x: 126 }]);
    expect(state.cubes[0].held).toBe(true);
  });

  it('grabbing a stack of two cubes lifts both; away from other cubes, each grab drops one', () => {
    const state = stateWith(box(110, GROUND - 28));
    state.cubes.push({ ...box(112, GROUND - 56), vy: 0, held: false });
    const [bottom, top] = state.cubes;
    const press = () => {
      cubeSystem(ecs.simOf(state), true);
      cubeSystem(ecs.simOf(state), false);
    };
    press();
    expect(bottom.held && top.held).toBe(true);
    expect(top.y + top.h).toBe(bottom.y);
    expect(bottom.y + bottom.h).toBe(state.player.y - 2);
    press();
    expect([bottom.held, top.held]).toEqual([true, false]);
    expect(bottom.y + bottom.h).toBe(state.player.y - 2);
    state.player.x = 400;
    press();
    expect(bottom.held).toBe(false);
  });

  it('holding one cube, grabbing next to the cube just dropped picks it back up instead of stacking onto it', () => {
    const state = stateWith(box(110, GROUND - 28));
    state.cubes.push({ ...box(112, GROUND - 56), vy: 0, held: false });
    const press = () => {
      cubeSystem(ecs.simOf(state), true);
      cubeSystem(ecs.simOf(state), false);
    };
    press();
    press();
    for (let i = 0; i < 10; i++) cubeSystem(ecs.simOf(state), false);
    press();
    expect(state.cubes.every(cube => cube.held)).toBe(true);
  });

  it('grabbing a lone cube next to another leaves the other one alone', () => {
    const state = stateWith(box(110, GROUND - 28));
    state.cubes.push({ ...box(200, GROUND - 28), vy: 0, held: false });
    cubeSystem(ecs.simOf(state), true);
    expect(state.cubes.map(cube => cube.held)).toEqual([true, false]);
  });

  it('lifts at most two cubes off a taller stack, the bottom two', () => {
    const state = stateWith(box(110, GROUND - 28));
    state.cubes.push(
      { ...box(110, GROUND - 56), vy: 0, held: false },
      { ...box(110, GROUND - 84), vy: 0, held: false }
    );
    cubeSystem(ecs.simOf(state), true);
    expect(state.cubes.map(cube => cube.held)).toEqual([true, true, false]);
  });

  it('a cube dropped onto another rests on top of it', () => {
    const state = stateWith(box(600, GROUND - 28));
    state.cubes.push({ ...box(605, GROUND - 120), vy: 0, held: false });
    for (let i = 0; i < 60; i++) cubeSystem(ecs.simOf(state), false);
    expect(state.cubes[1].y + state.cubes[1].h).toBe(state.cubes[0].y);
  });

  it('holding one cube, grabbing next to another adds it on top; with two held a grab drops the top one', () => {
    const state = stateWith(box(110, GROUND - 28));
    state.cubes.push({ ...box(120, GROUND - 28), vy: 0, held: false });
    const press = () => {
      cubeSystem(ecs.simOf(state), true);
      cubeSystem(ecs.simOf(state), false);
    };
    press();
    expect(state.cubes.filter(cube => cube.held)).toHaveLength(1);
    press();
    const held = state.cubes.filter(cube => cube.held).sort((a, b) => b.y - a.y);
    expect(held).toHaveLength(2);
    expect(held[1].y + held[1].h).toBe(held[0].y);
    state.player.x = 400;
    press();
    expect(held.map(cube => cube.held)).toEqual([true, false]);
  });

  it('standing on a cube, grabbing lifts it from under the feet', () => {
    const state = stateWith(box(100, GROUND - 28));
    state.player.y = GROUND - 28 - state.player.h;
    cubeSystem(ecs.simOf(state), true);
    expect(state.cubes[0].held).toBe(true);
  });

  it('grabAction says what a grab press would do: pick up while a free cube is in reach and there is room, else drop', () => {
    const state = stateWith(box(110, GROUND - 28));
    state.cubes.push({ ...box(120, GROUND - 28), vy: 0, held: false });
    expect(grabAction(ecs.simOf(state))).toBe('grab');
    cubeSystem(ecs.simOf(state), true);
    cubeSystem(ecs.simOf(state), false);
    expect(grabAction(ecs.simOf(state))).toBe('grab');
    cubeSystem(ecs.simOf(state), true);
    expect(grabAction(ecs.simOf(state))).toBe('drop');
  });

  it('for any walking and grabbing, at most MAX_HELD cubes are held, stacked on the head, and free cubes stay in the level and out of solids', () => {
    const step = fc.record({ vx: fc.constantFrom(-3, 0, 3), grab: fc.boolean() });
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 40, max: 600 }), { minLength: 1, maxLength: 4 }),
        fc.array(step, { maxLength: 150 }),
        (xs, steps) => {
          const state = stateWith(box(xs[0], GROUND - 28));
          for (const x of xs.slice(1)) state.cubes.push({ ...box(x, GROUND - 200), vy: 0, held: false });
          for (const { vx, grab } of steps) {
            Object.assign(state.player, { vx, x: Math.min(Math.max(state.player.x + vx, 0), 900) });
            cubeSystem(ecs.simOf(state), grab);
            const held = state.cubes.filter(cube => cube.held).sort((a, b) => b.y - a.y);
            expect(held.length).toBeLessThanOrEqual(MAX_HELD);
            let top = state.player.y - 2;
            for (const cube of held) {
              expect(cube.y + cube.h).toBe(top);
              top = cube.y;
            }
            for (const cube of state.cubes.filter(cube => !cube.held)) {
              expect(cube.x).toBeGreaterThanOrEqual(0);
              expect(cube.x + cube.w).toBeLessThanOrEqual(LEVEL_W);
              expect(cube.y + cube.h).toBeLessThanOrEqual(GROUND);
              expect(overlaps(cube, state.gate)).toBe(false);
            }
          }
        }
      )
    );
  });

  it('grabAction is drop exactly when holding cubes and the next press would not pick one up', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 400 }), fc.integer({ min: 0, max: MAX_HELD + 1 }), (x, presses) => {
        const state = stateWith(box(x, GROUND - 28));
        state.cubes.push({ ...box(x + 10, GROUND - 28), vy: 0, held: false });
        for (let i = 0; i < presses; i++) {
          cubeSystem(ecs.simOf(state), true);
          cubeSystem(ecs.simOf(state), false);
        }
        const held = state.cubes.filter(cube => cube.held).length;
        const action = grabAction(ecs.simOf(state));
        cubeSystem(ecs.simOf(state), true);
        const after = state.cubes.filter(cube => cube.held).length;
        expect(action === 'drop').toBe(held > 0 && after <= held);
      })
    );
  });
});
