import fc from 'fast-check';
import { clampPortal, clampPos, clampX, landingSpot, SNAP } from './placement';
import { SLIME_H } from '../../../../../shared/data/level';
import { GROUND, LEVEL_W } from '../../../../../shared/data/constants';

const coord = fc.integer({ min: -2000, max: 6000 });
const width = fc.integer({ min: 8, max: 400 });
const platform = fc.record({
  x: fc.integer({ min: 0, max: LEVEL_W - 64 }),
  y: fc.integer({ min: 100, max: GROUND - 60 }),
  w: fc.constantFrom(32, 64, 128),
  h: fc.constantFrom(8, 16),
  kind: fc.constantFrom('stone' as const, 'slab' as const, 'ledge' as const, 'moss' as const, 'ice' as const),
});
const slimePlatform = { x: 200, y: 900, w: 100, h: 16, kind: 'stone' as const };

describe('placement clamps', () => {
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

  it('a dropped slime lands on the platform under it, else on the ground', () => {
    expect(landingSpot(230, 850, 24, SLIME_H, [slimePlatform])).toEqual({ x: 232, y: slimePlatform.y - SLIME_H });
    expect(landingSpot(230, 915, 24, SLIME_H, [slimePlatform])).toEqual({ x: 232, y: slimePlatform.y - SLIME_H });
    expect(landingSpot(230, 950, 24, SLIME_H, [slimePlatform])).toEqual({ x: 232, y: GROUND - SLIME_H });
    expect(landingSpot(600, 850, 24, SLIME_H, [slimePlatform])).toEqual({ x: 600, y: GROUND - SLIME_H });
  });
});
