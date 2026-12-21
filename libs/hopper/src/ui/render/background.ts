import { GROUND } from '../../data/level';
import { H, W } from '../constants';

const STARS = Array.from({ length: 60 }, (_, i) => ({ x: (i * 97) % W, y: (i * 53) % 200, r: 0.5 + (i % 3) * 0.5 }));
const CLOUDS = [100, 380, 700, 1050, 1500, 1900, 2400, 2900];

export function drawBackground(g: CanvasRenderingContext2D, cam: number, t: number) {
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#1b1646');
  sky.addColorStop(1, '#e8728a');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);

  for (const st of STARS) {
    g.fillStyle = `rgba(255,255,255,${0.4 + 0.4 * Math.sin(t / 30 + st.x)})`;
    g.fillRect(st.x, st.y, st.r * 2, st.r * 2);
  }
  g.fillStyle = '#fff4d6';
  g.shadowColor = '#fff4d6';
  g.shadowBlur = 30;
  g.beginPath();
  g.arc(540, 70, 28, 0, Math.PI * 2);
  g.fill();
  g.shadowBlur = 0;

  // parallax: hills move at 30%, clouds at 50%
  g.fillStyle = '#2b2060';
  for (let i = -1; i < 8; i++) {
    const hx = i * 300 - ((cam * 0.3) % 300);
    g.beginPath();
    g.ellipse(hx + 150, GROUND, 130, 70, 0, Math.PI, 0);
    g.fill();
  }
  g.fillStyle = 'rgba(255,220,240,0.35)';
  for (const cx of CLOUDS) {
    const x = cx - cam * 0.5;
    const y = 40 + (cx % 3) * 25;
    for (const [dx, r] of [
      [0, 18],
      [20, 24],
      [44, 18],
    ]) {
      g.beginPath();
      g.arc(x + dx, y, r, 0, Math.PI * 2);
      g.fill();
    }
  }
}

export function drawVignette(g: CanvasRenderingContext2D) {
  const vignette = g.createRadialGradient(W / 2, H / 2, H / 3, W / 2, H / 2, W / 1.5);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.fillStyle = vignette;
  g.fillRect(0, 0, W, H);
}
