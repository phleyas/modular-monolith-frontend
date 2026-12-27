import type { Input } from '../../../../shared/level/types';
import { GROUND } from '../../../../shared/level/constants';
import * as ecs from '../../data/world';
import { grabLedge, holdsOn, mantle } from './system';
import { seedState } from '../../../../test-helpers';

const idle: Input = { left: false, right: false, jump: false, attack: false, grab: false, wave: false };
const falling = () => {
  const state = seedState({
    player: { x: 473, y: 229, w: 24, h: 40, vx: 0, vy: 3, ground: false, hang: 0, facing: 1, run: 0 },
    platforms: [{ x: 500, y: 200, w: 100, h: 16, kind: 'stone' }],
    shelf: { x: 3000, y: GROUND - 130, w: 100, h: 16 },
  });
  ecs.simOf(state);
  return state;
};

describe('ledge rules', () => {
  it('grabs a ledge when falling past its top, and hangs', () => {
    const state = falling();
    grabLedge(ecs.simOf(state), 1);
    expect(ecs.hang(state, ecs.playerOf(state)).frames).toBe(1);
    expect(ecs.velocity(state, ecs.playerOf(state)).vy).toBe(0);
  });

  it('does not grab a ledge that is too far away', () => {
    const state = falling();
    ecs.body(state, ecs.playerOf(state)).x -= 30;
    grabLedge(ecs.simOf(state), 1);
    expect(ecs.hang(state, ecs.playerOf(state)).frames).toBe(0);
  });

  it('does not grab while standing or rising', () => {
    const state = falling();
    ecs.velocity(state, ecs.playerOf(state)).vy = -2;
    grabLedge(ecs.simOf(state), 1);
    expect(ecs.hang(state, ecs.playerOf(state)).frames).toBe(0);
  });

  it('keeps hanging, and lets go when pushing away', () => {
    const state = falling();
    grabLedge(ecs.simOf(state), 1);
    const sim = ecs.simOf(state);
    ecs.hydrate(sim);
    const hero = ecs.playerEntity(sim);
    expect(holdsOn(sim, hero, 0)).toBe(true);
    expect(holdsOn(sim, hero, -1)).toBe(false);
    ecs.commit(sim);
    expect(ecs.hang(state, ecs.playerOf(state)).frames).toBe(0);
  });

  it('mantles up after a moment when pushing toward the ledge', () => {
    const state = falling();
    grabLedge(ecs.simOf(state), 1);
    ecs.hang(state, ecs.playerOf(state)).frames = 6;
    mantle(ecs.simOf(state), { ...idle, right: true });
    expect(ecs.climb(state, ecs.playerOf(state))).toBeDefined();
    expect(ecs.climb(state, ecs.playerOf(state))?.y).toBe(200 - 40);
  });

  it('does not mantle too early or without pushing', () => {
    const state = falling();
    grabLedge(ecs.simOf(state), 1);
    mantle(ecs.simOf(state), { ...idle, right: true });
    ecs.hang(state, ecs.playerOf(state)).frames = 10;
    mantle(ecs.simOf(state), idle);
    expect(ecs.climb(state, ecs.playerOf(state))).toBeUndefined();
  });
});
