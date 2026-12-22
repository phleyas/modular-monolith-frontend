import { H, W } from '../constants';
import { MAX_HEARTS } from '../../data/game';
import type { GameState } from '../../data/types';

export function drawHud(g: CanvasRenderingContext2D, s: GameState) {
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
  g.font = 'bold 20px monospace';
  for (let i = 0; i < MAX_HEARTS; i++) {
    g.fillStyle = i < s.player.hearts ? '#ff4d6d' : 'rgba(255,255,255,0.25)';
    g.fillText('\u2665', W - 28 - i * 24, 26);
  }
  g.font = 'bold 16px monospace';
  if (s.status !== 'play') {
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.font = 'bold 36px monospace';
    g.fillText(s.status === 'win' ? 'YOU WIN!' : 'GAME OVER', W / 2, 170);
    g.font = '16px monospace';
    g.fillText('Press Enter to restart', W / 2, 200);
    g.textAlign = 'left';
  }
}
