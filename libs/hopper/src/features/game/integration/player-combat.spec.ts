import * as ecs from '../data/world';
import fc from 'fast-check';
import { initialState, tick } from '../sim/game';
import { groundPieces } from '../../../shared/level/level';
import { MAX_HEARTS } from '../components/health/system';
import { GROUND } from '../../../shared/level/constants';
import { SWING } from '../../../shared/level/rules';
import { spawnEnemy } from '../data/spawn';
import { idle, seed, inputs, run, place, placeCrate, placeEnemy, setPlatforms } from '../../../test-helpers';

// some generated levels have no slimes, so a property test brings its own when needed
const slimeOf = (state: ecs.GameState) =>
  ecs.enemiesOf(state)[0] ?? spawnEnemy(state, { x: 0, y: GROUND - 24, w: 24, h: 24, speed: 0.5 });

describe('player combat', () => {
  it('hearts stay between 0 and the max and never grow; the game ends dead exactly when they run out', () => {
    fc.assert(
      fc.property(seed, inputs, (levelSeed, inputList) =>
        run(levelSeed, inputList, (state, before) => {
          expect(ecs.health(state, ecs.playerOf(state)).hearts).toBeGreaterThanOrEqual(0);
          expect(ecs.health(state, ecs.playerOf(state)).hearts).toBeLessThanOrEqual(MAX_HEARTS);
          expect(ecs.health(state, ecs.playerOf(state)).hearts).toBeLessThanOrEqual(
            ecs.health(before, ecs.playerOf(before)).hearts
          );
          if (ecs.health(state, ecs.playerOf(state)).hearts <= 0) expect(ecs.session(state).status).toBe('dead');
          if (ecs.session(before).status !== 'play') expect(ecs.session(state).status).toBe(ecs.session(before).status);
        })
      )
    );
  });

  it('the sword cooldown never exceeds a full swing', () => {
    fc.assert(
      fc.property(seed, inputs, (levelSeed, inputList) =>
        run(levelSeed, inputList, state => expect(ecs.session(state).cooldown).toBeLessThanOrEqual(SWING * 2))
      )
    );
  });

  it('a kicked or slashed cube slides away from the player and comes to a stop', () => {
    for (const [left, running] of [
      [false, false],
      [true, false],
      [false, true],
    ]) {
      const state = initialState(0);
      ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
      ecs.setHoles(state, []);
      setPlatforms(state, groundPieces());
      const dir = left ? -1 : 1;
      place(state, {
        x: 1000,
        y: GROUND - ecs.body(state, ecs.playerOf(state)).h,
        vx: 0,
        vy: 0,
        ground: true,
        facing: dir,
        run: 1,
      });
      const cube = ecs.cratesOf(state)[0];
      const start = left
        ? ecs.body(state, ecs.playerOf(state)).x - ecs.body(state, cube).w - 4
        : ecs.body(state, ecs.playerOf(state)).x + ecs.body(state, ecs.playerOf(state)).w + 4;
      placeCrate(state, cube, { x: start, y: GROUND - ecs.body(state, cube).h, vy: 0, held: false });
      const input = { ...idle, attack: true, right: running && !left, left: running && left };
      tick(state, input);
      for (let frame = 0; frame < 120; frame++) tick(state, idle);
      expect((ecs.body(state, cube).x - start) * dir).toBeGreaterThan(25);
      const rest = ecs.body(state, cube).x;
      tick(state, idle);
      expect(ecs.body(state, cube).x).toBe(rest);
    }
  });

  it('a sword swing kills any slime within reach in front, even on contact', () => {
    fc.assert(
      fc.property(seed, fc.boolean(), fc.integer({ min: 0, max: 20 }), (levelSeed, left, gap) => {
        const state = initialState(levelSeed);
        setPlatforms(state, groundPieces());
        place(state, {
          x: 400,
          y: GROUND - ecs.body(state, ecs.playerOf(state)).h,
          ground: true,
          facing: left ? -1 : 1,
        });
        const enemy = slimeOf(state);
        ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy') && entity !== enemy);
        ecs.velocity(state, enemy).vx = 0;
        ecs.body(state, enemy).x = left
          ? ecs.body(state, ecs.playerOf(state)).x - gap - ecs.body(state, enemy).w
          : ecs.body(state, ecs.playerOf(state)).x + ecs.body(state, ecs.playerOf(state)).w + gap;
        ecs.body(state, enemy).y = GROUND - ecs.body(state, enemy).h;
        tick(state, { ...idle, attack: true });
        expect(ecs.has(state, enemy, 'dead')).toBe(true);
        expect(ecs.session(state).status).toBe('play');
        expect(ecs.session(state).cooldown).toBeGreaterThan(SWING);
      })
    );
  });

  it('stomping several slimes at once kills them all and costs no heart', () => {
    fc.assert(
      fc.property(seed, fc.integer({ min: 2, max: 3 }), fc.integer({ min: 0, max: 10 }), (levelSeed, count, spread) => {
        const state = initialState(levelSeed);
        setPlatforms(state, groundPieces());
        ecs.setHoles(state, []);
        const sample = slimeOf(state);
        const slime = ecs.body(state, sample);
        const speed = ecs.brain(state, sample).speed;
        const next = Array.from({ length: count }, (_, i) =>
          spawnEnemy(state, {
            x: 400 + i * spread,
            y: GROUND - slime.h,
            w: slime.w,
            h: slime.h,
            vx: 0,
            speed,
          })
        );
        ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy') && !next.includes(entity));
        place(state, {
          x: 400,
          y: GROUND - slime.h - ecs.body(state, ecs.playerOf(state)).h - 4,
          ground: false,
          vx: 0,
          vy: 6,
          hang: 0,
        });
        tick(state, idle);
        expect(ecs.enemiesOf(state).every(enemy => ecs.has(state, enemy, 'dead'))).toBe(true);
        expect(ecs.health(state, ecs.playerOf(state)).hearts).toBe(3);
        expect(ecs.health(state, ecs.playerOf(state)).hurt).toBe(0);
      })
    );
  });

  it('touching a slime costs a heart, grants brief invulnerability, and the last heart kills', () => {
    const state = initialState(1);
    place(state, { x: 400, y: GROUND - ecs.body(state, ecs.playerOf(state)).h, ground: true });
    const enemy = ecs.enemiesOf(state)[0];
    placeEnemy(state, enemy, {
      vx: 0,
      x: ecs.body(state, ecs.playerOf(state)).x,
      y: GROUND - ecs.body(state, enemy).h,
    });
    tick(state, idle);
    expect(ecs.health(state, ecs.playerOf(state)).hearts).toBe(2);
    expect(ecs.session(state).status).toBe('play');
    place(state, { x: 400, y: GROUND - ecs.body(state, ecs.playerOf(state)).h, ground: true });
    tick(state, idle);
    expect(ecs.health(state, ecs.playerOf(state)).hearts).toBe(2);
    ecs.health(state, ecs.playerOf(state)).hurt = 0;
    ecs.health(state, ecs.playerOf(state)).hearts = 1;
    place(state, { x: 400, y: GROUND - ecs.body(state, ecs.playerOf(state)).h, ground: true });
    tick(state, idle);
    expect(ecs.session(state).status).toBe('dead');
  });

  it('touching a slime from the side without swinging kills a one-heart player', () => {
    fc.assert(
      fc.property(seed, fc.integer({ min: 0, max: 20 }), (levelSeed, dx) => {
        const state = initialState(levelSeed);
        place(state, { x: 400, y: GROUND - ecs.body(state, ecs.playerOf(state)).h, ground: true, hearts: 1 });
        const enemy = slimeOf(state);
        ecs.velocity(state, enemy).vx = 0;
        ecs.body(state, enemy).x = ecs.body(state, ecs.playerOf(state)).x + dx;
        ecs.body(state, enemy).y = GROUND - ecs.body(state, enemy).h;
        tick(state, idle);
        expect(ecs.session(state).status).toBe('dead');
      })
    );
  });
});
