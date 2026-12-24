export function poly(ctx: CanvasRenderingContext2D, pts: readonly (readonly number[])[]) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

// closed outline through the midpoints of pts, each corner rounded into a curve: soft cloth edges instead of spikes
export function smoothPoly(ctx: CanvasRenderingContext2D, pts: readonly (readonly number[])[]) {
  const mid = (a: readonly number[], b: readonly number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const n = pts.length;
  ctx.beginPath();
  const [sx, sy] = mid(pts[n - 1], pts[0]);
  ctx.moveTo(sx, sy);
  pts.forEach((pt, i) => {
    const [mx, my] = mid(pt, pts[(i + 1) % n]);
    ctx.quadraticCurveTo(pt[0], pt[1], mx, my);
  });
  ctx.closePath();
}
