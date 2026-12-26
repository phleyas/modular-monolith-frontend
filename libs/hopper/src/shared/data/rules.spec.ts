import fc from 'fast-check';
import { floorBelow, lerp, overlaps, pushedAside, setSlide, slideOf } from './rules';

const coord = fc.integer({ min: -2000, max: 6000 });
const size = fc.integer({ min: 1, max: 400 });
const box = fc.record({ x: coord, y: coord, w: size, h: size });

describe('overlaps', () => {
  it('is symmetric, and a box overlaps itself', () => {
    fc.assert(
      fc.property(box, box, (first, second) => {
        expect(overlaps(first, second)).toBe(overlaps(second, first));
        expect(overlaps(first, first)).toBe(true);
      })
    );
  });

  it('boxes that only touch edges do not overlap', () => {
    fc.assert(
      fc.property(box, size, size, (first, w, h) => {
        expect(overlaps(first, { x: first.x + first.w, y: first.y, w, h })).toBe(false);
        expect(overlaps(first, { x: first.x, y: first.y + first.h, w, h })).toBe(false);
      })
    );
  });
});

describe('pushedAside', () => {
  it('puts the mover flush against one side of the blocker, clear of it', () => {
    fc.assert(
      fc.property(box, box, (mover, blocker) => {
        const x = pushedAside(mover, blocker);
        expect([blocker.x - mover.w, blocker.x + blocker.w]).toContain(x);
        expect(overlaps({ ...mover, x }, blocker)).toBe(false);
      })
    );
  });
});

describe('floorBelow', () => {
  it('is a surface top at or below the feet, and no surface under the box is higher', () => {
    fc.assert(
      fc.property(box, fc.array(box, { maxLength: 10 }), (mover, surfaces) => {
        const top = floorBelow(mover, surfaces);
        const under = surfaces.filter(
          surface => surface.y >= mover.y + mover.h && surface.x < mover.x + mover.w && mover.x < surface.x + surface.w
        );
        if (top === undefined) expect(under).toEqual([]);
        else {
          expect(top).toBeGreaterThanOrEqual(mover.y + mover.h);
          expect(under.map(surface => surface.y)).toContain(top);
          expect(under.every(surface => surface.y >= top)).toBe(true);
        }
      })
    );
  });
});

describe('lerp', () => {
  it('hits both ends and stays between them', () => {
    fc.assert(
      fc.property(coord, coord, fc.double({ min: 0, max: 1, noNaN: true }), (from, to, amount) => {
        expect(lerp(from, to, 0)).toBe(from);
        expect(lerp(from, to, 1)).toBeCloseTo(to);
        const value = lerp(from, to, amount);
        expect(value).toBeGreaterThanOrEqual(Math.min(from, to) - 1e-9);
        expect(value).toBeLessThanOrEqual(Math.max(from, to) + 1e-9);
      })
    );
  });
});

describe('setSlide', () => {
  it('keeps a speed of at least 0.1 and drops anything slower to 0', () => {
    fc.assert(
      fc.property(fc.double({ min: -20, max: 20, noNaN: true }), vx => {
        const cube = { x: 0, y: 0, w: 1, h: 1, vy: 0, held: false };
        setSlide(cube, vx);
        expect(slideOf(cube)).toBe(Math.abs(vx) < 0.1 ? 0 : vx);
      })
    );
  });
});

describe('floorBelow', () => {
  const player = { x: 100, y: 500, w: 24, h: 30 };

  it('is the top of the highest surface under the feet, ignoring anything above them or off to the side', () => {
    const surfaces = [
      { x: 0, y: 1050, w: 4800, h: 30 },
      { x: 90, y: 700, w: 60, h: 16 },
      { x: 90, y: 400, w: 60, h: 16 },
      { x: 300, y: 600, w: 60, h: 16 },
    ];
    expect(floorBelow(player, surfaces)).toBe(700);
  });

  it('is undefined over a pit', () => {
    expect(floorBelow(player, [{ x: 200, y: 1050, w: 100, h: 30 }])).toBeUndefined();
  });
});
