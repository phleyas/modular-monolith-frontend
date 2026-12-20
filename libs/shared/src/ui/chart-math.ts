export interface Point {
  x: number;
  y: number;
}

export type ChartSpec =
  | { kind: 'radial'; dark: boolean; items: { label: string; value: number; unit: string }[] }
  | { kind: 'area'; dark: boolean; name: string; unit: string; points: Point[] };

export const PALETTE = ['#1c64f2', '#16bdca', '#9061f9', '#fdba8c', '#e74694', '#31c48d', '#ff5a1f', '#7e3af2'];
const TICKS = 5;
// Keeps the first/last reading and their ticks off the axis line and the right edge.
const PAD = 0.03;
const inset = (f: number) => PAD + f * (1 - 2 * PAD);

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
    xs: points.map(p => inset(dx ? (p.x - minX) / dx : 0.5)),
    ys: points.map(p => (p.y - lo) / dy),
    yTicks: range(TICKS, i => ({ frac: i / (TICKS - 1), value: lo + (dy * i) / (TICKS - 1) })),
    xTicks: range(TICKS, i => ({ frac: inset(i / (TICKS - 1)), time: minX + (dx * i) / (TICKS - 1) })),
  };
}

/** Radial bar: values are percentages (0-100) over a 270° sweep, as before. */
export const sweep = (value: number) => (Math.min(Math.max(value, 0), 100) / 100) * 1.5 * Math.PI;
