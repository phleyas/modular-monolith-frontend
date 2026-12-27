import * as ecs from '../data/world';
import { initialState, tick } from '../sim/game';
import { overlaps } from '../../../shared/level/rules';
import fc from 'fast-check';
import { customLevel, DEFAULT_PUZZLE, finaleAt, PORTAL_X, PUZZLE } from '../../../shared/level/level';
import { GROUND } from '../../../shared/level/constants';
import { place, placeCrate } from '../../../test-helpers';

describe('customLevel finale', () => {
  const base = { platforms: [], gems: [], slimeXs: [] };

  it('uses the default finale when none is given', () => {
    const state = initialState(0, customLevel(base));
    expect(ecs.portalX(state)).toBe(PORTAL_X);
    expect(ecs.body(state, ecs.gateOf(state)).x).toBe(PUZZLE.gate.x);
    expect(ecs.body(state, ecs.keyEntity(state))).toMatchObject(PUZZLE.key);
  });

  it('moves the puzzle, key gem and portal where the level says', () => {
    const puzzle = {
      ...DEFAULT_PUZZLE,
      cubes: [
        { x: 100, y: 900 },
        { x: 200, y: 900 },
      ],
      shelf: { x: 400, y: 800 },
      plateX: [600, 425],
      gateX: 700,
    };
    const state = initialState(0, customLevel({ ...base, puzzle, portalX: 2000, key: { x: 500, y: 600 } }));
    expect(ecs.portalX(state)).toBe(2000);
    expect(ecs.body(state, ecs.gateOf(state)).x).toBe(700);
    expect(ecs.cratesOf(state).map(cube => ecs.body(state, cube).x)).toEqual([100, 200]);
    expect(ecs.body(state, ecs.shelfOf(state))).toMatchObject({ x: 400, y: 800 });
    expect(ecs.platesOf(state).map(plate => ecs.body(state, plate).x)).toEqual([600, 425]);
    expect(ecs.body(state, ecs.platesOf(state)[1]).y).toBe(800 - ecs.body(state, ecs.platesOf(state)[1]).h);
    expect(ecs.body(state, ecs.keyEntity(state))).toMatchObject({ x: 500, y: 600 });
  });

  it('a raised floor plate and portal stay where they were placed', () => {
    const shelf = { x: 1000, y: 700, w: 200, h: 16, kind: 'stone' as const };
    const state = initialState(
      0,
      customLevel({
        ...base,
        platforms: [shelf],
        portalX: 1100,
        portalY: 700,
        puzzle: { ...DEFAULT_PUZZLE, plateY: 694 },
      })
    );
    expect(ecs.body(state, ecs.platesOf(state)[0]).y).toBe(694);
    expect(ecs.portalY(state)).toBe(700);
    const idle = { left: false, right: false, jump: false, attack: false, grab: false, wave: false };
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
    ecs.pickup(state, ecs.keyEntity(state)).got = true;
    place(state, { x: 1150, y: GROUND - ecs.body(state, ecs.playerOf(state)).h, ground: true });
    tick(state, idle);
    expect(ecs.session(state).status).toBe('play');
    place(state, { x: 1150, y: 700 - ecs.body(state, ecs.playerOf(state)).h, ground: true });
    tick(state, idle);
    expect(ecs.session(state).status).toBe('win');
  });

  it('a shifted finale keeps its layout and still opens the gate and wins', () => {
    expect(finaleAt(0)).toEqual({ key: PUZZLE.key, portalX: PORTAL_X, portalY: GROUND, puzzle: DEFAULT_PUZZLE });
    fc.assert(
      fc.property(fc.integer({ min: -1400, max: 0 }), dx => {
        const state = initialState(0, customLevel({ ...base, ...finaleAt(dx) }));
        const idle = { left: false, right: false, jump: false, attack: false, grab: false, wave: false };
        ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
        expect(ecs.portalX(state) - ecs.body(state, ecs.gateOf(state)).x).toBe(PORTAL_X - PUZZLE.gate.x);
        ecs.cratesOf(state).forEach((cube, i) =>
          placeCrate(state, cube, {
            x: ecs.body(state, ecs.platesOf(state)[i]).x + 4,
            y: ecs.body(state, ecs.platesOf(state)[i]).y - ecs.body(state, cube).h,
          })
        );
        place(state, {
          x: ecs.body(state, ecs.gateOf(state)).x - 60,
          y: GROUND - ecs.body(state, ecs.playerOf(state)).h,
          ground: true,
        });
        for (let frame = 0; frame < 30; frame++) tick(state, idle);
        expect(ecs.session(state).open).toBe(true);
        for (let frame = 0; frame < 200 && ecs.session(state).status === 'play'; frame++)
          tick(state, { ...idle, right: true });
        expect(ecs.pickup(state, ecs.keyEntity(state)).got).toBe(true);
        expect(ecs.session(state).status).toBe('win');
      })
    );
  });

  it('a cube placed in the gate or inside a platform stays in the level', () => {
    const idle = { left: false, right: false, jump: false, attack: false, grab: false, wave: false };
    const pillar = { x: 480, y: 700, w: 64, h: 64, kind: 'pillar' as const };
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 3170 }), fc.integer({ min: 0, max: GROUND - 28 }), (x, y) => {
        const cubes = [{ x, y }, DEFAULT_PUZZLE.cubes[1]];
        const state = initialState(
          0,
          customLevel({ ...base, platforms: [pillar], puzzle: { ...DEFAULT_PUZZLE, cubes } })
        );
        ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
        place(state, { x: 100, y: GROUND - ecs.body(state, ecs.playerOf(state)).h });
        for (let frame = 0; frame < 150; frame++) tick(state, idle);
        const cube = ecs.cratesOf(state)[0];
        expect(ecs.body(state, cube).y).toBeGreaterThanOrEqual(0);
        expect(ecs.body(state, cube).y + ecs.body(state, cube).h).toBeLessThanOrEqual(GROUND);
        expect(overlaps(ecs.body(state, cube), ecs.body(state, ecs.gateOf(state)))).toBe(false);
      })
    );
  });

  it('walking into a cube only nudges it along, wherever the portal is', () => {
    const idle = { left: false, right: false, jump: false, attack: false, grab: false, wave: false };
    fc.assert(
      fc.property(fc.integer({ min: 0, max: PORTAL_X }), fc.boolean(), (portalX, right) => {
        const state = initialState(0, customLevel({ ...base, portalX }));
        ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
        const cube = ecs.cratesOf(state)[0];
        place(state, {
          x: right ? ecs.body(state, cube).x - 60 : ecs.body(state, cube).x + 60,
          y: GROUND - ecs.body(state, ecs.playerOf(state)).h,
          ground: true,
        });
        for (let frame = 0; frame < 40; frame++) {
          const x = ecs.body(state, cube).x;
          tick(state, { ...idle, right, left: !right });
          expect(Math.abs(ecs.body(state, cube).x - x)).toBeLessThan(12);
        }
      })
    );
  });

  it('jumping into the open portal wins only once the player lands, never in mid-air', () => {
    const idle = { left: false, right: false, jump: false, attack: false, grab: false, wave: false };
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 60 }), fc.integer({ min: 0, max: 20 }), (dx, hold) => {
        const state = initialState(0, customLevel(base));
        ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
        ecs.pickup(state, ecs.keyEntity(state)).got = true;
        place(state, {
          x: ecs.portalX(state) - 80 + dx,
          y: GROUND - ecs.body(state, ecs.playerOf(state)).h,
          ground: true,
          vx: 0,
          vy: 0,
        });
        for (let frame = 0; frame < 120 && ecs.session(state).status === 'play'; frame++)
          tick(state, { ...idle, right: frame < hold + 10, jump: frame === 0 });
        if (ecs.session(state).status === 'win')
          expect(ecs.body(state, ecs.playerOf(state)).y + ecs.body(state, ecs.playerOf(state)).h).toBe(GROUND);
      })
    );
  });
});
