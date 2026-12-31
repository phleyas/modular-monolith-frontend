import * as ecs from '../data/world';
import fc from 'fast-check';
import { initialState, tick } from '../sim/game';
import { DROWN_DEPTH, groundPieces, isFloor } from '../../../shared/level/level';
import { GROUND } from '../../../shared/level/constants';
import { idle, seed, place, placeCrate, setPlatforms } from '../../../test-helpers';
import { spawnPit } from '../data/spawn';

describe('pits', () => {
  it('cuts deadly pits into the floor: walking in kills, a running jump clears them, even carrying a cube', () => {
    const counts = new Set<number>();
    fc.assert(
      fc.property(seed, fc.boolean(), (levelSeed, carrying) => {
        const state = initialState(levelSeed);
        // the plain rule, as in built-in levels: random levels lead on through void pits instead (travel.spec)
        ecs.session(state).realm = undefined;
        ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
        ecs.setHoles(state, []);
        ecs.body(state, ecs.keyEntity(state)).x = -100;
        const floor = ecs
          .platformsOf(state)
          .filter(platform => isFloor({ ...ecs.body(state, platform), kind: ecs.surface(state, platform).kind }))
          .map(platform => ecs.body(state, platform));
        counts.add(Math.min(floor.length - 1, 3));
        for (let i = 1; i < floor.length; i++) {
          const edge = floor[i - 1].x + floor[i - 1].w;
          expect(floor[i].x - edge).toBeGreaterThanOrEqual(96);
          expect(floor[i].x - edge).toBeLessThanOrEqual(136);
          ecs.session(state).status = 'play';
          place(state, {
            x: edge - 160,
            y: GROUND - ecs.body(state, ecs.playerOf(state)).h,
            vx: 0,
            vy: 0,
            ground: true,
            run: 0,
            hang: 0,
          });
          ecs.crate(state, ecs.cratesOf(state)[0]).held = carrying;
          for (let frame = 0; frame < 200 && ecs.body(state, ecs.playerOf(state)).x < floor[i].x + 20; frame++)
            tick(state, {
              ...idle,
              right: true,
              jump:
                ecs.grounded(state, ecs.playerOf(state)).on &&
                ecs.body(state, ecs.playerOf(state)).x + ecs.body(state, ecs.playerOf(state)).w > edge - 8,
            });
          expect(ecs.session(state).status).toBe('play');
          expect(ecs.body(state, ecs.playerOf(state)).x).toBeGreaterThanOrEqual(floor[i].x);

          place(state, {
            x: edge - 160,
            y: GROUND - ecs.body(state, ecs.playerOf(state)).h,
            vx: 0,
            vy: 0,
            ground: true,
            run: 0,
            hang: 0,
          });
          ecs.crate(state, ecs.cratesOf(state)[0]).held = false;
          for (let frame = 0; frame < 300 && ecs.session(state).status === 'play'; frame++)
            tick(state, { ...idle, right: true });
          expect(ecs.session(state).status).toBe('dead');
        }
      })
    );
    expect([...counts].sort()).toEqual([0, 1, 2, 3]);
  });

  it('a water pit drowns the player once they sink below its surface, long before the bottom of the level', () => {
    const state = initialState(0);
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy') || ecs.has(state, entity, 'pit'));
    ecs.setHoles(state, []);
    setPlatforms(state, groundPieces([{ x: 600, w: 120 }]));
    spawnPit(state, { x: 600, w: 120, kind: 'water' });
    place(state, { x: 500, y: GROUND - ecs.body(state, ecs.playerOf(state)).h, vx: 0, vy: 0, ground: true });
    for (let frame = 0; frame < 300 && ecs.session(state).status === 'play'; frame++)
      tick(state, { ...idle, right: true });
    expect(ecs.session(state).status).toBe('dead');
    expect(ecs.body(state, ecs.playerOf(state)).y).toBeLessThan(GROUND + DROWN_DEPTH);
  });

  it('a hero hanging from the edge of a water pit does not drown, and can climb out', () => {
    const state = initialState(0);
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy') || ecs.has(state, entity, 'pit'));
    ecs.setHoles(state, []);
    setPlatforms(state, groundPieces([{ x: 600, w: 120 }]));
    spawnPit(state, { x: 600, w: 120, kind: 'water' });
    place(state, { x: 720 - 24 - 3, y: GROUND + 4, vx: 0, vy: 3, ground: false, facing: 1, hang: 0 });
    for (let frame = 0; frame < 30; frame++) tick(state, { ...idle, right: true });
    expect(ecs.session(state).status).toBe('play');
    expect(ecs.hang(state, ecs.playerOf(state)).frames).toBeGreaterThan(0);
    for (let frame = 0; frame < 60; frame++) tick(state, { ...idle, right: true, jump: frame % 2 === 0 });
    expect(ecs.session(state).status).toBe('play');
    expect(ecs.body(state, ecs.playerOf(state)).y + ecs.body(state, ecs.playerOf(state)).h).toBeLessThanOrEqual(GROUND);
  });

  it('a cube dropped into a pit hops back up onto the nearer edge', () => {
    const state = initialState(0);
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
    ecs.setHoles(state, []);
    setPlatforms(state, groundPieces([{ x: 600, w: 120 }]));
    const cube = ecs.cratesOf(state)[0];
    for (const [x, side] of [
      [610, 'left'],
      [680, 'right'],
    ] as const) {
      placeCrate(state, cube, { x, y: GROUND - 200, vy: 0, held: false });
      for (let frame = 0; frame < 300; frame++) tick(state, idle);
      expect(ecs.body(state, cube).y + ecs.body(state, cube).h).toBe(GROUND);
      if (side === 'left') expect(ecs.body(state, cube).x + ecs.body(state, cube).w).toBeLessThanOrEqual(600);
      else expect(ecs.body(state, cube).x).toBeGreaterThanOrEqual(720);
    }
  });

  it('a cube hopping out of a pit never shoves the player standing at its edge', () => {
    const state = initialState(0);
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
    ecs.setHoles(state, []);
    setPlatforms(state, groundPieces([{ x: 600, w: 120 }]));
    place(state, { x: 574, y: GROUND - ecs.body(state, ecs.playerOf(state)).h, vx: 0, vy: 0, ground: true });
    const cube = ecs.cratesOf(state)[0];
    placeCrate(state, cube, { x: 610, y: GROUND - 200, vy: 0, held: false });
    for (let frame = 0; frame < 300; frame++) {
      tick(state, idle);
      expect(ecs.body(state, ecs.playerOf(state)).x).toBe(574);
      expect(ecs.body(state, ecs.playerOf(state)).y + ecs.body(state, ecs.playerOf(state)).h).toBe(GROUND);
    }
    expect(ecs.session(state).status).toBe('play');
    expect(ecs.body(state, cube).y + ecs.body(state, cube).h).toBe(GROUND);
  });
});
