import * as ecs from '../data/world';
import { initialState, tick } from '../sim/game';
import { BUILTIN_LEVELS } from '../../../shared/level/builtin-levels';
import { customLevel, PORTAL_H, PORTAL_W } from '../../../shared/level/level';
import { GROUND } from '../../../shared/level/constants';
import { overlaps } from '../../../shared/level/rules';
import type { Box } from '../../../shared/level/types';
import { idle, reach, floor, surfacesOf, holds, standable, jumpable } from '../../../test-helpers';

describe.each(BUILTIN_LEVELS)('built-in level $name', def => {
  it('no hole mouth is covered by a platform, so the player fits standing on it', () => {
    const state = initialState(0, customLevel(def));
    for (const [i, { from, to }] of ecs.holeList(state).entries())
      expect({ hole: i, open: [from, to].map(at => standable(state, at)) }).toEqual({ hole: i, open: [true, true] });
  });

  it('every hole can be reached by walking, jumping or other holes', () => {
    const state = initialState(0, customLevel(def));
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
    const surfaces = surfacesOf(state);
    const mouths = ecs.holeList(state).flatMap(({ from, to }) => [
      { at: from, out: to },
      { at: to, out: from },
    ]);
    const reached = new Set([
      surfaces.find(surface => holds(surface, { x: ecs.body(state, ecs.playerOf(state)).x, y: GROUND })) as Box,
    ]);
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
    for (const [i, { from, to }] of ecs.holeList(state).entries()) {
      const ok = [from, to].some(at => standable(state, at) && [...reached].some(surface => holds(surface, at)));
      expect({ hole: i, ok }).toEqual({ hole: i, ok: true });
    }
  });

  it('each platform can be reached by a real jump from the one before (or the ground, or a cube)', () => {
    const state = initialState(0, customLevel(def));
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
    const platforms = ecs.platformsOf(state);
    const viaHole = (other: Box) =>
      ecs.holeList(state).some(({ to }) => to.y === other.y && to.x >= other.x && to.x <= other.x + other.w);
    for (let i = 1; i < platforms.length; i++) {
      if (ecs.body(state, platforms[i]).h > 200 || viaHole(ecs.body(state, platforms[i]))) continue;
      const froms = [
        ecs.body(state, platforms[i - 1]),
        floor(ecs.body(state, platforms[i]).x - 80),
        floor(ecs.body(state, platforms[i]).x + ecs.body(state, platforms[i]).w + 56),
        ecs.body(state, ecs.shelfOf(state)),
        { ...floor(ecs.body(state, platforms[i]).x - 40), y: GROUND - 28 },
      ];
      const ok = froms.some(from => reach(structuredClone(state), from, ecs.body(state, platforms[i])));
      expect({ platform: i, ok }).toEqual({ platform: i, ok: true });
    }
  });

  it('slimes start on a platform or the ground, and nothing overlaps the puzzle', () => {
    const state = initialState(0, customLevel(def));
    for (let frame = 0; frame < 30; frame++) tick(state, idle);
    const tops = ecs.platformsOf(state).map(platform => ecs.body(state, platform).y);
    for (const enemy of ecs.enemiesOf(state))
      expect(tops).toContain(ecs.body(state, enemy).y + ecs.body(state, enemy).h);
    const portal = { x: ecs.portalX(state), y: ecs.portalY(state) - PORTAL_H, w: PORTAL_W, h: PORTAL_H };
    const pieces = [
      ecs.body(state, ecs.shelfOf(state)),
      { ...ecs.body(state, ecs.gateOf(state)), y: ecs.body(state, ecs.gateOf(state)).y + 1 },
      ...ecs.platesOf(state).map(plate => ecs.body(state, plate)),
      ...ecs.cratesOf(state).map(cube => ecs.body(state, cube)),
      portal,
      ecs.body(state, ecs.keyEntity(state)),
    ];
    for (const extra of ecs.platformsOf(state).slice(1))
      for (const other of pieces) expect(overlaps(ecs.body(state, extra), other)).toBe(false);
  });

  it('the key gem floats just above a platform, so it can be picked up', () => {
    const state = initialState(0, customLevel(def));
    const gap = (platform: Box) =>
      platform.y - ecs.body(state, ecs.keyEntity(state)).y - ecs.body(state, ecs.keyEntity(state)).h;
    expect(
      ecs
        .platformsOf(state)
        .some(
          platform =>
            gap(ecs.body(state, platform)) >= 0 &&
            gap(ecs.body(state, platform)) <= 30 &&
            overlaps(ecs.body(state, ecs.keyEntity(state)), {
              ...ecs.body(state, platform),
              y: ecs.body(state, ecs.keyEntity(state)).y,
            })
        )
    ).toBe(true);
  });

  it('every plate rests on top of a platform or the shelf, so a cube set on it presses it', () => {
    const state = initialState(0, customLevel(def));
    const tops = [...ecs.platformsOf(state), ecs.shelfOf(state)].map(platform => ecs.body(state, platform).y);
    for (const plate of ecs.platesOf(state))
      expect(tops).toContain(ecs.body(state, plate).y + ecs.body(state, plate).h);
  });

  it('the puzzle opens the gate, and with the key gem the portal then wins', () => {
    const state = initialState(0, customLevel(def));
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
    ecs.cratesOf(state).forEach((cube, i) =>
      Object.assign(ecs.body(state, cube), {
        x: ecs.body(state, ecs.platesOf(state)[i]).x + 4,
        y: ecs.body(state, ecs.platesOf(state)[i]).y - ecs.body(state, cube).h,
      })
    );
    Object.assign(ecs.body(state, ecs.playerOf(state)), {
      x: ecs.body(state, ecs.keyEntity(state)).x,
      y: ecs.body(state, ecs.keyEntity(state)).y,
    });
    ecs.velocity(state, ecs.playerOf(state)).vy = 0;
    tick(state, idle);
    expect(ecs.pickup(state, ecs.keyEntity(state)).got).toBe(true);
    Object.assign(ecs.body(state, ecs.playerOf(state)), {
      x: ecs.body(state, ecs.gateOf(state)).x - 60,
      y: GROUND - ecs.body(state, ecs.playerOf(state)).h,
    });
    ecs.velocity(state, ecs.playerOf(state)).vy = 0;
    ecs.grounded(state, ecs.playerOf(state)).on = true;
    for (let frame = 0; frame < 30; frame++) tick(state, idle);
    expect(ecs.session(state).open).toBe(true);
    for (let frame = 0; frame < 300 && ecs.session(state).status === 'play'; frame++)
      tick(state, { ...idle, right: true });
    expect(ecs.session(state).status).toBe('win');
  });
});
