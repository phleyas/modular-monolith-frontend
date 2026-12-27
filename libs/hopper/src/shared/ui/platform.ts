import type { Platform } from '../level/types';
import { STYLE } from './colors';

export function drawPlatform(ctx: CanvasRenderingContext2D, platform: Platform, time: number) {
  const { x, y, w, h, kind } = platform;
  const style = STYLE[kind];
  const fill = ctx.createLinearGradient(0, y, 0, y + h);
  fill.addColorStop(0, style.top);
  fill.addColorStop(1, style.bottom);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);

  drawPattern(ctx, platform);

  ctx.fillStyle = style.edge;
  ctx.fillRect(x, y, w, kind === 'ledge' ? 2 : 4);
  if (kind === 'moss') {
    ctx.fillStyle = style.edge;
    for (let bladeX = 4; bladeX < w; bladeX += 11) ctx.fillRect(x + bladeX, y + 4, 3, 4 + ((bladeX * 7) % 5));
  }
  if (kind === 'ice') {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillRect(x + ((time * 1.5) % (w + 20)) - 10, y, 6, 3);
  }
  if (kind === 'ground') return;
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(x, y, w, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(x + 2, y + h, w - 4, 3);
}

function drawHolds(ctx: CanvasRenderingContext2D, { x, y, w, h }: Platform) {
  for (let holdY = 14; holdY < h - 6; holdY += 18) {
    const holdX = 6 + ((holdY * 13) % Math.max(1, w - 18));
    ctx.fillRect(x + holdX, y + holdY + 3, 10, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x + holdX, y + holdY, 10, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
  }
}

function drawPattern(ctx: CanvasRenderingContext2D, platform: Platform) {
  const { x, y, w, h, kind } = platform;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  if (kind === 'ice') {
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    for (let stripeX = 10; stripeX < w; stripeX += 22) ctx.fillRect(x + stripeX, y + 3, 2, h - 5);
  } else if (kind === 'pillar') {
    for (let stripeY = 12; stripeY < h; stripeY += 14) ctx.fillRect(x, y + stripeY, w, 2);
  } else if (kind === 'rock') {
    drawHolds(ctx, platform);
  } else if (kind !== 'ledge') {
    for (let seamX = 24; seamX < w; seamX += 24) ctx.fillRect(x + seamX, y + 6, 2, h - 6);
  }
}
