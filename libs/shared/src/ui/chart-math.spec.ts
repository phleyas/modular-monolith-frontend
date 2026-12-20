import { areaLayout, radarPoints, smooth } from './chart-math';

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

describe('radarPoints', () => {
  it('puts the first axis at the top and scales radius by value/max', () => {
    const [a, b, c] = radarPoints([10, 5, 0]);
    expect(a.x).toBeCloseTo(0);
    expect(a.y).toBeCloseTo(1);
    expect(Math.hypot(b.x, b.y)).toBeCloseTo(0.5);
    expect(Math.hypot(c.x, c.y)).toBe(0);
  });

  it('treats negative and all-zero values as the centre without NaN', () => {
    const pts = radarPoints([-3, 0]);
    pts.forEach(p => expect(Math.abs(p.x) + Math.abs(p.y)).toBe(0));
  });
});
