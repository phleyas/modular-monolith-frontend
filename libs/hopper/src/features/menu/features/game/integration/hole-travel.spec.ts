import { initialState, tick } from '../game';
import { groundPieces } from '../../../../../shared/data/level';
import { GROUND } from '../../../../../shared/data/constants';
import { overlaps } from '../../../../../shared/data/rules';
import type { GameState } from '../../../../../shared/data/types';
import { idle } from '../../../../../test-helpers';

describe('holes', () => {
  const holed = () => {
    const state = initialState(0);
    state.enemies = state.enemies.slice(0, 1);
    state.platforms = groundPieces();
    state.holes = [{ from: { x: 400, y: GROUND }, to: { x: 1200, y: GROUND } }];
    state.cubes[0].held = false;
    for (const other of [state.player, state.cubes[0], state.enemies[0]])
      Object.assign(other, { x: 2000, y: GROUND - other.h, vx: 0, vy: 0 });
    state.enemies[0].speed = 0;
    return state;
  };

  it.each([
    ['the player', (state: GameState) => state.player],
    ['a loose cube', (state: GameState) => state.cubes[0]],
    ['a slime', (state: GameState) => state.enemies[0]],
  ])('%s falling into either mouth comes out beside the other, and can always go back', (_, body) => {
    const state = holed();
    const other = body(state);
    const near = (x: number) => Math.abs(other.x + other.w / 2 - (x + 24)) < 60;
    other.x = 410 - other.w / 2;
    tick(state, idle);
    expect(near(1200)).toBe(true);
    expect(other.vy).toBeLessThan(0);
    for (let frame = 0; frame < 40; frame++) tick(state, idle);
    expect(near(1200)).toBe(true);
    expect(other.y + other.h).toBe(GROUND);
    expect(other.x).toBeGreaterThan(1200 + 48);
    other.x = 1214 - other.w / 2;
    tick(state, idle);
    expect(near(400)).toBe(true);
    for (let frame = 0; frame < 40; frame++) tick(state, idle);
    expect(near(400)).toBe(true);
  });

  it('pops out on the open side when a wall stands next to the mouth', () => {
    const state = holed();
    state.platforms.push({ x: 1250, y: 700, w: 32, h: GROUND - 700, kind: 'pillar' });
    state.player.x = 410 - state.player.w / 2;
    tick(state, idle);
    expect(state.player.x + state.player.w).toBeLessThanOrEqual(1200);
  });

  it('a slime at the exit is launched away by whatever comes out, and cannot hurt the player on the way out', () => {
    const state = holed();
    const enemy = state.enemies[0];
    Object.assign(enemy, { x: 1212, y: GROUND - enemy.h, speed: 1 });
    Object.assign(state.player, { x: 440 - state.player.w / 2, hearts: 1 });
    tick(state, idle);
    expect(enemy.vy).toBeLessThan(0);
    expect(overlaps(enemy, state.player)).toBe(false);
    for (let frame = 0; frame < 60; frame++) tick(state, idle);
    expect(state.status).toBe('play');
    expect(state.player.hearts).toBe(1);
    expect(enemy.y + enemy.h).toBe(GROUND);
    expect(enemy.x).toBeGreaterThan(1300);
  });

  it('a slime chasing the player walks over a hole instead of falling in, so it never bounces between the mouths', () => {
    const state = holed();
    const enemy = state.enemies[0];
    Object.assign(enemy, { x: 1150, speed: 0.7, mode: 'chase', alert: 90, dir: 1 });
    Object.assign(state.player, { x: 1300 });
    let teleports = 0;
    for (let frame = 0; frame < 900; frame++) {
      const x = enemy.x;
      tick(state, idle);
      state.player.hurt = 99;
      if (Math.abs(enemy.x - x) > 60) teleports++;
    }
    expect(teleports).toBe(0);
    expect(enemy.x).toBeGreaterThan(1200);
  });

  it('a held cube rides through a hole with the player', () => {
    const state = initialState(0);
    state.enemies = [];
    state.platforms = groundPieces();
    state.holes = [{ from: { x: 400, y: GROUND }, to: { x: 1200, y: GROUND } }];
    Object.assign(state.player, { x: 412, y: GROUND - state.player.h, vy: 0, ground: true });
    state.cubes[0].held = true;
    tick(state, idle);
    expect(state.cubes[0].held).toBe(true);
    expect(Math.abs(state.cubes[0].x - state.player.x)).toBeLessThan(30);
    expect(state.player.x).toBeGreaterThan(1150);
  });
});
