import type { GameState, Input } from '../../../../../../../../../../../shared/data/types';
import { GROUND } from '../../../../../../../../../../../shared/data/constants';
import * as ecs from '../../../../../../../../../../../shared/ecs/world';
import { grabLedge, holdsOn, mantle } from './systems';

const idle: Input = { left: false, right: false, jump: false, attack: false, grab: false, wave: false };
const falling = () =>
  ({
    player: { x: 473, y: 229, w: 24, h: 40, vx: 0, vy: 3, ground: false, hang: 0, facing: 1, run: 0 },
    platforms: [{ x: 500, y: 200, w: 100, h: 16, kind: 'stone' }],
    shelf: { x: 3000, y: GROUND - 130, w: 100, h: 16 },
  }) as unknown as GameState;

describe('ledge rules', () => {
  it('grabs a ledge when falling past its top, and hangs', () => {
    const state = falling();
    grabLedge(ecs.simOf(state), 1);
    expect(state.player.hang).toBe(1);
    expect(state.player.vy).toBe(0);
  });

  it('does not grab a ledge that is too far away', () => {
    const state = falling();
    state.player.x -= 30;
    grabLedge(ecs.simOf(state), 1);
    expect(state.player.hang).toBe(0);
  });

  it('does not grab while standing or rising', () => {
    const state = falling();
    state.player.vy = -2;
    grabLedge(ecs.simOf(state), 1);
    expect(state.player.hang).toBe(0);
  });

  it('keeps hanging, and lets go when pushing away', () => {
    const state = falling();
    grabLedge(ecs.simOf(state), 1);
    expect(holdsOn(state.player, 0)).toBe(true);
    expect(holdsOn(state.player, -1)).toBe(false);
    expect(state.player.hang).toBe(0);
  });

  it('mantles up after a moment when pushing toward the ledge', () => {
    const state = falling();
    grabLedge(ecs.simOf(state), 1);
    state.player.hang = 6;
    mantle(ecs.simOf(state), { ...idle, right: true });
    expect(state.player.climb).toBeDefined();
    expect(state.player.climb?.y).toBe(200 - 40);
  });

  it('does not mantle too early or without pushing', () => {
    const state = falling();
    grabLedge(ecs.simOf(state), 1);
    mantle(ecs.simOf(state), { ...idle, right: true });
    state.player.hang = 10;
    mantle(ecs.simOf(state), idle);
    expect(state.player.climb).toBeUndefined();
  });
});
