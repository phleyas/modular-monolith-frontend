import { GROUND } from '../../../../../../../shared/data/constants';
import type { GameState } from '../../../../../../../shared/data/types';
import * as ecs from '../../../../../../../shared/ecs/world';
import { platformSystem } from './systems';

const world = (kind: 'moss' | 'ledge' | 'stone') => {
  const platform = { x: 500, y: 800, w: 96, h: 16, kind };
  const state = {
    player: { x: 530, y: 800 - 40, w: 24, h: 40, vx: 0, vy: 0, hang: 0, facing: 1, climb: undefined },
    platforms: [{ x: 0, y: GROUND, w: 4000, h: 30, kind: 'ground' }, platform],
    shelf: { x: 3000, y: 500, w: 100, h: 16 },
    cubes: [],
    enemies: [],
  } as unknown as GameState;
  return { state, platform };
};

describe('platform rules', () => {
  it('moss drifts sideways and carries a rider along', () => {
    const { state, platform } = world('moss');
    const xs = new Set<number>();
    for (let i = 0; i < 240; i++) {
      platformSystem(ecs.simOf(state));
      xs.add(platform.x);
      expect(state.player.x - platform.x).toBe(30);
    }
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(40);
  });

  it('ledges bob vertically and never sideways', () => {
    const { state, platform } = world('ledge');
    const ys = new Set<number>();
    for (let i = 0; i < 240; i++) {
      platformSystem(ecs.simOf(state));
      ys.add(platform.y);
    }
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(40);
    expect(platform.x).toBe(500);
  });

  it('stone never moves', () => {
    const { state, platform } = world('stone');
    for (let i = 0; i < 240; i++) platformSystem(ecs.simOf(state));
    expect(platform).toMatchObject({ x: 500, y: 800 });
  });

  it('a full cycle returns the platform to where it started', () => {
    const { state, platform } = world('moss');
    for (let i = 0; i < 240; i++) platformSystem(ecs.simOf(state));
    expect(platform.x).toBe(500);
  });
});
