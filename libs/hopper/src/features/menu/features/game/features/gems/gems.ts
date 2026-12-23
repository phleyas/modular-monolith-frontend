import type { Coin } from '../../../../../../shared/data/types';

const TEAL = { glow: '#7de2d1', faces: ['#e6fffb', '#a6f0e4', '#7de2d1', '#4fb8a8'], edge: '#2e8a7e' };
const GOLD = { glow: '#ffd166', faces: ['#fff6d6', '#ffe08a', '#ffd166', '#e0a63a'], edge: '#a8741c' };
const GIRDLE = -0.3;
const OUTLINE = [-0.55, -1, 0.55, -1, 1, GIRDLE, 0, 1, -1, GIRDLE];
// table, crown and pavilion facets, as [shade index, points] in a unit box
const FACETS: [number, number[]][] = [
  [0, [-0.55, -1, 0.55, -1, 0.3, GIRDLE, -0.3, GIRDLE]],
  [1, [-0.55, -1, -0.3, GIRDLE, -1, GIRDLE]],
  [2, [0.55, -1, 1, GIRDLE, 0.3, GIRDLE]],
  [2, [-1, GIRDLE, -0.3, GIRDLE, 0, 1]],
  [1, [-0.3, GIRDLE, 0.3, GIRDLE, 0, 1]],
  [3, [0.3, GIRDLE, 1, GIRDLE, 0, 1]],
];
const path = (ctx: CanvasRenderingContext2D, points: number[]) => {
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.closePath();
};

function drawCutGem(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  spin: number,
  look: typeof TEAL
) {
  ctx.save();
  ctx.translate(x, y);
  // spinning squashes the width and mirrors the facets, so the lit side swaps as it turns
  ctx.scale((spin < 0 ? -1 : 1) * (0.3 + 0.7 * Math.abs(spin)) * size, size);
  ctx.fillStyle = look.glow;
  ctx.shadowColor = look.glow;
  ctx.shadowBlur = size * 1.5;
  path(ctx, OUTLINE);
  ctx.fill();
  ctx.shadowBlur = 0;
  for (const [shade, points] of FACETS) {
    ctx.fillStyle = look.faces[shade];
    path(ctx, points);
    ctx.fill();
  }
  ctx.strokeStyle = look.edge;
  ctx.lineWidth = 1 / size;
  path(ctx, OUTLINE);
  ctx.stroke();
  ctx.restore();
  if (Math.abs(spin) > 0.85) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(x - size * 0.35, y - size * 0.8, 2, 2);
  }
}

export function drawGems(ctx: CanvasRenderingContext2D, coins: Coin[], time: number) {
  for (const gem of coins)
    if (!gem.got)
      drawCutGem(
        ctx,
        gem.x + 8,
        gem.y + 8 + Math.sin(time / 14 + gem.x) * 2,
        8,
        Math.cos(time / 18 + gem.x * 0.05),
        TEAL
      );
}

export function drawKeyGem(ctx: CanvasRenderingContext2D, key: Coin, time: number) {
  if (key.got) return;
  const size = 12 + Math.sin(time / 8) * 1;
  drawCutGem(ctx, key.x + 10, key.y + 10 + Math.sin(time / 15) * 3, size, Math.cos(time / 24), GOLD);
}
