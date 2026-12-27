import * as ecs from '../data/world';
import { initialState, tick } from '../sim/game';
import { groundPieces } from '../../../shared/level/level';
import { spawnPlatform } from '../data/spawn';
import { idle, place, setPlatforms } from '../../../test-helpers';

describe('ledge grab', () => {
  const setup = () => {
    const state = initialState(1);
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
    setPlatforms(state, [...groundPieces(), { x: 500, y: 200, w: 100, h: 16, kind: 'stone' }]);
    place(state, { x: 500 - 24 - 3, y: 229, vx: 0, vy: 3, ground: false, facing: 1, hang: 0 });
    return state;
  };

  it('hangs when pushing into a ledge while falling past its top, and stays put', () => {
    const state = setup();
    for (let i = 0; i < 5; i++) tick(state, { ...idle, right: true });
    expect(ecs.hang(state, ecs.playerOf(state)).frames).toBeGreaterThan(0);
    const y = ecs.body(state, ecs.playerOf(state)).y;
    for (let i = 0; i < 30; i++) tick(state, idle);
    expect(ecs.hang(state, ecs.playerOf(state)).frames).toBeGreaterThan(0);
    expect(ecs.body(state, ecs.playerOf(state)).y).toBe(y);
  });

  it('grabs without pushing when close, and not when too far away', () => {
    const state = setup();
    for (let i = 0; i < 5; i++) tick(state, idle);
    expect(ecs.hang(state, ecs.playerOf(state)).frames).toBeGreaterThan(0);
    const farState = setup();
    ecs.body(farState, ecs.playerOf(farState)).x -= 30;
    for (let i = 0; i < 5; i++) tick(farState, idle);
    expect(ecs.hang(farState, ecs.playerOf(farState)).frames).toBe(0);
  });

  it('lets go when pushing away', () => {
    const state = setup();
    for (let i = 0; i < 5; i++) tick(state, { ...idle, right: true });
    tick(state, { ...idle, left: true });
    expect(ecs.hang(state, ecs.playerOf(state)).frames).toBe(0);
  });

  it('mantles onto the ledge by pushing into it, or with jump', () => {
    for (const i of [{ right: true }, { jump: true }]) {
      const state = setup();
      for (let frame = 0; frame < 5; frame++) tick(state, { ...idle, right: true });
      let teleported = false;
      for (let frame = 0; frame < 50 && ecs.hang(state, ecs.playerOf(state)).frames; frame++) {
        const { x, y } = ecs.body(state, ecs.playerOf(state));
        tick(state, { ...idle, ...i });
        if (
          Math.abs(ecs.body(state, ecs.playerOf(state)).y - y) > 5 ||
          Math.abs(ecs.body(state, ecs.playerOf(state)).x - x) > 12
        )
          teleported = true;
      }
      expect(teleported).toBe(false);
      tick(state, idle);
      expect(ecs.hang(state, ecs.playerOf(state)).frames).toBe(0);
      expect(ecs.body(state, ecs.playerOf(state)).y + ecs.body(state, ecs.playerOf(state)).h).toBe(200);
      expect(ecs.grounded(state, ecs.playerOf(state)).on).toBe(true);
    }
  });

  it('stays hanging, never stuck inside a solid, when a platform is overhead', () => {
    const state = setup();
    ecs.platformsOf(state).push(spawnPlatform(state, { x: 480, y: 150, w: 200, h: 40, kind: 'slab' }));
    for (let frame = 0; frame < 15; frame++) tick(state, { ...idle, right: true });
    expect(ecs.hang(state, ecs.playerOf(state)).frames).toBeGreaterThan(0);
    tick(state, { ...idle, left: true });
    expect(ecs.hang(state, ecs.playerOf(state)).frames).toBe(0);
  });

  it('does not grab a step too low to hang from, so it is not shoved across the level', () => {
    const state = setup();
    setPlatforms(state, [...groundPieces(), { x: 1078, y: 1002, w: 100, h: 48, kind: 'ground' }]);
    place(state, { x: 1054, y: 1016, vx: 0, vy: 0, ground: false });
    for (let frame = 0; frame < 30; frame++) tick(state, { ...idle, jump: frame === 10 });
    expect(ecs.body(state, ecs.playerOf(state)).x).toBeLessThan(1100);
  });
});
