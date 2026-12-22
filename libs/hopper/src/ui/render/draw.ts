import { LEVEL_H, LEVEL_W } from '../../data/level';
import type { GameState } from '../../data/types';
import { H, W } from '../constants';
import { drawBackground, drawVignette } from './background';
import { drawHud } from './hud';
import { drawParticles, Particle } from './particles';
import { drawGems, drawKeyGem, drawPlatforms, drawPlayer, drawPortal, drawPuzzle, drawSlimes } from './world';

// Eased follow, so sudden player moves (ledge snap, knockback) glide instead of jerking the screen.
// The camera leads a little in the facing direction so you see more of what is ahead. Vertically it holds still
// during jumps and only re-centres when you land or get near the top or bottom edge, so hops don't bob the screen.
const smooth = new WeakMap<object, { cam: number; camY: number; goalY: number; end: number }>();
const EDGE = 70;

export function draw(g: CanvasRenderingContext2D, s: GameState, t: number, particles: Particle[], shake = 0) {
  const p = s.player;
  const target = Math.max(0, Math.min(p.x - 280 + p.facing * 60, LEVEL_W - W));
  const centred = Math.max(0, Math.min(p.y + p.h / 2 - H * 0.6, LEVEL_H - H));
  const prev = smooth.get(s) ?? { cam: target, camY: centred, goalY: centred, end: 0 };
  const onScreenY = p.y - prev.camY;
  if (p.ground || p.hang || onScreenY < EDGE || onScreenY + p.h > H - EDGE) prev.goalY = centred;
  prev.cam += (target - prev.cam) * 0.1;
  prev.camY += (prev.goalY - prev.camY) * 0.06;
  prev.end = s.status === 'play' ? 0 : Math.min(1, prev.end + 0.05);
  smooth.set(s, prev);
  const cam = Math.round(prev.cam);
  const camY = Math.round(prev.camY);
  const sx = Math.round((Math.random() - 0.5) * shake * 2);
  const sy = Math.round((Math.random() - 0.5) * shake * 2);
  g.fillStyle = '#1b1646'; // covers the edge the shake exposes
  g.fillRect(0, 0, W, H);
  g.save();
  g.translate(sx, sy);
  drawBackground(g, cam, camY, t);

  g.save();
  g.translate(-cam, -camY);
  drawPlatforms(g, s.platforms, t);
  drawGems(g, s.coins, t);
  drawSlimes(g, s.enemies, t);
  drawPuzzle(g, s, t);
  drawPortal(g, t, s.key.got);
  drawKeyGem(g, s.key, t);
  if (p.hurt <= 0 || Math.floor(t / 4) % 2) drawPlayer(g, p, t, s.cooldown); // blink while invulnerable
  drawParticles(g, particles);
  g.restore();
  g.restore();

  drawVignette(g);
  // brief red flash right after taking a hit
  if (p.hurt > 75) {
    g.fillStyle = `rgba(255,40,70,${((p.hurt - 75) / 15) * 0.3})`;
    g.fillRect(0, 0, W, H);
  }
  drawHud(g, s, prev.end, t);
}
