import { Schema } from 'effect';
import fc from 'fast-check';
import { clampPortal, clampPos, clampX, cubeSpot, landingSpot, PLATE_ON_SHELF, SNAP } from './editor';
import { initialState, step } from './game';
import { customLevel, GROUND, LEVEL_W, PORTAL_H, PORTAL_X, SLIME_H } from './level';
import { LevelDef } from './types';

const coord = fc.integer({ min: -2000, max: 6000 });
const width = fc.integer({ min: 8, max: 400 });
const point = fc.record({ x: coord, y: coord });
const platform = fc.record({
  x: fc.integer({ min: 0, max: LEVEL_W - 64 }),
  y: fc.integer({ min: 100, max: GROUND - 60 }),
  w: fc.constantFrom(32, 64, 128),
  h: fc.constantFrom(8, 16),
  kind: fc.constantFrom('stone' as const, 'slab' as const, 'ledge' as const, 'moss' as const, 'ice' as const),
});
const input = fc.record({
  left: fc.boolean(),
  right: fc.boolean(),
  jump: fc.boolean(),
  attack: fc.boolean(),
  grab: fc.boolean(),
});

const editedDef = fc
  .record({
    platforms: fc.array(platform, { maxLength: 12 }),
    gems: fc.array(point, { maxLength: 6 }),
    slimes: fc.array(fc.record({ x: coord, y: coord, old: fc.boolean() }), { maxLength: 8 }),
    cubes: fc.tuple(point, point),
    shelf: point,
    plate: point,
    gate: coord,
    key: point,
    portal: coord,
  })
  .map(r => {
    const shelf = clampPos(r.shelf.x, r.shelf.y, 80);
    const plate = landingSpot(r.plate.x, r.plate.y, 36, 6, r.platforms);
    return {
      id: 'id',
      name: 'name',
      platforms: r.platforms,
      gems: r.gems.map(g => clampPos(g.x, g.y, 16)),
      slimeXs: r.slimes.map(s => (s.old ? clampX(s.x, 24) : landingSpot(s.x, s.y, 24, SLIME_H, r.platforms))),
      key: clampPos(r.key.x, r.key.y, 20),
      portalX: clampPortal(r.portal),
      portalY: landingSpot(r.portal, r.key.y, 60, PORTAL_H, r.platforms).y + PORTAL_H,
      puzzle: {
        cubes: r.cubes.map(c => cubeSpot(c.x, c.y, [...r.platforms, { ...shelf, w: 80, h: 14 }], clampX(r.gate, 16))),
        shelf,
        plateX: [plate.x, shelf.x + PLATE_ON_SHELF],
        plateY: plate.y,
        gateX: clampX(r.gate, 16),
      },
    };
  });

describe('editor clamps', () => {
  it('snaps items to the grid and keeps them inside the level', () => {
    expect(clampPos(13, 21, 64)).toEqual({ x: 16, y: 24 });
    expect(clampPos(-50, -50, 64)).toEqual({ x: 0, y: 0 });
    expect(clampPos(99999, 99999, 64)).toEqual({ x: LEVEL_W - 64, y: GROUND - 60 });
  });

  it('keeps sliding pieces and the portal inside the level', () => {
    expect(clampX(-5, 36)).toBe(0);
    expect(clampX(99999, 36)).toBe(LEVEL_W - 40);
    expect(clampPortal(99999)).toBe(PORTAL_X);
    expect(clampPortal(-99)).toBe(0);
  });

  it('clampPos keeps any drop inside the level, above the ground, and is idempotent', () => {
    fc.assert(
      fc.property(coord, coord, width, (x, y, w) => {
        const p = clampPos(x, y, w);
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x + w).toBeLessThanOrEqual(LEVEL_W);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThanOrEqual(GROUND - 60);
        expect(clampPos(p.x, p.y, w)).toEqual(p);
      })
    );
  });

  it('a drop well inside the level lands within half a grid cell of the cursor', () => {
    fc.assert(
      fc.property(fc.integer({ min: 8, max: 2000 }), fc.integer({ min: 8, max: GROUND - 68 }), (x, y) => {
        const p = clampPos(x, y, 64);
        expect(Math.abs(p.x - x)).toBeLessThanOrEqual(4);
        expect(Math.abs(p.y - y)).toBeLessThanOrEqual(4);
      })
    );
  });

  it('clampX and clampPortal stay inside the level and are idempotent', () => {
    fc.assert(
      fc.property(coord, width, (x, w) => {
        const cx = clampX(x, w);
        expect(cx).toBeGreaterThanOrEqual(0);
        expect(cx + w).toBeLessThanOrEqual(LEVEL_W);
        expect(clampX(cx, w)).toBe(cx);
        const px = clampPortal(x);
        expect(px).toBeGreaterThanOrEqual(0);
        expect(px).toBeLessThanOrEqual(PORTAL_X);
        expect(clampPortal(px)).toBe(px);
      })
    );
  });

  it('a dropped slime stands on the ground or on the nearest platform under the cursor', () => {
    fc.assert(
      fc.property(coord, coord, fc.array(platform, { maxLength: 12 }), (x, y, platforms) => {
        const s = landingSpot(x, y, 24, SLIME_H, platforms);
        const under = platforms.filter(p => p.x < s.x + 24 && p.x + p.w > s.x && p.y + SNAP >= y);
        const floor = s.y + SLIME_H;
        expect(floor === GROUND || under.some(p => p.y === floor)).toBe(true);
        for (const p of under) expect(p.y).toBeGreaterThanOrEqual(floor);
      })
    );
  });
});

describe('edited levels', () => {
  it('survive a JSON round trip through the LevelDef schema unchanged', () => {
    fc.assert(
      fc.property(editedDef, def => {
        const json = JSON.stringify(Schema.encodeSync(LevelDef)(def));
        expect(Schema.decodeUnknownSync(LevelDef)(JSON.parse(json))).toEqual(def);
      })
    );
  });

  it('start the game with every piece where the editor put it', () => {
    fc.assert(
      fc.property(editedDef, def => {
        const s = initialState(0, customLevel(def));
        const { puzzle } = def;
        expect(s.portalX).toBe(def.portalX);
        expect(s.portalY).toBe(def.portalY);
        expect(s.key).toMatchObject(def.key);
        expect(s.gate.x).toBe(puzzle.gateX);
        expect(s.shelf).toMatchObject(puzzle.shelf);
        expect(s.cubes.map(c => ({ x: c.x, y: c.y }))).toEqual(puzzle.cubes);
        expect(s.plates.map(p => p.x)).toEqual(puzzle.plateX);
        expect(s.plates[0].y).toBe(puzzle.plateY);
        expect(s.plates[1].y + s.plates[1].h).toBe(puzzle.shelf.y);
        expect(s.enemies).toHaveLength(def.slimeXs.length);
        for (const e of s.enemies) expect(e.y + e.h).toBeLessThanOrEqual(GROUND);
      })
    );
  });

  it('never let a slime sink through the ground or leave the level, whatever the player does', () => {
    fc.assert(
      fc.property(editedDef, fc.array(input, { maxLength: 200 }), (def, ins) => {
        const s = initialState(0, customLevel(def));
        for (const i of ins) {
          step(s, i);
          for (const e of s.enemies) {
            expect(Number.isFinite(e.x) && Number.isFinite(e.y)).toBe(true);
            expect(e.y + e.h).toBeLessThanOrEqual(GROUND);
          }
        }
      }),
      { numRuns: 50 }
    );
  });

  it('keep the shelf and its plate where they were placed for the whole game', () => {
    fc.assert(
      fc.property(editedDef, fc.array(input, { maxLength: 200 }), (def, ins) => {
        const s = initialState(0, customLevel(def));
        for (const i of ins) step(s, i);
        expect(s.shelf).toMatchObject(def.puzzle.shelf);
        expect(s.plates[1].y + s.plates[1].h).toBe(def.puzzle.shelf.y);
      }),
      { numRuns: 50 }
    );
  });
});
