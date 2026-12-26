import { GROUND, LEVEL_W } from '../../../../../../../../../shared/data/constants';
import type { GameState, Input } from '../../../../../../../../../shared/data/types';
import * as ecs from '../../../../../../../../../shared/ecs/world';
import { collisionSystem, stepX, updateRun } from './systems';

const idle: Input = { left: false, right: false, jump: false, attack: false, grab: false, wave: false };
const makeState = () =>
  ({
    player: { x: 400, y: GROUND - 40, w: 24, h: 40, vx: 0, vy: 0, run: 0, walk: 0, ground: true, hang: 0, facing: 1 },
    platforms: [{ x: 0, y: GROUND, w: 4000, h: 30, kind: 'ground' }],
    shelf: { x: 3000, y: 500, w: 100, h: 16 },
    gate: { x: 3500, y: 0, w: 16, h: GROUND },
    cubes: [],
    open: true,
  }) as unknown as GameState;

describe('movement rules', () => {
  it('starts at a walk and builds into a run', () => {
    const { player } = makeState();
    updateRun(player, { ...idle, right: true });
    expect(player.vx).toBeLessThan(2);
    for (let i = 0; i < 120; i++) updateRun(player, { ...idle, right: true });
    expect(player.vx).toBeGreaterThan(3.4);
  });

  it('stopping on the ground resets the run, and facing follows the direction', () => {
    const { player } = makeState();
    updateRun(player, { ...idle, left: true });
    expect(player.facing).toBe(-1);
    updateRun(player, idle);
    expect(player.run).toBe(0);
  });

  it('jumps only from the ground', () => {
    const { player } = makeState();
    updateRun(player, { ...idle, jump: true });
    expect(player.vy).toBeLessThan(-10);
    player.ground = false;
    player.vy = 0;
    updateRun(player, { ...idle, jump: true });
    expect(player.vy).toBe(0.5);
  });

  it('stepX never leaves the level', () => {
    const { player } = makeState();
    Object.assign(player, { x: LEVEL_W - 30, vx: 50 });
    stepX(player);
    expect(player.x + player.w).toBe(LEVEL_W);
    Object.assign(player, { x: 5, vx: -50 });
    stepX(player);
    expect(player.x).toBe(0);
  });

  it('lands on the floor and stops falling', () => {
    const state = makeState();
    Object.assign(state.player, { y: GROUND - 45, vy: 10, ground: false });
    collisionSystem(ecs.simOf(state), idle);
    expect(state.player.y + state.player.h).toBe(GROUND);
    expect(state.player.ground).toBe(true);
    expect(state.player.vy).toBe(0);
  });

  it('a closed gate blocks sideways movement', () => {
    const state = makeState();
    state.open = false;
    Object.assign(state.player, { x: 3500 - 20, vx: 5 });
    collisionSystem(ecs.simOf(state), idle);
    expect(state.player.x + state.player.w).toBeLessThanOrEqual(3500);
  });
});
