import fc from 'fast-check';
import { initialState, tick } from '../game';
import { groundPieces } from '../../../../../shared/data/level';
import { MAX_HEARTS } from '../features/player/data/systems';
import { GROUND } from '../../../../../shared/data/constants';
import { SWING } from '../../../../../shared/data/rules';
import { idle, seed, inputs, run } from '../../../../../test-helpers';

describe('player combat', () => {
  it('hearts stay between 0 and the max and never grow; the game ends dead exactly when they run out', () => {
    fc.assert(
      fc.property(seed, inputs, (levelSeed, inputList) =>
        run(levelSeed, inputList, (state, before) => {
          expect(state.player.hearts).toBeGreaterThanOrEqual(0);
          expect(state.player.hearts).toBeLessThanOrEqual(MAX_HEARTS);
          expect(state.player.hearts).toBeLessThanOrEqual(before.player.hearts);
          if (state.player.hearts <= 0) expect(state.status).toBe('dead');
          if (before.status !== 'play') expect(state.status).toBe(before.status);
        })
      )
    );
  });

  it('the sword cooldown never exceeds a full swing', () => {
    fc.assert(
      fc.property(seed, inputs, (levelSeed, inputList) =>
        run(levelSeed, inputList, state => expect(state.cooldown).toBeLessThanOrEqual(SWING * 2))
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
      state.enemies = [];
      state.holes = [];
      state.platforms = groundPieces();
      const player = state.player;
      const dir = left ? -1 : 1;
      Object.assign(player, { x: 1000, y: GROUND - player.h, vx: 0, vy: 0, ground: true, facing: dir, run: 1 });
      const cube = state.cubes[0];
      const start = left ? player.x - cube.w - 4 : player.x + player.w + 4;
      Object.assign(cube, { x: start, y: GROUND - cube.h, vy: 0, held: false });
      const input = { ...idle, attack: true, right: running && !left, left: running && left };
      tick(state, input);
      for (let frame = 0; frame < 120; frame++) tick(state, idle);
      expect((cube.x - start) * dir).toBeGreaterThan(25);
      const rest = cube.x;
      tick(state, idle);
      expect(cube.x).toBe(rest);
    }
  });

  it('a sword swing kills any slime within reach in front, even on contact', () => {
    fc.assert(
      fc.property(seed, fc.boolean(), fc.integer({ min: 0, max: 20 }), (levelSeed, left, gap) => {
        const state = initialState(levelSeed);
        state.platforms = groundPieces();
        const player = state.player;
        Object.assign(player, { x: 400, y: GROUND - player.h, ground: true, facing: left ? -1 : 1 });
        const enemy = state.enemies[0];
        state.enemies = [enemy];
        enemy.vx = 0;
        enemy.x = left ? player.x - gap - enemy.w : player.x + player.w + gap;
        enemy.y = GROUND - enemy.h;
        tick(state, { ...idle, attack: true });
        expect(enemy.dead).toBe(true);
        expect(state.status).toBe('play');
        expect(state.cooldown).toBeGreaterThan(SWING);
      })
    );
  });

  it('stomping several slimes at once kills them all and costs no heart', () => {
    fc.assert(
      fc.property(seed, fc.integer({ min: 2, max: 3 }), fc.integer({ min: 0, max: 10 }), (levelSeed, count, spread) => {
        const state = initialState(levelSeed);
        state.platforms = groundPieces();
        state.holes = [];
        const player = state.player;
        const enemy = state.enemies[0];
        state.enemies = Array.from({ length: count }, (_, i) => ({
          ...structuredClone(enemy),
          x: 400 + i * spread,
          y: GROUND - enemy.h,
          vx: 0,
          dead: false,
        }));
        Object.assign(player, { x: 400, y: GROUND - enemy.h - player.h - 4, ground: false, vx: 0, vy: 6, hang: 0 });
        tick(state, idle);
        expect(state.enemies.every(enemy => enemy.dead)).toBe(true);
        expect(player.hearts).toBe(3);
        expect(player.hurt).toBe(0);
      })
    );
  });

  it('touching a slime costs a heart, grants brief invulnerability, and the last heart kills', () => {
    const state = initialState(1);
    const player = state.player;
    Object.assign(player, { x: 400, y: GROUND - player.h, ground: true });
    const enemy = state.enemies[0];
    Object.assign(enemy, { vx: 0, x: player.x, y: GROUND - enemy.h });
    tick(state, idle);
    expect(player.hearts).toBe(2);
    expect(state.status).toBe('play');
    Object.assign(player, { x: 400, y: GROUND - player.h, ground: true });
    tick(state, idle);
    expect(player.hearts).toBe(2);
    player.hurt = 0;
    player.hearts = 1;
    Object.assign(player, { x: 400, y: GROUND - player.h, ground: true });
    tick(state, idle);
    expect(state.status).toBe('dead');
  });

  it('touching a slime from the side without swinging kills a one-heart player', () => {
    fc.assert(
      fc.property(seed, fc.integer({ min: 0, max: 20 }), (levelSeed, dx) => {
        const state = initialState(levelSeed);
        const player = state.player;
        Object.assign(player, { x: 400, y: GROUND - player.h, ground: true, hearts: 1 });
        const enemy = state.enemies[0];
        enemy.vx = 0;
        enemy.x = player.x + dx;
        enemy.y = GROUND - enemy.h;
        tick(state, idle);
        expect(state.status).toBe('dead');
      })
    );
  });
});
