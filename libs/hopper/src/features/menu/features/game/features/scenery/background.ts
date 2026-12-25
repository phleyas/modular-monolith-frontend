import { GROUND, LEVEL_H } from '../../../../../../shared/data/constants';
import { H, W } from '../../../../../../shared/ui/constants';

const STARS = Array.from({ length: 60 }, (_, i) => ({ x: (i * 97) % W, y: (i * 53) % 200, r: 0.5 + (i % 3) * 0.5 }));
const CLOUD_SPAN = 5400;
const CLOUD_MARGIN = 120;
const CLOUDS = Array.from({ length: 20 }, (_, i) => ({
  x: i * 270 + ((i * 137) % 120),
  y: 45 + ((i * 61) % 80),
  size: 0.65 + (i % 3) * 0.2,
  far: i % 2 === 0,
}));
const PUFFS = [
  [-38, 2, 10],
  [-24, -4, 15],
  [-6, -12, 19],
  [16, -18, 23],
  [36, -6, 17],
  [52, 0, 11],
  [8, 0, 18],
];

export function drawBackground(ctx: CanvasRenderingContext2D, cam: number, camY: number, time: number, top = 0) {
  const sky = ctx.createLinearGradient(0, top - camY, 0, LEVEL_H - camY);
  sky.addColorStop(0, '#1c2640');
  sky.addColorStop(0.7, '#6f86a6');
  sky.addColorStop(1, '#dcc2b4');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  const height = Math.min(1, (camY - top) / (LEVEL_H - top - H));
  // parallax spans the default height, so taller levels don't scroll the moon and hills off screen
  const climbed = (LEVEL_H - H) * (1 - height);
  for (const star of STARS) {
    ctx.fillStyle = `rgba(255,255,255,${(0.2 + 0.7 * (1 - height)) * (0.5 + 0.5 * Math.sin(time / 30 + star.x))})`;
    ctx.fillRect(star.x, star.y + climbed * 0.05, star.r * 2, star.r * 2);
  }
  ctx.fillStyle = '#fff4d6';
  ctx.shadowColor = '#fff4d6';
  ctx.shadowBlur = 30;
  ctx.beginPath();
  ctx.arc(540, 70 + climbed * 0.15, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  const hillY = GROUND - (LEVEL_H - H) + climbed * 0.7;
  ctx.fillStyle = '#a5b5bf';
  for (let i = -1; i < 8; i++) {
    const hillX = i * 300 - ((cam * 0.15) % 300);
    ctx.beginPath();
    ctx.ellipse(hillX, hillY, 170, 100, 0, Math.PI, 0);
    ctx.fill();
  }
  ctx.fillStyle = '#86a08b';
  for (let i = -1; i < 8; i++) {
    const hillX = i * 300 - ((cam * 0.3) % 300);
    ctx.beginPath();
    ctx.ellipse(hillX + 150, hillY, 130, 70, 0, Math.PI, 0);
    ctx.fill();
  }
  for (const cloud of CLOUDS) drawCloud(ctx, cloud, cam, climbed, time);
}

function drawCloud(
  ctx: CanvasRenderingContext2D,
  cloud: (typeof CLOUDS)[number],
  cam: number,
  climbed: number,
  time: number
) {
  const depth = cloud.far ? 0.25 : 0.5;
  const x = mod(cloud.x - cam * depth + time * depth * 0.1, CLOUD_SPAN) - CLOUD_MARGIN;
  if (x > W + CLOUD_MARGIN) return;
  const y = cloud.y + climbed * (depth - 0.1);
  const size = cloud.size;
  const puffs = new Path2D();
  for (const [dx, dy, r] of PUFFS) {
    puffs.moveTo(x + (dx + r) * size, y + dy * size);
    puffs.arc(x + dx * size, y + dy * size, r * size, 0, Math.PI * 2);
  }
  const shade = ctx.createLinearGradient(0, y - 38 * size, 0, y + 8 * size);
  const alpha = cloud.far ? 0.6 : 1.3;
  shade.addColorStop(0, `rgba(250,248,242,${0.55 * alpha})`);
  shade.addColorStop(0.6, `rgba(222,230,238,${0.4 * alpha})`);
  shade.addColorStop(1, `rgba(150,170,196,${0.3 * alpha})`);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 60 * size, y - 60 * size, 130 * size, 68 * size);
  ctx.clip();
  ctx.fillStyle = shade;
  ctx.shadowColor = `rgba(235,240,245,${0.35 * alpha})`;
  ctx.shadowBlur = 12 * size;
  ctx.fill(puffs);
  ctx.restore();
}

const mod = (value: number, by: number) => ((value % by) + by) % by;

export function drawVignette(ctx: CanvasRenderingContext2D) {
  const vignette = ctx.createRadialGradient(W / 2, H / 2, H / 3, W / 2, H / 2, W / 1.5);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);
}
