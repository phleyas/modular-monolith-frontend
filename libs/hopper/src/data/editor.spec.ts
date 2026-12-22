import { Schema } from 'effect';
import fc from 'fast-check';
import { clampPortal, clampPos, clampX, cubeSpot, landingSpot, PLATE_ON_SHELF, SNAP } from './editor';
import { initialState, step } from './game';
import { customLevel, GROUND, LEVEL_W, PORTAL_H, SLIME_H } from './level';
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
  .map(raw => {
    const shelf = clampPos(raw.shelf.x, raw.shelf.y, 80);
    const plate = landingSpot(raw.plate.x, raw.plate.y, 36, 6, raw.platforms);
    return {
      id: 'id',
      name: 'name',
      platforms: raw.platforms,
      gems: raw.gems.map(gemSpot => clampPos(gemSpot.x, gemSpot.y, 16)),
      slimeXs: raw.slimes.map(slime =>
        slime.old ? clampX(slime.x, 24) : landingSpot(slime.x, slime.y, 24, SLIME_H, raw.platforms)
      ),
      key: clampPos(raw.key.x, raw.key.y, 20),
      portalX: clampPortal(raw.portal),
      portalY: landingSpot(raw.portal, raw.key.y, 60, PORTAL_H, raw.platforms).y + PORTAL_H,
      puzzle: {
        cubes: raw.cubes.map(cube =>
          cubeSpot(cube.x, cube.y, [...raw.platforms, { ...shelf, w: 80, h: 14 }], clampX(raw.gate, 16))
        ),
        shelf,
        plateX: [plate.x, shelf.x + PLATE_ON_SHELF],
        plateY: plate.y,
        gateX: clampX(raw.gate, 16),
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
    expect(clampPortal(99999)).toBe(LEVEL_W - 60);
    expect(clampPortal(-99)).toBe(0);
  });

  it('clampPos keeps any drop inside the level, above the ground, and is idempotent', () => {
    fc.assert(
      fc.property(coord, coord, width, (x, y, w) => {
        const clamped = clampPos(x, y, w);
        expect(clamped.x).toBeGreaterThanOrEqual(0);
        expect(clamped.x + w).toBeLessThanOrEqual(LEVEL_W);
        expect(clamped.y).toBeGreaterThanOrEqual(0);
        expect(clamped.y).toBeLessThanOrEqual(GROUND - 60);
        expect(clampPos(clamped.x, clamped.y, w)).toEqual(clamped);
      })
    );
  });

  it('a drop well inside the level lands within half a grid cell of the cursor', () => {
    fc.assert(
      fc.property(fc.integer({ min: 8, max: 2000 }), fc.integer({ min: 8, max: GROUND - 68 }), (x, y) => {
        const clamped = clampPos(x, y, 64);
        expect(Math.abs(clamped.x - x)).toBeLessThanOrEqual(4);
        expect(Math.abs(clamped.y - y)).toBeLessThanOrEqual(4);
      })
    );
  });

  it('clampX and clampPortal stay inside the level and are idempotent', () => {
    fc.assert(
      fc.property(coord, width, (x, w) => {
        const clampedX = clampX(x, w);
        expect(clampedX).toBeGreaterThanOrEqual(0);
        expect(clampedX + w).toBeLessThanOrEqual(LEVEL_W);
        expect(clampX(clampedX, w)).toBe(clampedX);
        const portalX = clampPortal(x);
        expect(portalX).toBeGreaterThanOrEqual(0);
        expect(portalX + 60).toBeLessThanOrEqual(LEVEL_W);
        expect(clampPortal(portalX)).toBe(portalX);
      })
    );
  });

  it('a dropped slime stands on the ground or on the nearest platform under the cursor', () => {
    fc.assert(
      fc.property(coord, coord, fc.array(platform, { maxLength: 12 }), (x, y, platforms) => {
        const landing = landingSpot(x, y, 24, SLIME_H, platforms);
        const under = platforms.filter(
          platform => platform.x < landing.x + 24 && platform.x + platform.w > landing.x && platform.y + SNAP >= y
        );
        const floor = landing.y + SLIME_H;
        expect(floor === GROUND || under.some(platform => platform.y === floor)).toBe(true);
        for (const below of under) expect(below.y).toBeGreaterThanOrEqual(floor);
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
        const state = initialState(0, customLevel(def));
        const { puzzle } = def;
        expect(state.portalX).toBe(def.portalX);
        expect(state.portalY).toBe(def.portalY);
        expect(state.key).toMatchObject(def.key);
        expect(state.gate.x).toBe(puzzle.gateX);
        expect(state.shelf).toMatchObject(puzzle.shelf);
        expect(state.cubes.map(cube => ({ x: cube.x, y: cube.y }))).toEqual(puzzle.cubes);
        expect(state.plates.map(plate => plate.x)).toEqual(puzzle.plateX);
        expect(state.plates[0].y).toBe(puzzle.plateY);
        expect(state.plates[1].y + state.plates[1].h).toBe(puzzle.shelf.y);
        expect(state.enemies).toHaveLength(def.slimeXs.length);
        for (const enemy of state.enemies) expect(enemy.y + enemy.h).toBeLessThanOrEqual(GROUND);
      })
    );
  });

  it('never let a slime sink through the ground or leave the level, whatever the player does', () => {
    fc.assert(
      fc.property(editedDef, fc.array(input, { maxLength: 200 }), (def, inputs) => {
        const state = initialState(0, customLevel(def));
        for (const i of inputs) {
          step(state, i);
          for (const enemy of state.enemies) {
            expect(Number.isFinite(enemy.x) && Number.isFinite(enemy.y)).toBe(true);
            expect(enemy.y + enemy.h).toBeLessThanOrEqual(GROUND);
          }
        }
      }),
      { numRuns: 50 }
    );
  });

  it('keep the shelf and its plate where they were placed for the whole game', () => {
    fc.assert(
      fc.property(editedDef, fc.array(input, { maxLength: 200 }), (def, inputs) => {
        const state = initialState(0, customLevel(def));
        for (const i of inputs) step(state, i);
        expect(state.shelf).toMatchObject(def.puzzle.shelf);
        expect(state.plates[1].y + state.plates[1].h).toBe(def.puzzle.shelf.y);
      }),
      { numRuns: 50 }
    );
  });
});
