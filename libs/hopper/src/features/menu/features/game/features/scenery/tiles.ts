import type { PlatformKind } from '../../../../../../shared/data/types';
import { STYLE } from '../../../../../../shared/ui/colors';

// world units per texture repeat; every tile wraps seamlessly so blocks can share one continuous surface
export const TILE = 256;

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

const canvasOf = () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TILE;
  return canvas;
};

// draws `paint` at the tile and its wrapped neighbours, so shapes crossing an edge come back on the other side
const wrapped = (ctx: CanvasRenderingContext2D, paint: () => void) => {
  for (const dx of [-TILE, 0, TILE])
    for (const dy of [-TILE, 0, TILE]) {
      ctx.save();
      ctx.translate(dx, dy);
      paint();
      ctx.restore();
    }
};

const speckle = (ctx: CanvasRenderingContext2D, random: () => number, count: number, light = 0.12, dark = 0.18) => {
  for (let i = 0; i < count; i++) {
    const shade = random() < 0.5;
    ctx.fillStyle = shade ? `rgba(255,255,255,${light * random()})` : `rgba(0,0,0,${dark * random()})`;
    const size = 1 + random() * 3;
    ctx.fillRect(Math.floor(random() * TILE), Math.floor(random() * TILE), size, size);
  }
};

const bricks = (ctx: CanvasRenderingContext2D, random: () => number, rows: number, columns: number) => {
  const height = TILE / rows;
  const width = TILE / columns;
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      const x = column * width + (row % 2) * (width / 2);
      ctx.fillStyle = `rgba(${random() < 0.5 ? '255,255,255' : '0,0,0'},${random() * 0.12})`;
      wrapped(ctx, () => ctx.fillRect(x + 1, row * height + 1, width - 2, height - 2));
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      wrapped(ctx, () => ctx.fillRect(x, row * height, 2, height));
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      wrapped(ctx, () => ctx.fillRect(x + 2, row * height + 2, width - 4, 1));
    }
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (let row = 0; row < rows; row++) ctx.fillRect(0, row * height, TILE, 2);
};

const crack = (ctx: CanvasRenderingContext2D, random: () => number) => {
  let x = random() * TILE;
  let y = random() * TILE;
  const points: [number, number][] = [[x, y]];
  for (let i = 0; i < 5; i++) {
    x += (random() - 0.5) * 30;
    y += 6 + random() * 14;
    points.push([x, y]);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.5;
  wrapped(ctx, () => {
    ctx.beginPath();
    points.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.stroke();
  });
};

// tileable value noise in 0..1, a few octaves, so surfaces get soft natural grain instead of flat colour
const noise = (random: () => number) => {
  const out = new Float32Array(TILE * TILE);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  for (const [cells, weight] of [
    [4, 0.5],
    [8, 0.25],
    [16, 0.15],
    [32, 0.1],
  ]) {
    const lattice = Array.from({ length: cells * cells }, random);
    const at = (x: number, y: number) => lattice[(y % cells) * cells + (x % cells)];
    for (let y = 0; y < TILE; y++)
      for (let x = 0; x < TILE; x++) {
        const [gx, gy] = [(x * cells) / TILE, (y * cells) / TILE];
        const [ix, iy] = [Math.floor(gx), Math.floor(gy)];
        const [fx, fy] = [smooth(gx - ix), smooth(gy - iy)];
        const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * fx;
        const low = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * fx;
        out[y * TILE + x] += (top + (low - top) * fy) * weight;
      }
  }
  return out;
};

const rgb = (hex: string) => [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16));

const shade = (ctx: CanvasRenderingContext2D, values: Float32Array, dark: string, light: string) => {
  const [from, to] = [rgb(dark), rgb(light)];
  const image = ctx.createImageData(TILE, TILE);
  values.forEach((value, i) => {
    const t = Math.min(1, Math.max(0, (value - 0.25) * 2));
    for (let c = 0; c < 3; c++) image.data[i * 4 + c] = from[c] + (to[c] - from[c]) * t;
    image.data[i * 4 + 3] = 255;
  });
  ctx.putImageData(image, 0, 0);
};

type Pattern = (ctx: CanvasRenderingContext2D, random: () => number, edge: string) => void;

const blobs = (ctx: CanvasRenderingContext2D, random: () => number, count: number, size: number) => {
  for (let i = 0; i < count; i++) {
    const [x, y, r] = [random() * TILE, random() * TILE, 2 + random() * size];
    ctx.globalAlpha = 0.3 + random() * 0.4;
    wrapped(ctx, () => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  ctx.globalAlpha = 1;
};

const rock: Pattern = (ctx, random) => {
  for (let i = 0; i < 7; i++) crack(ctx, random);
  for (let i = 0; i < 5; i++) {
    const [x, y] = [random() * TILE, random() * TILE];
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    wrapped(ctx, () => ctx.fillRect(x, y + 3, 11, 2));
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    wrapped(ctx, () => ctx.fillRect(x, y, 11, 3));
  }
};
const stone: Pattern = (ctx, random) => bricks(ctx, random, 4, 3);
const PATTERNS: Record<PlatformKind, Pattern> = {
  rock,
  stone,
  ground: stone,
  slab: (ctx, random) => bricks(ctx, random, 2, 2),
  pillar: ctx => {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    for (let y = 0; y < TILE; y += 16) ctx.fillRect(0, y, TILE, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let x = 8; x < TILE; x += 32) ctx.fillRect(x, 0, 3, TILE);
  },
  moss: (ctx, random, edge) => {
    stone(ctx, random, edge);
    ctx.fillStyle = edge;
    blobs(ctx, random, 40, 6);
  },
  ice: (ctx, random) => {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const [x, y, length] = [random() * TILE, random() * TILE, 14 + random() * 30];
      wrapped(ctx, () => {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + length * 0.7, y - length);
        ctx.stroke();
      });
    }
  },
  ledge: ctx => {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let x = 0; x < TILE; x += 32) ctx.fillRect(x, 0, 2, TILE);
  },
};

export function paintTile(kind: PlatformKind): HTMLCanvasElement {
  const canvas = canvasOf();
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const style = STYLE[kind];
    const random = seeded(kind.length * 977 + (kind.codePointAt(0) ?? 0));
    shade(ctx, noise(random), style.bottom, style.top);
    PATTERNS[kind](ctx, random, style.edge);
    speckle(ctx, random, 250, 0.08, 0.12);
  }
  return canvas;
}

// a riveted metal crate face with a glowing dot in the puzzle colour
export function paintCube(color: string): HTMLCanvasElement {
  const canvas = canvasOf();
  const ctx = canvas.getContext('2d');
  if (ctx) crate(ctx, color);
  return canvas;
}

const crate = (ctx: CanvasRenderingContext2D, color: string) => {
  const fill = ctx.createLinearGradient(0, 0, 0, TILE);
  fill.addColorStop(0, '#6a707a');
  fill.addColorStop(1, '#3a3e45');
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, TILE, TILE);
  ctx.strokeStyle = '#25282d';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, TILE - 10, TILE - 10);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 14, TILE - 28, TILE - 28);
  ctx.fillStyle = '#9aa0a8';
  for (const x of [16, TILE - 16]) for (const y of [16, TILE - 16]) ctx.fillRect(x - 3, y - 3, 6, 6);
  const glow = ctx.createRadialGradient(TILE / 2, TILE / 2, 2, TILE / 2, TILE / 2, 30);
  glow.addColorStop(0, color);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, TILE, TILE);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(TILE / 2, TILE / 2, 9, 0, Math.PI * 2);
  ctx.fill();
};
