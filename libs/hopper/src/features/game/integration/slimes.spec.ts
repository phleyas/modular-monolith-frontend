import * as ecs from '../data/world';
import fc from 'fast-check';
import { initialState, tick } from '../sim/game';
import { groundPieces, SLIME_H } from '../../../shared/level/level';
import { GROUND } from '../../../shared/level/constants';
import { spawnEnemy } from '../data/spawn';
import { idle, seed, place, placeCrate, placeEnemy, setPlatforms } from '../../../test-helpers';

describe('slimes', () => {
  it('a slime turns back at the edge of a pit instead of walking in', () => {
    const state = initialState(0);
    setPlatforms(state, groundPieces([{ x: 600, w: 100 }]));
    ecs.setHoles(state, []);
    const enemy = ecs.enemiesOf(state)[0];
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy') && entity !== enemy);
    placeEnemy(state, enemy, {
      x: 560,
      y: GROUND - ecs.body(state, enemy).h,
      dir: 1,
      vx: ecs.brain(state, enemy).speed,
      mode: 'patrol',
      timer: 500,
    });
    place(state, { x: 100, y: GROUND - ecs.body(state, ecs.playerOf(state)).h, ground: true });
    for (let frame = 0; frame < 300; frame++) tick(state, idle);
    expect(ecs.body(state, enemy).y + ecs.body(state, enemy).h).toBe(GROUND);
    expect(ecs.body(state, enemy).x + ecs.body(state, enemy).w / 2).toBeLessThanOrEqual(600);
  });

  const duel = (levelSeed: number, slimeDir: number, side: number, dist: number) => {
    const state = initialState(levelSeed);
    setPlatforms(state, groundPieces());
    ecs.setHoles(state, []);
    ecs
      .cratesOf(state)
      .forEach(cube =>
        placeCrate(state, cube, { x: ecs.body(state, ecs.gateOf(state)).x - 100, y: GROUND - ecs.body(state, cube).h })
      );
    const player = ecs.playerOf(state);
    place(state, { x: 400, y: GROUND - ecs.body(state, ecs.playerOf(state)).h, ground: true, hearts: 1 });
    const enemy =
      ecs.enemiesOf(state)[0] ??
      spawnEnemy(state, {
        x: ecs.body(state, ecs.playerOf(state)).x + side * dist,
        y: GROUND - SLIME_H,
        w: 24,
        h: SLIME_H,
        speed: 0.5,
      });
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy') && entity !== enemy);
    placeEnemy(state, enemy, {
      dir: slimeDir,
      vx: slimeDir * ecs.brain(state, enemy).speed,
      mode: 'patrol',
      alert: 0,
      timer: 100,
    });
    ecs.body(state, enemy).x = ecs.body(state, ecs.playerOf(state)).x + side * dist;
    ecs.body(state, enemy).y = GROUND - ecs.body(state, enemy).h;
    return { state, e: enemy, p: player };
  };

  it('slimes only walk at patrol/chase speed, always slower than the player', () => {
    fc.assert(
      fc.property(
        seed,
        fc.constantFrom(-1, 1),
        fc.constantFrom(-1, 1),
        fc.integer({ min: 100, max: 400 }),
        (levelSeed, slimeDir, side, dist) => {
          const { state, e } = duel(levelSeed, slimeDir, side, dist);
          for (let i = 0; i < 200 && ecs.session(state).status === 'play'; i++) {
            tick(state, idle);
            if (ecs.brain(state, e).mode === 'patrol' || ecs.brain(state, e).mode === 'chase')
              expect(Math.abs(ecs.velocity(state, e).vx)).toBeLessThan(1);
            expect(Math.abs(ecs.velocity(state, e).vx)).toBeLessThanOrEqual(3);
          }
        }
      )
    );
  });

  it('a slime facing away from a distant player does not notice or follow', () => {
    fc.assert(
      fc.property(seed, fc.constantFrom(-1, 1), fc.integer({ min: 120, max: 260 }), (levelSeed, side, dist) => {
        const { state, e } = duel(levelSeed, side, side, dist);
        tick(state, idle);
        expect(ecs.brain(state, e).mode).toBe('patrol');
        expect(Math.sign(ecs.velocity(state, e).vx)).toBe(side);
      })
    );
  });

  it('a slime facing a player in sight starts chasing, and loses interest after they leave', () => {
    fc.assert(
      fc.property(seed, fc.constantFrom(-1, 1), fc.integer({ min: 120, max: 260 }), (levelSeed, side, dist) => {
        const { state, e } = duel(levelSeed, -side, side, dist);
        tick(state, idle);
        expect(ecs.brain(state, e).mode).toBe('chase');
        expect(ecs.brain(state, e).alert).toBeGreaterThan(0);
        ecs.body(state, ecs.playerOf(state)).x = 3000;
        for (let i = 0; i < 150; i++) tick(state, { ...idle });
        expect(ecs.brain(state, e).mode === 'patrol' || ecs.brain(state, e).mode === 'recover').toBe(true);
        expect(ecs.brain(state, e).alert).toBe(0);
      })
    );
  });

  it('a slime ignores a player standing well above it', () => {
    fc.assert(
      fc.property(seed, fc.constantFrom(-1, 1), fc.integer({ min: 20, max: 200 }), (levelSeed, side, dist) => {
        const { state, e } = duel(levelSeed, -side, side, dist);
        ecs.body(state, ecs.playerOf(state)).y = GROUND - 120;
        ecs.velocity(state, ecs.playerOf(state)).vy = 0;
        const before = ecs.brain(state, e).alert;
        ecs.session(state).cooldown = 0;
        tick(state, idle);
        expect(ecs.brain(state, e).alert).toBeLessThanOrEqual(before);
        expect(ecs.brain(state, e).mode).toBe('patrol');
      })
    );
  });

  it('attacks come as windup, then lunge, then a dazed recover that deals no extra speed', () => {
    fc.assert(
      fc.property(seed, fc.constantFrom(-1, 1), (levelSeed, side) => {
        const { state, e } = duel(levelSeed, -side, side, 40);
        const seen: string[] = [];
        for (let i = 0; i < 200 && ecs.session(state).status === 'play'; i++) {
          tick(state, idle);
          if (seen[seen.length - 1] !== ecs.brain(state, e).mode) seen.push(ecs.brain(state, e).mode);
        }
        const strike = seen.filter(mode => ['windup', 'lunge', 'recover'].includes(mode));
        const order = ['windup', 'lunge', 'recover'];
        strike.forEach((mode, i) => i > 0 && expect(order.indexOf(mode)).toBeGreaterThan(order.indexOf(strike[i - 1])));
      })
    );
  });

  it('a recovering slime stands still, so the player can safely strike it', () => {
    fc.assert(
      fc.property(seed, fc.constantFrom(-1, 1), (levelSeed, side) => {
        const { state, e } = duel(levelSeed, side, side, 100);
        ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy') && entity !== e);
        ecs.brain(state, e).mode = 'recover';
        ecs.brain(state, e).timer = 30;
        ecs.velocity(state, e).vx = 0;
        const x = ecs.body(state, e).x;
        tick(state, idle);
        expect(ecs.body(state, e).x).toBe(x);
      })
    );
  });
});
