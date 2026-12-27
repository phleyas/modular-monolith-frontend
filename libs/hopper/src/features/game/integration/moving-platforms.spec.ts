import * as ecs from '../data/world';
import { initialState, tick } from '../sim/game';
import { groundPieces } from '../../../shared/level/level';
import { spawnPlatform } from '../data/spawn';
import { idle, place } from '../../../test-helpers';

describe('moss platforms', () => {
  it('drift side to side and carry whoever stands on them', () => {
    const state = initialState(1);
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
    const moss = spawnPlatform(state, { x: 500, y: 800, w: 96, h: 16, kind: 'moss' });
    {
      const next = [...groundPieces().map(piece => spawnPlatform(state, piece)), moss];
      ecs.removeWhere(
        state,
        entity => ecs.has(state, entity, 'platform') && !ecs.has(state, entity, 'shelf') && !next.includes(entity)
      );
    }
    place(state, { x: 530, y: 800 - ecs.body(state, ecs.playerOf(state)).h, vx: 0, vy: 0, ground: true });
    const xs = new Set<number>();
    for (let frame = 0; frame < 240; frame++) {
      tick(state, idle);
      xs.add(ecs.body(state, moss).x);
      expect(ecs.body(state, ecs.playerOf(state)).x - ecs.body(state, moss).x).toBe(30);
      expect(ecs.body(state, ecs.playerOf(state)).y + ecs.body(state, ecs.playerOf(state)).h).toBe(
        ecs.body(state, moss).y
      );
    }
    expect(Math.min(...xs)).toBeLessThan(480);
    expect(Math.max(...xs)).toBeGreaterThan(520);
    expect(ecs.body(state, moss).x).toBe(500);
  });
});

describe('ledge platforms', () => {
  it('bob up and down and carry whoever stands on them', () => {
    const state = initialState(1);
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
    const ledge = spawnPlatform(state, { x: 500, y: 800, w: 64, h: 8, kind: 'ledge' });
    {
      const next = [...groundPieces().map(piece => spawnPlatform(state, piece)), ledge];
      ecs.removeWhere(
        state,
        entity => ecs.has(state, entity, 'platform') && !ecs.has(state, entity, 'shelf') && !next.includes(entity)
      );
    }
    place(state, { x: 520, y: 800 - ecs.body(state, ecs.playerOf(state)).h, vx: 0, vy: 0, ground: true });
    const ys = new Set<number>();
    for (let frame = 0; frame < 240; frame++) {
      tick(state, idle);
      ys.add(ecs.body(state, ledge).y);
      expect(ecs.body(state, ecs.playerOf(state)).y + ecs.body(state, ecs.playerOf(state)).h).toBe(
        ecs.body(state, ledge).y
      );
      expect(ecs.body(state, ecs.playerOf(state)).x).toBe(520);
    }
    expect(Math.min(...ys)).toBeLessThan(780);
    expect(Math.max(...ys)).toBeGreaterThan(820);
    expect(ecs.body(state, ledge).y).toBe(800);
  });

  it('carries a hanging player and lets them climb onto the moving ledge', () => {
    const state = initialState(1);
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
    const ledge = spawnPlatform(state, { x: 500, y: 800, w: 96, h: 8, kind: 'ledge' });
    {
      const next = [...groundPieces().map(piece => spawnPlatform(state, piece)), ledge];
      ecs.removeWhere(
        state,
        entity => ecs.has(state, entity, 'platform') && !ecs.has(state, entity, 'shelf') && !next.includes(entity)
      );
    }
    for (let frame = 0; frame < 30; frame++) tick(state, idle);
    place(state, {
      x: ecs.body(state, ledge).x - 27,
      y: ecs.body(state, ledge).y + 26,
      vx: 0,
      vy: 3,
      ground: false,
      facing: 1,
      hang: 0,
    });
    tick(state, { ...idle, right: true });
    expect(ecs.hang(state, ecs.playerOf(state)).frames).toBeGreaterThan(0);
    expect(ecs.body(state, ecs.playerOf(state)).y).toBe(ecs.body(state, ledge).y + 26);
    for (let frame = 0; frame < 20; frame++) {
      tick(state, { ...idle, right: true });
      if (ecs.hang(state, ecs.playerOf(state)).frames && !ecs.climb(state, ecs.playerOf(state)))
        expect(ecs.body(state, ecs.playerOf(state)).y).toBe(ecs.body(state, ledge).y + 26);
    }
    for (
      let frame = 0;
      frame < 40 &&
      (ecs.hang(state, ecs.playerOf(state)).frames ||
        ecs.climb(state, ecs.playerOf(state)) ||
        !ecs.grounded(state, ecs.playerOf(state)).on);
      frame++
    )
      tick(state, { ...idle, right: true });
    expect(ecs.hang(state, ecs.playerOf(state)).frames).toBe(0);
    expect(ecs.grounded(state, ecs.playerOf(state)).on).toBe(true);
    expect(ecs.body(state, ecs.playerOf(state)).y + ecs.body(state, ecs.playerOf(state)).h).toBe(
      ecs.body(state, ledge).y
    );
  });
});
