import fc from 'fast-check';
import { initialState, step } from '../game';
import { groundPieces } from '../../../../../shared/data/level';
import { GROUND } from '../../../../../shared/data/constants';
import { idle, seed } from '../../../../../test-helpers';

describe('slimes', () => {
  it('a slime turns back at the edge of a pit instead of walking in', () => {
    const state = initialState(0);
    state.platforms = groundPieces([{ x: 600, w: 100 }]);
    state.holes = [];
    const enemy = state.enemies[0];
    state.enemies = [enemy];
    Object.assign(enemy, { x: 560, y: GROUND - enemy.h, dir: 1, vx: enemy.speed, mode: 'patrol', timer: 500 });
    Object.assign(state.player, { x: 100, y: GROUND - state.player.h, ground: true });
    for (let frame = 0; frame < 300; frame++) step(state, idle);
    expect(enemy.y + enemy.h).toBe(GROUND);
    expect(enemy.x + enemy.w / 2).toBeLessThanOrEqual(600);
  });

  const duel = (levelSeed: number, slimeDir: number, side: number, dist: number) => {
    const state = initialState(levelSeed);
    state.platforms = groundPieces();
    state.holes = [];
    state.cubes.forEach(cube => Object.assign(cube, { x: state.gate.x - 100, y: GROUND - cube.h }));
    const player = state.player;
    Object.assign(player, { x: 400, y: GROUND - player.h, ground: true, hearts: 1 });
    const enemy = state.enemies[0];
    state.enemies = [enemy];
    Object.assign(enemy, { dir: slimeDir, vx: slimeDir * enemy.speed, mode: 'patrol', alert: 0, timer: 100 });
    enemy.x = player.x + side * dist;
    enemy.y = GROUND - enemy.h;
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
          for (let i = 0; i < 200 && state.status === 'play'; i++) {
            step(state, idle);
            if (e.mode === 'patrol' || e.mode === 'chase') expect(Math.abs(e.vx)).toBeLessThan(1);
            expect(Math.abs(e.vx)).toBeLessThanOrEqual(3);
          }
        }
      )
    );
  });

  it('a slime facing away from a distant player does not notice or follow', () => {
    fc.assert(
      fc.property(seed, fc.constantFrom(-1, 1), fc.integer({ min: 120, max: 260 }), (levelSeed, side, dist) => {
        const { state, e } = duel(levelSeed, side, side, dist);
        step(state, idle);
        expect(e.mode).toBe('patrol');
        expect(Math.sign(e.vx)).toBe(side);
      })
    );
  });

  it('a slime facing a player in sight starts chasing, and loses interest after they leave', () => {
    fc.assert(
      fc.property(seed, fc.constantFrom(-1, 1), fc.integer({ min: 120, max: 260 }), (levelSeed, side, dist) => {
        const { state, e, p } = duel(levelSeed, -side, side, dist);
        step(state, idle);
        expect(e.mode).toBe('chase');
        expect(e.alert).toBeGreaterThan(0);
        p.x = 3000;
        for (let i = 0; i < 150; i++) step(state, { ...idle });
        expect(e.mode === 'patrol' || e.mode === 'recover').toBe(true);
        expect(e.alert).toBe(0);
      })
    );
  });

  it('a slime ignores a player standing well above it', () => {
    fc.assert(
      fc.property(seed, fc.constantFrom(-1, 1), fc.integer({ min: 20, max: 200 }), (levelSeed, side, dist) => {
        const { state, e, p } = duel(levelSeed, -side, side, dist);
        p.y = GROUND - 120;
        p.vy = 0;
        const before = e.alert;
        state.cooldown = 0;
        step(state, idle);
        expect(e.alert).toBeLessThanOrEqual(before);
        expect(e.mode).toBe('patrol');
      })
    );
  });

  it('attacks come as windup, then lunge, then a dazed recover that deals no extra speed', () => {
    fc.assert(
      fc.property(seed, fc.constantFrom(-1, 1), (levelSeed, side) => {
        const { state, e } = duel(levelSeed, -side, side, 40);
        const seen: string[] = [];
        for (let i = 0; i < 200 && state.status === 'play'; i++) {
          step(state, idle);
          if (seen[seen.length - 1] !== e.mode) seen.push(e.mode);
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
        state.enemies = [e];
        Object.assign(e, { mode: 'recover', timer: 30, vx: 0 });
        const x = e.x;
        step(state, idle);
        expect(e.x).toBe(x);
      })
    );
  });
});
