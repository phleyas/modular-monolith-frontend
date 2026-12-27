import * as ecs from '../data/world';
import { initialState, tick } from '../sim/game';
import { groundPieces } from '../../../shared/level/level';
import { GROUND } from '../../../shared/level/constants';
import { overlaps } from '../../../shared/level/rules';
import type { GameState } from '../data/world';
import { spawnPlatform } from '../data/spawn';
import { idle, place, placeCrate, placeEnemy, setPlatforms } from '../../../test-helpers';

describe('holes', () => {
  const holed = () => {
    const state = initialState(0);
    const keep = ecs.enemiesOf(state)[0];
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy') && entity !== keep);
    setPlatforms(state, groundPieces());
    ecs.setHoles(state, [{ from: { x: 400, y: GROUND }, to: { x: 1200, y: GROUND } }]);
    ecs.crate(state, ecs.cratesOf(state)[0]).held = false;
    place(state, { x: 2000, y: GROUND - ecs.body(state, ecs.playerOf(state)).h, vx: 0, vy: 0 });
    placeCrate(state, ecs.cratesOf(state)[0], {
      x: 2000,
      y: GROUND - ecs.body(state, ecs.cratesOf(state)[0]).h,
      vy: 0,
    });
    placeEnemy(state, ecs.enemiesOf(state)[0], {
      x: 2000,
      y: GROUND - ecs.body(state, ecs.enemiesOf(state)[0]).h,
      vx: 0,
      vy: 0,
    });
    ecs.brain(state, ecs.enemiesOf(state)[0]).speed = 0;
    return state;
  };

  it.each([
    ['the player', (state: GameState) => ecs.playerOf(state)],
    ['a loose cube', (state: GameState) => ecs.cratesOf(state)[0]],
    ['a slime', (state: GameState) => ecs.enemiesOf(state)[0]],
  ])('%s falling into either mouth comes out beside the other, and can always go back', (_, body) => {
    const state = holed();
    const other = body(state);
    const near = (x: number) => Math.abs(ecs.body(state, other).x + ecs.body(state, other).w / 2 - (x + 24)) < 60;
    ecs.body(state, other).x = 410 - ecs.body(state, other).w / 2;
    tick(state, idle);
    expect(near(1200)).toBe(true);
    expect(ecs.velocity(state, other).vy).toBeLessThan(0);
    for (let frame = 0; frame < 40; frame++) tick(state, idle);
    expect(near(1200)).toBe(true);
    expect(ecs.body(state, other).y + ecs.body(state, other).h).toBe(GROUND);
    expect(ecs.body(state, other).x).toBeGreaterThan(1200 + 48);
    ecs.body(state, other).x = 1214 - ecs.body(state, other).w / 2;
    tick(state, idle);
    expect(near(400)).toBe(true);
    for (let frame = 0; frame < 40; frame++) tick(state, idle);
    expect(near(400)).toBe(true);
  });

  it('pops out on the open side when a wall stands next to the mouth', () => {
    const state = holed();
    ecs.platformsOf(state).push(spawnPlatform(state, { x: 1250, y: 700, w: 32, h: GROUND - 700, kind: 'pillar' }));
    ecs.body(state, ecs.playerOf(state)).x = 410 - ecs.body(state, ecs.playerOf(state)).w / 2;
    tick(state, idle);
    expect(ecs.body(state, ecs.playerOf(state)).x + ecs.body(state, ecs.playerOf(state)).w).toBeLessThanOrEqual(1200);
  });

  it('a slime at the exit is launched away by whatever comes out, and cannot hurt the player on the way out', () => {
    const state = holed();
    const enemy = ecs.enemiesOf(state)[0];
    placeEnemy(state, enemy, { x: 1212, y: GROUND - ecs.body(state, enemy).h, speed: 1 });
    place(state, { x: 440 - ecs.body(state, ecs.playerOf(state)).w / 2, hearts: 1 });
    tick(state, idle);
    expect(ecs.velocity(state, enemy).vy).toBeLessThan(0);
    expect(overlaps(ecs.body(state, enemy), ecs.body(state, ecs.playerOf(state)))).toBe(false);
    for (let frame = 0; frame < 60; frame++) tick(state, idle);
    expect(ecs.session(state).status).toBe('play');
    expect(ecs.health(state, ecs.playerOf(state)).hearts).toBe(1);
    expect(ecs.body(state, enemy).y + ecs.body(state, enemy).h).toBe(GROUND);
    expect(ecs.body(state, enemy).x).toBeGreaterThan(1300);
  });

  it('a slime chasing the player walks over a hole instead of falling in, so it never bounces between the mouths', () => {
    const state = holed();
    const enemy = ecs.enemiesOf(state)[0];
    placeEnemy(state, enemy, { x: 1150, speed: 0.7, mode: 'chase', alert: 90, dir: 1 });
    place(state, { x: 1300 });
    let teleports = 0;
    for (let frame = 0; frame < 900; frame++) {
      const x = ecs.body(state, enemy).x;
      tick(state, idle);
      ecs.health(state, ecs.playerOf(state)).hurt = 99;
      if (Math.abs(ecs.body(state, enemy).x - x) > 60) teleports++;
    }
    expect(teleports).toBe(0);
    expect(ecs.body(state, enemy).x).toBeGreaterThan(1200);
  });

  it('a held cube rides through a hole with the player', () => {
    const state = initialState(0);
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
    setPlatforms(state, groundPieces());
    ecs.setHoles(state, [{ from: { x: 400, y: GROUND }, to: { x: 1200, y: GROUND } }]);
    place(state, { x: 412, y: GROUND - ecs.body(state, ecs.playerOf(state)).h, vy: 0, ground: true });
    ecs.crate(state, ecs.cratesOf(state)[0]).held = true;
    tick(state, idle);
    expect(ecs.crate(state, ecs.cratesOf(state)[0]).held).toBe(true);
    expect(Math.abs(ecs.body(state, ecs.cratesOf(state)[0]).x - ecs.body(state, ecs.playerOf(state)).x)).toBeLessThan(
      30
    );
    expect(ecs.body(state, ecs.playerOf(state)).x).toBeGreaterThan(1150);
  });
});
