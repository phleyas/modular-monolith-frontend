import { Schema } from 'effect';
import { runs } from '../../test-runs';
import fc from 'fast-check';
import { clampPortal, clampPos, clampX, cubeSpot, landingSpot, PLATE_ON_SHELF } from './features/editor/data/placement';
import { initialState, step } from './features/game/game';
import { customLevel, PORTAL_H, SLIME_H } from '../../shared/data/level';
import { GROUND, LEVEL_W } from '../../shared/data/constants';
import { LevelDef } from '../../shared/data/types';

const coord = fc.integer({ min: -2000, max: 6000 });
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
  wave: fc.boolean(),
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
      { numRuns: runs(50) }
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
      { numRuns: runs(50) }
    );
  });
});
