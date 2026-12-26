import { GROUND } from '../../../../../../../shared/data/constants';
import type { GameState } from '../../../../../../../shared/data/types';
import * as ecs from '../../../../../../../shared/ecs/world';
import { holeSystem } from './systems';

const world = (x: number) =>
  ({
    player: { x, y: GROUND - 40, w: 24, h: 40, vx: 0, vy: 0 },
    platforms: [{ x: 0, y: GROUND, w: 4000, h: 30, kind: 'ground' }],
    shelf: { x: 3000, y: 500, w: 100, h: 16 },
    cubes: [],
    enemies: [],
    holes: [{ from: { x: 400, y: GROUND }, to: { x: 1200, y: GROUND } }],
  }) as unknown as GameState;

describe('hole rules', () => {
  it('a body on one mouth comes out beside the other and pops upward', () => {
    const state = world(410);
    const launch = vi.fn();
    holeSystem(ecs.simOf(state), launch);
    expect(state.player.x).toBeGreaterThan(1200);
    expect(state.player.vy).toBeLessThan(0);
    expect(launch).toHaveBeenCalledOnce();
  });

  it('the far mouth leads back, exiting on the side the body came in from', () => {
    const state = world(1210);
    holeSystem(ecs.simOf(state), vi.fn());
    expect(state.player.x).toBe(400 + 48 + 2);
  });

  it('a body away from both mouths is left alone', () => {
    const state = world(800);
    holeSystem(ecs.simOf(state), vi.fn());
    expect(state.player.x).toBe(800);
  });

  it('a body that is still moving vertically is not teleported', () => {
    const state = world(410);
    state.player.vy = 2;
    holeSystem(ecs.simOf(state), vi.fn());
    expect(state.player.x).toBe(410);
  });
});
