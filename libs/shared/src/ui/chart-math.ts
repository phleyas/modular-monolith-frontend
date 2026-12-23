export interface Point {
  x: number;
  y: number;
}

export type ChartConfig =
  | { kind: 'radar'; dark: boolean; items: { label: string; value: number; unit: string }[] }
  | { kind: 'area'; dark: boolean; name: string; unit: string; points: Point[] };

export const PALETTE = ['#1c64f2', '#16bdca', '#9061f9', '#fdba8c', '#e74694', '#31c48d', '#ff5a1f', '#7e3af2'];
const TICKS = 5;

const range = <T>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));

/** Normalises points to 0..1 on both axes (points must be sorted by x). */
export function areaLayout(points: Point[]) {
  const minX = Math.min(...points.map(p => p.x));
  const maxX = Math.max(...points.map(p => p.x));
  const lo = Math.min(...points.map(p => p.y));
  const hi = Math.max(...points.map(p => p.y), lo + 1e-9);
  const dx = maxX - minX;
  const dy = hi - lo;
  return {
    xs: points.map(p => (dx ? (p.x - minX) / dx : 0.5)),
    ys: points.map(p => (p.y - lo) / dy),
    yTicks: range(TICKS, i => ({ frac: i / (TICKS - 1), value: lo + (dy * i) / (TICKS - 1) })),
    xTicks: range(TICKS, i => ({ frac: i / (TICKS - 1), time: minX + (dx * i) / (TICKS - 1) })),
  };
}

/** Monotone cubic (Fritsch–Carlson) resampling: passes through every point and never overshoots between them. */
export function smooth(xs: number[], ys: number[], steps = 8) {
  const n = xs.length;
  if (n < 3) return { xs, ys };
  const m = xs.slice(1).map((x, i) => (x === xs[i] ? 0 : (ys[i + 1] - ys[i]) / (x - xs[i])));
  const t = ys.map((_, i) => {
    if (i === 0) return m[0];
    if (i === n - 1) return m[n - 2];
    return m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  });
  m.forEach((mi, i) => {
    if (mi === 0) {
      t[i] = t[i + 1] = 0;
      return;
    }
    const a = t[i] / mi;
    const b = t[i + 1] / mi;
    const s = a * a + b * b;
    if (s > 9) {
      t[i] = ((3 * a) / Math.sqrt(s)) * mi;
      t[i + 1] = ((3 * b) / Math.sqrt(s)) * mi;
    }
  });
  const outX: number[] = [];
  const outY: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const h = xs[i + 1] - xs[i];
    for (let k = 0; k < steps; k++) {
      const u = k / steps;
      const u2 = u * u;
      const u3 = u2 * u;
      outX.push(xs[i] + u * h);
      outY.push(
        (2 * u3 - 3 * u2 + 1) * ys[i] +
          (u3 - 2 * u2 + u) * h * t[i] +
          (-2 * u3 + 3 * u2) * ys[i + 1] +
          (u3 - u2) * h * t[i + 1]
      );
    }
  }
  outX.push(xs[n - 1]);
  outY.push(ys[n - 1]);
  return { xs: outX, ys: outY };
}

/** Unit-circle vertices for a radar chart: axis i points clockwise from the top, radius is value/max (0 for non-positive). */
export function radarPoints(values: number[]) {
  const max = Math.max(...values, 1);
  return values.map((v, i) => {
    const angle = (i / values.length) * 2 * Math.PI;
    const r = Math.max(v, 0) / max;
    return { axisX: Math.sin(angle), axisY: Math.cos(angle), x: Math.sin(angle) * r, y: Math.cos(angle) * r };
  });
}
