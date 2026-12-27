import * as ecs from '../data/world';
import { start, idle, place } from '../../../test-helpers';
import { initialState, tick } from '../sim/game';
import { caveLevel } from '../../../shared/level/generate';
import { GROUND } from '../../../shared/level/constants';
import type { Platform } from '../../../shared/level/types';

const rock: Platform = { x: 600, y: GROUND - 300, w: 64, h: 300, kind: 'rock' };
const atWall = () => {
  const state = start({ id: 't', name: 't', platforms: [rock], gems: [], slimeXs: [] });
  place(state, { x: rock.x - 60, y: GROUND - 30, ground: true });
  for (let frame = 0; frame < 40 && !ecs.cling(state, ecs.playerOf(state))?.frames; frame++)
    tick(state, { ...idle, right: true, jump: frame === 0 });
  return state;
};

describe('rock climbing', () => {
  it('grips a rock wall when jumping into it, and slides down slowly when not climbing', () => {
    const state = atWall();
    expect(ecs.cling(state, ecs.playerOf(state))?.frames).toBeGreaterThan(0);
    expect(ecs.body(state, ecs.playerOf(state)).x + ecs.body(state, ecs.playerOf(state)).w).toBe(rock.x);
    const y = ecs.body(state, ecs.playerOf(state)).y;
    for (let frame = 0; frame < 10; frame++) tick(state, idle);
    expect(ecs.cling(state, ecs.playerOf(state))?.frames).toBeGreaterThan(0);
    expect(ecs.body(state, ecs.playerOf(state)).y - y).toBeGreaterThan(0);
    expect(ecs.body(state, ecs.playerOf(state)).y - y).toBeLessThan(10);
  });

  it('holds still on the wall while pressing toward it', () => {
    const state = atWall();
    const y = ecs.body(state, ecs.playerOf(state)).y;
    for (let frame = 0; frame < 30; frame++) tick(state, { ...idle, right: true });
    expect(ecs.cling(state, ecs.playerOf(state))?.frames).toBeGreaterThan(0);
    expect(ecs.body(state, ecs.playerOf(state)).y).toBe(y);
  });

  it('climbs up with ↑ and pulls up onto the top', () => {
    const state = atWall();
    for (let frame = 0; frame < 400 && !ecs.grounded(state, ecs.playerOf(state)).on; frame++)
      tick(state, { ...idle, jump: true });
    expect(ecs.grounded(state, ecs.playerOf(state)).on).toBe(true);
    expect(ecs.body(state, ecs.playerOf(state)).y + ecs.body(state, ecs.playerOf(state)).h).toBe(rock.y);
    expect(ecs.cling(state, ecs.playerOf(state))).toBeUndefined();
    expect(ecs.climb(state, ecs.playerOf(state))).toBeUndefined();
  });

  it('leaps off away from the wall', () => {
    const state = atWall();
    tick(state, { ...idle, left: true, jump: true });
    expect(ecs.cling(state, ecs.playerOf(state))?.frames ?? 0).toBe(0);
    expect(ecs.velocity(state, ecs.playerOf(state)).vy).toBeLessThan(-5);
    for (let frame = 0; frame < 5; frame++) tick(state, { ...idle, left: true });
    expect(ecs.body(state, ecs.playerOf(state)).x + ecs.body(state, ecs.playerOf(state)).w).toBeLessThan(rock.x - 10);
  });

  it('never grips an ordinary pillar', () => {
    const state = start({ id: 't', name: 't', platforms: [{ ...rock, kind: 'pillar' }], gems: [], slimeXs: [] });
    place(state, { x: rock.x - 60, y: GROUND - 30, ground: true });
    for (let frame = 0; frame < 40; frame++) tick(state, { ...idle, right: true, jump: frame === 0 });
    expect(ecs.cling(state, ecs.playerOf(state))?.frames ?? 0).toBe(0);
  });

  it('cave levels are wider and taller than the built-in size, and are caves of rock', () => {
    for (let seed = 0; seed < 30; seed++) {
      const state = initialState(seed, caveLevel(seed));
      expect(ecs.session(state).w).toBeGreaterThan(4800);
      expect(ecs.session(state).top).toBeLessThan(0);
      expect(
        ecs.platformsOf(state).filter(platform => ecs.surface(state, platform).kind === 'rock').length
      ).toBeGreaterThan(40);
    }
  });
});
