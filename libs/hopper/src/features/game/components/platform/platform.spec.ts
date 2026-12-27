import { GROUND } from '../../../../shared/level/constants';
import * as ecs from '../../data/world';
import { seedState } from '../../../../test-helpers';
import { platformSystem } from './system';

const world = (kind: 'moss' | 'ledge' | 'stone') => {
  const state = seedState({
    player: { x: 530, y: 800 - 40, w: 24, h: 40, vx: 0, vy: 0, hang: 0, facing: 1 },
    platforms: [
      { x: 0, y: GROUND, w: 4000, h: 30, kind: 'ground' },
      { x: 500, y: 800, w: 96, h: 16, kind },
    ],
    shelf: { x: 3000, y: 500, w: 100, h: 16 },
    cubes: [],
    enemies: [],
  });
  return { state, platform: ecs.platformsOf(state)[1] };
};

describe('platform rules', () => {
  it('moss drifts sideways and carries a rider along', () => {
    const { state, platform } = world('moss');
    ecs.simOf(state);
    const xs = new Set<number>();
    for (let i = 0; i < 240; i++) {
      platformSystem(ecs.simOf(state));
      xs.add(ecs.body(state, platform).x);
      expect(ecs.body(state, ecs.playerOf(state)).x - ecs.body(state, platform).x).toBe(30);
    }
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(40);
  });

  it('ledges bob vertically and never sideways', () => {
    const { state, platform } = world('ledge');
    ecs.simOf(state);
    const ys = new Set<number>();
    for (let i = 0; i < 240; i++) {
      platformSystem(ecs.simOf(state));
      ys.add(ecs.body(state, platform).y);
    }
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(40);
    expect(ecs.body(state, platform).x).toBe(500);
  });

  it('stone never moves', () => {
    const { state, platform } = world('stone');
    ecs.simOf(state);
    for (let i = 0; i < 240; i++) platformSystem(ecs.simOf(state));
    expect(ecs.body(state, platform)).toMatchObject({ x: 500, y: 800 });
  });

  it('a full cycle returns the platform to where it started', () => {
    const { state, platform } = world('moss');
    ecs.simOf(state);
    for (let i = 0; i < 240; i++) platformSystem(ecs.simOf(state));
    expect(ecs.body(state, platform).x).toBe(500);
  });
});
