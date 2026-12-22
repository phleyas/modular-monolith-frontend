import { GROUND, LEVEL_H } from '../../data/level';
import { H, W } from '../constants';

const STARS = Array.from({ length: 60 }, (_, i) => ({ x: (i * 97) % W, y: (i * 53) % 200, r: 0.5 + (i % 3) * 0.5 }));
const CLOUDS = [100, 380, 700, 1050, 1500, 1900, 2400, 2900];

export function drawBackground(ctx: CanvasRenderingContext2D, cam: number, camY: number, time: number) {
  const sky = ctx.createLinearGradient(0, -camY, 0, LEVEL_H - camY);
  sky.addColorStop(0, '#1b1646');
  sky.addColorStop(1, '#e8728a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  const height = Math.min(1, camY / (LEVEL_H - H));
  const climbed = LEVEL_H - H - camY;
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

  ctx.fillStyle = '#2b2060';
  const hillY = GROUND - (LEVEL_H - H) + climbed * 0.7;
  for (let i = -1; i < 8; i++) {
    const hillX = i * 300 - ((cam * 0.3) % 300);
    ctx.beginPath();
    ctx.ellipse(hillX + 150, hillY, 130, 70, 0, Math.PI, 0);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,220,240,0.35)';
  for (const cloudX of CLOUDS) {
    const x = cloudX - cam * 0.5;
    const y = 40 + (cloudX % 3) * 25 + climbed * 0.4;
    for (const [dx, r] of [
      [0, 18],
      [20, 24],
      [44, 18],
    ]) {
      ctx.beginPath();
      ctx.arc(x + dx, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawVignette(ctx: CanvasRenderingContext2D) {
  const vignette = ctx.createRadialGradient(W / 2, H / 2, H / 3, W / 2, H / 2, W / 1.5);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);
}
