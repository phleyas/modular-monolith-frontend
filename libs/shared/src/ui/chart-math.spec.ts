import { areaLayout, smooth, sweep } from './chart-math';

describe('chart-math', () => {
  it('normalises area points to 0..1', () => {
    const l = areaLayout([
      { x: 10, y: 5 },
      { x: 20, y: 15 },
      { x: 30, y: 10 },
    ]);
    expect(l.xs).toEqual([0, 0.5, 1]);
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

describe('smooth', () => {
  it('keeps the endpoints and never overshoots the data range', () => {
    const xs = [0, 0.25, 0.5, 0.75, 1];
    const ys = [0, 1, 1, 0, 0.5];
    const s = smooth(xs, ys);
    expect(s.xs[0]).toBe(0);
    expect(s.xs.at(-1)).toBe(1);
    expect(s.ys.at(-1)).toBeCloseTo(0.5);
    expect(Math.max(...s.ys)).toBeLessThanOrEqual(1 + 1e-9);
    expect(Math.min(...s.ys)).toBeGreaterThanOrEqual(-1e-9);
  });

  it('returns short inputs unchanged', () => {
    expect(smooth([0, 1], [0, 1])).toEqual({ xs: [0, 1], ys: [0, 1] });
  });
});
