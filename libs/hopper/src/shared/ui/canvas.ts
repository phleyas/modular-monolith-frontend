export const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;

export function poly(ctx: CanvasRenderingContext2D, pts: number[][]) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}
