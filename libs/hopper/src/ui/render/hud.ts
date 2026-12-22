import { H, W } from '../constants';
import { MAX_HEARTS } from '../../data/game';
import type { GameState } from '../../data/types';

export function drawHud(g: CanvasRenderingContext2D, s: GameState, end = 1, t = 0, hasNext = false) {
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fillRect(6, 6, 300, 26 + 14);
  g.fillStyle = '#fff';
  g.font = 'bold 16px monospace';
  g.fillText(`SCORE ${String(s.score).padStart(5, '0')}`, 12, 24);
  g.font = 'bold 12px monospace';
  g.fillStyle = s.key.got ? '#ffd166' : 'rgba(255,255,255,0.7)';
  let hint = '\u2606 CUBES ON BOTH PLATES  (E: GRAB / DROP)';
  if (s.open) hint = '\u2606 TAKE THE GOLDEN STAR';
  if (s.key.got) hint = '\u2605 PORTAL OPEN';
  g.fillText(hint, 12, 48);
  drawHearts(g, s.player.hearts, t);
  g.font = 'bold 16px monospace';
  if (s.status !== 'play') drawEnd(g, s, end, hasNext);
}

function drawHearts(g: CanvasRenderingContext2D, hearts: number, t: number) {
  g.font = 'bold 20px monospace';
  for (let i = 0; i < MAX_HEARTS; i++) {
    g.fillStyle = i < hearts ? '#ff4d6d' : 'rgba(255,255,255,0.25)';
    const beat = hearts === 1 && i === 0 ? 1 + Math.max(0, Math.sin(t / 7)) * 0.25 : 1;
    g.save();
    g.translate(W - 22 - i * 24, 19);
    g.scale(beat, beat);
    g.fillText('\u2665', -6, 7);
    g.restore();
  }
}

function drawEnd(g: CanvasRenderingContext2D, s: GameState, end: number, hasNext: boolean) {
  const k = 1 - (1 - end) ** 3;
  g.fillStyle = `rgba(0,0,0,${0.55 * k})`;
  g.fillRect(0, 0, W, H);
  g.globalAlpha = k;
  g.fillStyle = s.status === 'win' ? '#ffd166' : '#fff';
  g.textAlign = 'center';
  g.save();
  g.translate(W / 2, 158);
  g.scale(1.6 - 0.6 * k, 1.6 - 0.6 * k);
  g.font = 'bold 36px monospace';
  g.fillText(s.status === 'win' ? 'YOU WIN!' : 'GAME OVER', 0, 12);
  g.restore();
  g.fillStyle = '#fff';
  g.font = '16px monospace';
  const hint = s.status === 'win' && hasNext ? 'Press Enter for the next level' : 'Press Enter to restart';
  g.fillText(hint, W / 2, 200 + (1 - k) * 12);
  g.textAlign = 'left';
  g.globalAlpha = 1;
}
