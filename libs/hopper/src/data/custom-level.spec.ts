import { initialState, overlaps, step } from './game';
import fc from 'fast-check';
import { customLevel, DEFAULT_PUZZLE, finaleAt, GROUND, PORTAL_X, PUZZLE } from './level';

describe('customLevel finale', () => {
  const base = { platforms: [], gems: [], slimeXs: [] };

  it('uses the default finale when none is given', () => {
    const s = initialState(0, customLevel(base));
    expect(s.portalX).toBe(PORTAL_X);
    expect(s.gate.x).toBe(PUZZLE.gate.x);
    expect(s.key).toMatchObject(PUZZLE.key);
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
    const s = initialState(0, customLevel({ ...base, puzzle, portalX: 2000, key: { x: 500, y: 600 } }));
    expect(s.portalX).toBe(2000);
    expect(s.gate.x).toBe(700);
    expect(s.cubes.map(c => c.x)).toEqual([100, 200]);
    expect(s.shelf).toMatchObject({ x: 400, y: 800 });
    expect(s.plates.map(p => p.x)).toEqual([600, 425]);
    expect(s.plates[1].y).toBe(800 - s.plates[1].h);
    expect(s.key).toMatchObject({ x: 500, y: 600 });
  });

  it('a raised floor plate and portal stay where they were placed', () => {
    const shelf = { x: 1000, y: 700, w: 200, h: 16, kind: 'stone' as const };
    const s = initialState(
      0,
      customLevel({
        ...base,
        platforms: [shelf],
        portalX: 1100,
        portalY: 700,
        puzzle: { ...DEFAULT_PUZZLE, plateY: 694 },
      })
    );
    expect(s.plates[0].y).toBe(694);
    expect(s.portalY).toBe(700);
    const idle = { left: false, right: false, jump: false, attack: false, grab: false };
    s.enemies = [];
    s.key.got = true;
    Object.assign(s.player, { x: 1150, y: GROUND - s.player.h, ground: true });
    step(s, idle);
    expect(s.status).toBe('play');
    Object.assign(s.player, { x: 1150, y: 700 - s.player.h, ground: true });
    step(s, idle);
    expect(s.status).toBe('win');
  });

  it('a shifted finale keeps its layout and still opens the gate and wins', () => {
    expect(finaleAt(0)).toEqual({ key: PUZZLE.key, portalX: PORTAL_X, portalY: GROUND, puzzle: DEFAULT_PUZZLE });
    fc.assert(
      fc.property(fc.integer({ min: -1400, max: 0 }), dx => {
        const s = initialState(0, customLevel({ ...base, ...finaleAt(dx) }));
        const idle = { left: false, right: false, jump: false, attack: false, grab: false };
        s.enemies = [];
        expect(s.portalX - s.gate.x).toBe(PORTAL_X - PUZZLE.gate.x);
        s.cubes.forEach((c, i) => Object.assign(c, { x: s.plates[i].x + 4, y: s.plates[i].y - c.h }));
        Object.assign(s.player, { x: s.gate.x - 60, y: GROUND - s.player.h, ground: true });
        for (let f = 0; f < 30; f++) step(s, idle);
        expect(s.open).toBe(true);
        for (let f = 0; f < 200 && s.status === 'play'; f++) step(s, { ...idle, right: true });
        expect(s.key.got).toBe(true);
        expect(s.status).toBe('win');
      })
    );
  });

  it('a cube placed in the gate or inside a platform stays in the level', () => {
    const idle = { left: false, right: false, jump: false, attack: false, grab: false };
    const pillar = { x: 480, y: 700, w: 64, h: 64, kind: 'pillar' as const };
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 3170 }), fc.integer({ min: 0, max: GROUND - 28 }), (x, y) => {
        const cubes = [{ x, y }, DEFAULT_PUZZLE.cubes[1]];
        const s = initialState(0, customLevel({ ...base, platforms: [pillar], puzzle: { ...DEFAULT_PUZZLE, cubes } }));
        s.enemies = [];
        Object.assign(s.player, { x: 100, y: GROUND - s.player.h });
        for (let f = 0; f < 150; f++) step(s, idle);
        const c = s.cubes[0];
        expect(c.y).toBeGreaterThanOrEqual(0);
        expect(c.y + c.h).toBeLessThanOrEqual(GROUND);
        expect(overlaps(c, s.gate)).toBe(false);
      })
    );
  });

  it('walking into a cube only nudges it along, wherever the portal is', () => {
    const idle = { left: false, right: false, jump: false, attack: false, grab: false };
    fc.assert(
      fc.property(fc.integer({ min: 0, max: PORTAL_X }), fc.boolean(), (portalX, right) => {
        const s = initialState(0, customLevel({ ...base, portalX }));
        s.enemies = [];
        const c = s.cubes[0];
        Object.assign(s.player, { x: right ? c.x - 60 : c.x + 60, y: GROUND - s.player.h, ground: true });
        for (let f = 0; f < 40; f++) {
          const x = c.x;
          step(s, { ...idle, right, left: !right });
          expect(Math.abs(c.x - x)).toBeLessThan(12);
        }
      })
    );
  });

  it('jumping into the open portal wins only once the player lands, never in mid-air', () => {
    const idle = { left: false, right: false, jump: false, attack: false, grab: false };
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 60 }), fc.integer({ min: 0, max: 20 }), (dx, hold) => {
        const s = initialState(0, customLevel(base));
        s.enemies = [];
        s.key.got = true;
        Object.assign(s.player, { x: s.portalX - 80 + dx, y: GROUND - s.player.h, ground: true, vx: 0, vy: 0 });
        for (let f = 0; f < 120 && s.status === 'play'; f++) step(s, { ...idle, right: f < hold + 10, jump: f === 0 });
        if (s.status === 'win') expect(s.player.y + s.player.h).toBe(GROUND);
      })
    );
  });
});
