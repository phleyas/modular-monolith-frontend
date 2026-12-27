import fc from 'fast-check';
import { GROUND, LEVEL_W } from '../../../../shared/level/constants';
import type { Box } from '../../../../shared/level/types';
import { overlaps } from '../../../../shared/level/rules';
import { isPushing } from '../../data/state';
import * as ecs from '../../data/world';
import { addCube, place, seedState } from '../../../../test-helpers';
import { grabAction, MAX_HELD, cubeSystem } from './system';
import { platesPressed } from '../plate/system';

const box = (x: number, y: number, w = 28, h = 28): Box => ({ x, y, w, h });
const stateWith = (
  cube: Box & { held?: boolean; vy?: number },
  extra: { cubes?: Array<Box & { held?: boolean; vy?: number }> } = {}
) => {
  const state = seedState({
    player: { x: 100, y: GROUND - 40, w: 24, h: 40, vx: 0, facing: 1 },
    platforms: [{ x: 0, y: GROUND, w: 4000, h: 30, kind: 'ground' }],
    shelf: box(3000, 500, 100, 16),
    gate: box(3500, 0, 16, GROUND),
    plates: [box(300, GROUND - 6, 40, 6)],
    cubes: [{ vy: 0, held: false, ...cube }, ...(extra.cubes ?? [])],
    open: false,
    grabbed: false,
  });
  ecs.simOf(state);
  return state;
};

describe('puzzle rules', () => {
  it('a cube falls onto the floor and rests there', () => {
    const state = stateWith(box(600, GROUND - 200));
    for (let i = 0; i < 100; i++) cubeSystem(ecs.simOf(state), false);
    expect(ecs.body(state, ecs.cratesOf(state)[0]).y + ecs.body(state, ecs.cratesOf(state)[0]).h).toBe(GROUND);
  });

  it('drops a cube that is not held and lets it fall', () => {
    const state = stateWith(box(600, GROUND - 200));
    const cube = ecs.cratesOf(state)[0];
    ecs.crate(state, cube).held = true;
    ecs.crate(state, cube).holder = ecs.REMOTE_HOLDER;
    cubeSystem(ecs.simOf(state), false);
    expect(ecs.crate(state, cube).held).toBe(false);
    const floated = ecs.body(state, cube).y;
    for (let i = 0; i < 20; i++) cubeSystem(ecs.simOf(state), false);
    expect(ecs.body(state, cube).y).toBeGreaterThan(floated);
  });

  it('grabbing next to a cube picks it up, grabbing again drops it in front', () => {
    const state = stateWith(box(110, GROUND - 28));
    cubeSystem(ecs.simOf(state), true);
    expect(ecs.crate(state, ecs.cratesOf(state)[0]).held).toBe(true);
    cubeSystem(ecs.simOf(state), false);
    cubeSystem(ecs.simOf(state), true);
    expect(ecs.crate(state, ecs.cratesOf(state)[0]).held).toBe(false);
    expect(ecs.body(state, ecs.cratesOf(state)[0]).x).toBeGreaterThan(ecs.body(state, ecs.playerOf(state)).x);
  });

  it('a held grab does not toggle again until the button is released', () => {
    const state = stateWith(box(110, GROUND - 28));
    cubeSystem(ecs.simOf(state), true);
    cubeSystem(ecs.simOf(state), true);
    expect(ecs.crate(state, ecs.cratesOf(state)[0]).held).toBe(true);
  });

  it('a cube that falls out of the level comes back beside the shelf', () => {
    const state = stateWith(box(600, 5000));
    cubeSystem(ecs.simOf(state), false);
    expect(ecs.body(state, ecs.cratesOf(state)[0]).x).toBeLessThan(ecs.body(state, ecs.shelfOf(state)).x);
  });

  it('plates are pressed only when every plate carries a resting cube', () => {
    const state = stateWith(box(305, GROUND - 28));
    expect(platesPressed(ecs.simOf(state))).toBe(true);
    ecs.crate(state, ecs.cratesOf(state)[0]).held = true;
    expect(platesPressed(ecs.simOf(state))).toBe(false);
  });

  it('marks the player as pushing only while walking into a cube', () => {
    const state = stateWith(box(120, GROUND - 28));
    place(state, { vx: 2 });
    cubeSystem(ecs.simOf(state), false);
    expect(isPushing(state, ecs.playerOf(state))).toBe(true);
    place(state, { vx: 0 });
    cubeSystem(ecs.simOf(state), false);
    expect(isPushing(state, ecs.playerOf(state))).toBe(false);
  });

  it('a cube is never pushed or dropped into the other player', () => {
    const state = stateWith(box(122, GROUND - 28));
    const other = box(150, GROUND - 40, 24, 40);
    place(state, { vx: 2 });
    cubeSystem(ecs.simOf(state), false, [other]);
    expect(ecs.body(state, ecs.cratesOf(state)[0]).x).toBe(122);
    place(state, { vx: 0 });
    ecs.crate(state, ecs.cratesOf(state)[0]).held = true;
    cubeSystem(ecs.simOf(state), true, [{ ...other, x: 126 }]);
    expect(ecs.crate(state, ecs.cratesOf(state)[0]).held).toBe(true);
  });

  it('grabbing a stack of two cubes lifts both; away from other cubes, each grab drops one', () => {
    const state = stateWith(box(110, GROUND - 28));
    addCube(state, box(112, GROUND - 56));
    const [bottom, top] = ecs.cratesOf(state);
    const press = () => {
      cubeSystem(ecs.simOf(state), true);
      cubeSystem(ecs.simOf(state), false);
    };
    press();
    expect(ecs.crate(state, bottom).held && ecs.crate(state, top).held).toBe(true);
    expect(ecs.body(state, top).y + ecs.body(state, top).h).toBe(ecs.body(state, bottom).y);
    expect(ecs.body(state, bottom).y + ecs.body(state, bottom).h).toBe(ecs.body(state, ecs.playerOf(state)).y - 2);
    press();
    expect([ecs.crate(state, bottom).held, ecs.crate(state, top).held]).toEqual([true, false]);
    expect(ecs.body(state, bottom).y + ecs.body(state, bottom).h).toBe(ecs.body(state, ecs.playerOf(state)).y - 2);
    ecs.body(state, ecs.playerOf(state)).x = 400;
    press();
    expect(ecs.crate(state, bottom).held).toBe(false);
  });

  it('holding one cube, grabbing next to the cube just dropped picks it back up instead of stacking onto it', () => {
    const state = stateWith(box(110, GROUND - 28));
    addCube(state, box(112, GROUND - 56));
    const press = () => {
      cubeSystem(ecs.simOf(state), true);
      cubeSystem(ecs.simOf(state), false);
    };
    press();
    press();
    for (let i = 0; i < 10; i++) cubeSystem(ecs.simOf(state), false);
    press();
    expect(ecs.cratesOf(state).every(cube => ecs.crate(state, cube).held)).toBe(true);
  });

  it('grabbing a lone cube next to another leaves the other one alone', () => {
    const state = stateWith(box(110, GROUND - 28));
    addCube(state, box(200, GROUND - 28));
    cubeSystem(ecs.simOf(state), true);
    expect(ecs.cratesOf(state).map(cube => ecs.crate(state, cube).held)).toEqual([true, false]);
  });

  it('lifts at most two cubes off a taller stack, the bottom two', () => {
    const state = stateWith(box(110, GROUND - 28));
    addCube(state, box(110, GROUND - 56));
    addCube(state, box(110, GROUND - 84));
    cubeSystem(ecs.simOf(state), true);
    expect(ecs.cratesOf(state).map(cube => ecs.crate(state, cube).held)).toEqual([true, true, false]);
  });

  it('a cube dropped onto another rests on top of it', () => {
    const state = stateWith(box(600, GROUND - 28));
    addCube(state, box(605, GROUND - 120));
    for (let i = 0; i < 60; i++) cubeSystem(ecs.simOf(state), false);
    expect(ecs.body(state, ecs.cratesOf(state)[1]).y + ecs.body(state, ecs.cratesOf(state)[1]).h).toBe(
      ecs.body(state, ecs.cratesOf(state)[0]).y
    );
  });

  it('holding one cube, grabbing next to another adds it on top; with two held a grab drops the top one', () => {
    const state = stateWith(box(110, GROUND - 28));
    addCube(state, { ...box(120, GROUND - 28), vy: 0, held: false });
    const press = () => {
      cubeSystem(ecs.simOf(state), true);
      cubeSystem(ecs.simOf(state), false);
    };
    press();
    expect(ecs.cratesOf(state).filter(cube => ecs.crate(state, cube).held)).toHaveLength(1);
    press();
    const held = ecs
      .cratesOf(state)
      .filter(cube => ecs.crate(state, cube).held)
      .sort((a, b) => ecs.body(state, b).y - ecs.body(state, a).y);
    expect(held).toHaveLength(2);
    expect(ecs.body(state, held[1]).y + ecs.body(state, held[1]).h).toBe(ecs.body(state, held[0]).y);
    ecs.body(state, ecs.playerOf(state)).x = 400;
    press();
    expect(held.map(cube => ecs.crate(state, cube).held)).toEqual([true, false]);
  });

  it('standing on a cube, grabbing lifts it from under the feet', () => {
    const state = stateWith(box(100, GROUND - 28));
    ecs.body(state, ecs.playerOf(state)).y = GROUND - 28 - ecs.body(state, ecs.playerOf(state)).h;
    cubeSystem(ecs.simOf(state), true);
    expect(ecs.crate(state, ecs.cratesOf(state)[0]).held).toBe(true);
  });

  it('grabAction says what a grab press would do: pick up while a free cube is in reach and there is room, else drop', () => {
    const state = stateWith(box(110, GROUND - 28));
    addCube(state, { ...box(120, GROUND - 28), vy: 0, held: false });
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
          for (const x of xs.slice(1)) addCube(state, box(x, GROUND - 200));
          for (const { vx, grab } of steps) {
            place(state, { vx, x: Math.min(Math.max(ecs.body(state, ecs.playerOf(state)).x + vx, 0), 900) });
            cubeSystem(ecs.simOf(state), grab);
            const held = ecs
              .cratesOf(state)
              .filter(cube => ecs.crate(state, cube).held)
              .sort((a, b) => ecs.body(state, b).y - ecs.body(state, a).y);
            expect(held.length).toBeLessThanOrEqual(MAX_HELD);
            let top = ecs.body(state, ecs.playerOf(state)).y - 2;
            for (const cube of held) {
              expect(ecs.body(state, cube).y + ecs.body(state, cube).h).toBe(top);
              top = ecs.body(state, cube).y;
            }
            for (const cube of ecs.cratesOf(state).filter(cube => !ecs.crate(state, cube).held)) {
              expect(ecs.body(state, cube).x).toBeGreaterThanOrEqual(0);
              expect(ecs.body(state, cube).x + ecs.body(state, cube).w).toBeLessThanOrEqual(LEVEL_W);
              expect(ecs.body(state, cube).y + ecs.body(state, cube).h).toBeLessThanOrEqual(GROUND);
              expect(overlaps(ecs.body(state, cube), ecs.body(state, ecs.gateOf(state)))).toBe(false);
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
        addCube(state, box(x + 10, GROUND - 28));
        for (let i = 0; i < presses; i++) {
          cubeSystem(ecs.simOf(state), true);
          cubeSystem(ecs.simOf(state), false);
        }
        const held = ecs.cratesOf(state).filter(cube => ecs.crate(state, cube).held).length;
        const action = grabAction(ecs.simOf(state));
        cubeSystem(ecs.simOf(state), true);
        const after = ecs.cratesOf(state).filter(cube => ecs.crate(state, cube).held).length;
        expect(action === 'drop').toBe(held > 0 && after <= held);
      })
    );
  });
});
