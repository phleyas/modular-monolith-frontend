import { initialState, tick } from '../../features/menu/features/game/game';
import { BUILTIN_LEVELS } from './builtin-levels';
import { customLevel, PORTAL_H, PORTAL_W } from './level';
import { GROUND } from './constants';
import { overlaps } from './rules';
import type { Box } from './types';
import { idle, reach, floor, surfacesOf, holds, standable, jumpable } from '../../test-helpers';

describe.each(BUILTIN_LEVELS)('built-in level $name', def => {
  it('no hole mouth is covered by a platform, so the player fits standing on it', () => {
    const state = initialState(0, customLevel(def));
    for (const [i, { from, to }] of (state.holes ?? []).entries())
      expect({ hole: i, open: [from, to].map(at => standable(state, at)) }).toEqual({ hole: i, open: [true, true] });
  });

  it('every hole can be reached by walking, jumping or other holes', () => {
    const state = initialState(0, customLevel(def));
    state.enemies = [];
    const surfaces = surfacesOf(state);
    const mouths = (state.holes ?? []).flatMap(({ from, to }) => [
      { at: from, out: to },
      { at: to, out: from },
    ]);
    const reached = new Set([surfaces.find(surface => holds(surface, { x: state.player.x, y: GROUND })) as Box]);
    const queue = [...reached];
    const visit = (surface: Box | undefined) => {
      if (!surface || reached.has(surface)) return;
      reached.add(surface);
      queue.push(surface);
    };
    while (queue.length) {
      const from = queue.shift() as Box;
      for (const { at, out } of mouths)
        if (holds(from, at) && standable(state, at)) visit(surfaces.find(surface => holds(surface, out)));
      for (const to of surfaces) if (!reached.has(to) && jumpable(state, from, to)) visit(to);
    }
    for (const [i, { from, to }] of (state.holes ?? []).entries()) {
      const ok = [from, to].some(at => standable(state, at) && [...reached].some(surface => holds(surface, at)));
      expect({ hole: i, ok }).toEqual({ hole: i, ok: true });
    }
  });

  it('each platform can be reached by a real jump from the one before (or the ground, or a cube)', () => {
    const state = initialState(0, customLevel(def));
    state.enemies = [];
    const platforms = state.platforms;
    const viaHole = (other: Box) =>
      (state.holes ?? []).some(({ to }) => to.y === other.y && to.x >= other.x && to.x <= other.x + other.w);
    for (let i = 1; i < platforms.length; i++) {
      if (platforms[i].h > 200 || viaHole(platforms[i])) continue;
      const froms = [
        platforms[i - 1],
        floor(platforms[i].x - 80),
        floor(platforms[i].x + platforms[i].w + 56),
        state.shelf,
        { ...floor(platforms[i].x - 40), y: GROUND - 28 },
      ];
      const ok = froms.some(from => reach(structuredClone(state), from, platforms[i]));
      expect({ platform: i, ok }).toEqual({ platform: i, ok: true });
    }
  });

  it('slimes start on a platform or the ground, and nothing overlaps the puzzle', () => {
    const state = initialState(0, customLevel(def));
    for (let frame = 0; frame < 30; frame++) tick(state, idle);
    const tops = state.platforms.map(platform => platform.y);
    for (const enemy of state.enemies) expect(tops).toContain(enemy.y + enemy.h);
    const portal = { x: state.portalX, y: state.portalY - PORTAL_H, w: PORTAL_W, h: PORTAL_H };
    const pieces = [
      state.shelf,
      { ...state.gate, y: state.gate.y + 1 },
      ...state.plates,
      ...state.cubes,
      portal,
      state.key,
    ];
    for (const extra of state.platforms.slice(1))
      for (const other of pieces) expect(overlaps(extra, other)).toBe(false);
  });

  it('the key gem floats just above a platform, so it can be picked up', () => {
    const { key, platforms } = initialState(0, customLevel(def));
    const gap = (platform: Box) => platform.y - key.y - key.h;
    expect(
      platforms.some(platform => gap(platform) >= 0 && gap(platform) <= 30 && overlaps(key, { ...platform, y: key.y }))
    ).toBe(true);
  });

  it('every plate rests on top of a platform or the shelf, so a cube set on it presses it', () => {
    const state = initialState(0, customLevel(def));
    const tops = [...state.platforms, state.shelf].map(platform => platform.y);
    for (const plate of state.plates) expect(tops).toContain(plate.y + plate.h);
  });

  it('the puzzle opens the gate, and with the key gem the portal then wins', () => {
    const state = initialState(0, customLevel(def));
    state.enemies = [];
    state.cubes.forEach((cube, i) => Object.assign(cube, { x: state.plates[i].x + 4, y: state.plates[i].y - cube.h }));
    Object.assign(state.player, { x: state.key.x, y: state.key.y, vy: 0 });
    tick(state, idle);
    expect(state.key.got).toBe(true);
    Object.assign(state.player, { x: state.gate.x - 60, y: GROUND - state.player.h, vy: 0, ground: true });
    for (let frame = 0; frame < 30; frame++) tick(state, idle);
    expect(state.open).toBe(true);
    for (let frame = 0; frame < 300 && state.status === 'play'; frame++) tick(state, { ...idle, right: true });
    expect(state.status).toBe('win');
  });
});
