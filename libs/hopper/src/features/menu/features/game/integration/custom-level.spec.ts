import { initialState, tick } from '../game';
import { overlaps } from '../../../../../shared/data/rules';
import fc from 'fast-check';
import { customLevel, DEFAULT_PUZZLE, finaleAt, PORTAL_X, PUZZLE } from '../../../../../shared/data/level';
import { GROUND } from '../../../../../shared/data/constants';

describe('customLevel finale', () => {
  const base = { platforms: [], gems: [], slimeXs: [] };

  it('uses the default finale when none is given', () => {
    const state = initialState(0, customLevel(base));
    expect(state.portalX).toBe(PORTAL_X);
    expect(state.gate.x).toBe(PUZZLE.gate.x);
    expect(state.key).toMatchObject(PUZZLE.key);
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
    expect(state.portalX).toBe(2000);
    expect(state.gate.x).toBe(700);
    expect(state.cubes.map(cube => cube.x)).toEqual([100, 200]);
    expect(state.shelf).toMatchObject({ x: 400, y: 800 });
    expect(state.plates.map(plate => plate.x)).toEqual([600, 425]);
    expect(state.plates[1].y).toBe(800 - state.plates[1].h);
    expect(state.key).toMatchObject({ x: 500, y: 600 });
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
    expect(state.plates[0].y).toBe(694);
    expect(state.portalY).toBe(700);
    const idle = { left: false, right: false, jump: false, attack: false, grab: false, wave: false };
    state.enemies = [];
    state.key.got = true;
    Object.assign(state.player, { x: 1150, y: GROUND - state.player.h, ground: true });
    tick(state, idle);
    expect(state.status).toBe('play');
    Object.assign(state.player, { x: 1150, y: 700 - state.player.h, ground: true });
    tick(state, idle);
    expect(state.status).toBe('win');
  });

  it('a shifted finale keeps its layout and still opens the gate and wins', () => {
    expect(finaleAt(0)).toEqual({ key: PUZZLE.key, portalX: PORTAL_X, portalY: GROUND, puzzle: DEFAULT_PUZZLE });
    fc.assert(
      fc.property(fc.integer({ min: -1400, max: 0 }), dx => {
        const state = initialState(0, customLevel({ ...base, ...finaleAt(dx) }));
        const idle = { left: false, right: false, jump: false, attack: false, grab: false, wave: false };
        state.enemies = [];
        expect(state.portalX - state.gate.x).toBe(PORTAL_X - PUZZLE.gate.x);
        state.cubes.forEach((cube, i) =>
          Object.assign(cube, { x: state.plates[i].x + 4, y: state.plates[i].y - cube.h })
        );
        Object.assign(state.player, { x: state.gate.x - 60, y: GROUND - state.player.h, ground: true });
        for (let frame = 0; frame < 30; frame++) tick(state, idle);
        expect(state.open).toBe(true);
        for (let frame = 0; frame < 200 && state.status === 'play'; frame++) tick(state, { ...idle, right: true });
        expect(state.key.got).toBe(true);
        expect(state.status).toBe('win');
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
        state.enemies = [];
        Object.assign(state.player, { x: 100, y: GROUND - state.player.h });
        for (let frame = 0; frame < 150; frame++) tick(state, idle);
        const cube = state.cubes[0];
        expect(cube.y).toBeGreaterThanOrEqual(0);
        expect(cube.y + cube.h).toBeLessThanOrEqual(GROUND);
        expect(overlaps(cube, state.gate)).toBe(false);
      })
    );
  });

  it('walking into a cube only nudges it along, wherever the portal is', () => {
    const idle = { left: false, right: false, jump: false, attack: false, grab: false, wave: false };
    fc.assert(
      fc.property(fc.integer({ min: 0, max: PORTAL_X }), fc.boolean(), (portalX, right) => {
        const state = initialState(0, customLevel({ ...base, portalX }));
        state.enemies = [];
        const cube = state.cubes[0];
        Object.assign(state.player, { x: right ? cube.x - 60 : cube.x + 60, y: GROUND - state.player.h, ground: true });
        for (let frame = 0; frame < 40; frame++) {
          const x = cube.x;
          tick(state, { ...idle, right, left: !right });
          expect(Math.abs(cube.x - x)).toBeLessThan(12);
        }
      })
    );
  });

  it('jumping into the open portal wins only once the player lands, never in mid-air', () => {
    const idle = { left: false, right: false, jump: false, attack: false, grab: false, wave: false };
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 60 }), fc.integer({ min: 0, max: 20 }), (dx, hold) => {
        const state = initialState(0, customLevel(base));
        state.enemies = [];
        state.key.got = true;
        Object.assign(state.player, {
          x: state.portalX - 80 + dx,
          y: GROUND - state.player.h,
          ground: true,
          vx: 0,
          vy: 0,
        });
        for (let frame = 0; frame < 120 && state.status === 'play'; frame++)
          tick(state, { ...idle, right: frame < hold + 10, jump: frame === 0 });
        if (state.status === 'win') expect(state.player.y + state.player.h).toBe(GROUND);
      })
    );
  });
});
