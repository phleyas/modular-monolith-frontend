import { GROUND, LEVEL_W } from '../../../../shared/level/constants';
import type { Input } from '../../../../shared/level/types';
import * as ecs from '../../data/world';
import { place, seedState } from '../../../../test-helpers';
import { updateRun } from './system';
import { stepX } from '../body/system';
import { collisionSystem } from '../solid/system';

const idle: Input = { left: false, right: false, jump: false, attack: false, grab: false, wave: false };
const makeState = () =>
  seedState({
    player: { x: 400, y: GROUND - 40, w: 24, h: 40, vx: 0, vy: 0, run: 0, walk: 0, ground: true, hang: 0, facing: 1 },
    platforms: [{ x: 0, y: GROUND, w: 4000, h: 30, kind: 'ground' }],
    shelf: { x: 3000, y: 500, w: 100, h: 16 },
    gate: { x: 3500, y: 0, w: 16, h: GROUND },
    cubes: [],
    open: true,
  });

const heroOf = (state = makeState()) => {
  const sim = ecs.spawnWorld(state);
  return { state, sim, hero: ecs.playerEntity(sim) };
};

describe('movement rules', () => {
  it('starts at a walk and builds into a run', () => {
    const { sim, hero } = heroOf();
    updateRun(sim, hero, { ...idle, right: true });
    expect(ecs.velocity(sim.state, hero).vx).toBeLessThan(2);
    for (let i = 0; i < 120; i++) updateRun(sim, hero, { ...idle, right: true });
    expect(ecs.velocity(sim.state, hero).vx).toBeGreaterThan(3.4);
  });

  it('stopping on the ground resets the run, and facing follows the direction', () => {
    const { sim, hero } = heroOf();
    updateRun(sim, hero, { ...idle, left: true });
    expect(ecs.facing(sim.state, hero).value).toBe(-1);
    updateRun(sim, hero, idle);
    expect(ecs.locomotion(sim.state, hero).run).toBe(0);
  });

  it('jumps only from the ground', () => {
    const { sim, hero } = heroOf();
    updateRun(sim, hero, { ...idle, jump: true });
    expect(ecs.velocity(sim.state, hero).vy).toBeLessThan(-10);
    ecs.grounded(sim.state, hero).on = false;
    ecs.velocity(sim.state, hero).vy = 0;
    updateRun(sim, hero, { ...idle, jump: true });
    expect(ecs.velocity(sim.state, hero).vy).toBe(0.5);
  });

  it('stepX never leaves the level', () => {
    const { sim, hero } = heroOf();
    Object.assign(ecs.body(sim.state, hero), { x: LEVEL_W - 30 });
    ecs.velocity(sim.state, hero).vx = 50;
    stepX(sim, hero);
    expect(ecs.body(sim.state, hero).x + ecs.body(sim.state, hero).w).toBe(LEVEL_W);
    Object.assign(ecs.body(sim.state, hero), { x: 5 });
    ecs.velocity(sim.state, hero).vx = -50;
    stepX(sim, hero);
    expect(ecs.body(sim.state, hero).x).toBe(0);
  });

  it('lands on the floor and stops falling', () => {
    const state = makeState();
    place(state, { y: GROUND - 45, vy: 10, ground: false });
    collisionSystem(ecs.simOf(state), idle);
    expect(ecs.body(state, ecs.playerOf(state)).y + ecs.body(state, ecs.playerOf(state)).h).toBe(GROUND);
    expect(ecs.grounded(state, ecs.playerOf(state)).on).toBe(true);
    expect(ecs.velocity(state, ecs.playerOf(state)).vy).toBe(0);
  });

  it('a closed gate blocks sideways movement', () => {
    const state = makeState();
    ecs.session(state).open = false;
    place(state, { x: 3500 - 20, vx: 5 });
    collisionSystem(ecs.simOf(state), idle);
    expect(ecs.body(state, ecs.playerOf(state)).x + ecs.body(state, ecs.playerOf(state)).w).toBeLessThanOrEqual(3500);
  });
});
