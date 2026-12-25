import { start, idle } from '../../../../../test-helpers';
import { initialState, step } from '../game';
import { caveLevel } from '../../../../../shared/data/generate';
import { GROUND } from '../../../../../shared/data/constants';
import type { Platform } from '../../../../../shared/data/types';

const rock: Platform = { x: 600, y: GROUND - 300, w: 64, h: 300, kind: 'rock' };
const atWall = () => {
  const state = start({ id: 't', name: 't', platforms: [rock], gems: [], slimeXs: [] });
  Object.assign(state.player, { x: rock.x - 60, y: GROUND - 30, ground: true });
  for (let frame = 0; frame < 40 && !state.player.cling; frame++)
    step(state, { ...idle, right: true, jump: frame === 0 });
  return state;
};

describe('rock climbing', () => {
  it('grips a rock wall when jumping into it, and slides down slowly when not climbing', () => {
    const state = atWall();
    expect(state.player.cling).toBeGreaterThan(0);
    expect(state.player.x + state.player.w).toBe(rock.x);
    const y = state.player.y;
    for (let frame = 0; frame < 10; frame++) step(state, idle);
    expect(state.player.cling).toBeGreaterThan(0);
    expect(state.player.y - y).toBeGreaterThan(0);
    expect(state.player.y - y).toBeLessThan(10);
  });

  it('holds still on the wall while pressing toward it', () => {
    const state = atWall();
    const y = state.player.y;
    for (let frame = 0; frame < 30; frame++) step(state, { ...idle, right: true });
    expect(state.player.cling).toBeGreaterThan(0);
    expect(state.player.y).toBe(y);
  });

  it('climbs up with ↑ and pulls up onto the top', () => {
    const state = atWall();
    for (let frame = 0; frame < 400 && !state.player.ground; frame++) step(state, { ...idle, jump: true });
    expect(state.player.ground).toBe(true);
    expect(state.player.y + state.player.h).toBe(rock.y);
  });

  it('leaps off away from the wall', () => {
    const state = atWall();
    step(state, { ...idle, left: true, jump: true });
    expect(state.player.cling).toBe(0);
    expect(state.player.vy).toBeLessThan(-5);
    for (let frame = 0; frame < 5; frame++) step(state, { ...idle, left: true });
    expect(state.player.x + state.player.w).toBeLessThan(rock.x - 10);
  });

  it('never grips an ordinary pillar', () => {
    const state = start({ id: 't', name: 't', platforms: [{ ...rock, kind: 'pillar' }], gems: [], slimeXs: [] });
    Object.assign(state.player, { x: rock.x - 60, y: GROUND - 30, ground: true });
    for (let frame = 0; frame < 40; frame++) step(state, { ...idle, right: true, jump: frame === 0 });
    expect(state.player.cling ?? 0).toBe(0);
  });

  it('cave levels are wider and taller than the built-in size, and are caves of rock', () => {
    for (let seed = 0; seed < 30; seed++) {
      const state = initialState(seed, caveLevel(seed));
      expect(state.w).toBeGreaterThan(4800);
      expect(state.top).toBeLessThan(0);
      expect(state.platforms.filter(platform => platform.kind === 'rock').length).toBeGreaterThan(40);
    }
  });
});
