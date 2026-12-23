import { GROUND } from '../../../../../../../shared/data/constants';
import type { Box, GameState } from '../../../../../../../shared/data/types';
import { platesPressed, updateCubes } from './rules';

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
  } as unknown as GameState);

describe('puzzle rules', () => {
  it('a cube falls onto the floor and rests there', () => {
    const state = stateWith(box(600, GROUND - 200));
    for (let i = 0; i < 100; i++) updateCubes(state, false);
    expect(state.cubes[0].y + state.cubes[0].h).toBe(GROUND);
  });

  it('grabbing next to a cube picks it up, grabbing again drops it in front', () => {
    const state = stateWith(box(110, GROUND - 28));
    updateCubes(state, true);
    expect(state.cubes[0].held).toBe(true);
    updateCubes(state, false);
    updateCubes(state, true);
    expect(state.cubes[0].held).toBe(false);
    expect(state.cubes[0].x).toBeGreaterThan(state.player.x);
  });

  it('a held grab does not toggle again until the button is released', () => {
    const state = stateWith(box(110, GROUND - 28));
    updateCubes(state, true);
    updateCubes(state, true);
    expect(state.cubes[0].held).toBe(true);
  });

  it('a cube that falls out of the level comes back beside the shelf', () => {
    const state = stateWith(box(600, 5000));
    updateCubes(state, false);
    expect(state.cubes[0].x).toBeLessThan(state.shelf.x);
  });

  it('plates are pressed only when every plate carries a resting cube', () => {
    const state = stateWith(box(305, GROUND - 28));
    expect(platesPressed(state)).toBe(true);
    state.cubes[0].held = true;
    expect(platesPressed(state)).toBe(false);
  });
});
