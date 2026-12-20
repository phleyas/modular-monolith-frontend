import { areaLayout, sweep } from './chart-math';

describe('chart-math', () => {
  it('normalises area points to 0..1', () => {
    const l = areaLayout([
      { x: 10, y: 5 },
      { x: 20, y: 15 },
      { x: 30, y: 10 },
    ]);
    expect(l.xs[0]).toBeCloseTo(0.03);
    expect(l.xs[1]).toBeCloseTo(0.5);
    expect(l.xs[2]).toBeCloseTo(0.97);
    expect(l.ys).toEqual([0, 1, 0.5]);
    expect(l.yTicks[4].value).toBe(15);
  });

  it('handles a single point and flat data without NaN', () => {
    const l = areaLayout([{ x: 1, y: 3 }]);
    expect(l.xs).toEqual([0.5]);
    expect(l.ys).toEqual([0]);
  });

  it('clamps radial sweep to 270°', () => {
    expect(sweep(200)).toBeCloseTo(1.5 * Math.PI);
    expect(sweep(-5)).toBe(0);
  });
});
