import { LEVEL_W } from '../../data/level';
import type { GameState } from '../../data/types';
import { W } from '../constants';
import { drawBackground, drawVignette } from './background';
import { drawHud } from './hud';
import { drawParticles, Particle } from './particles';
import { drawGems, drawKeyGem, drawPlatforms, drawPlayer, drawPortal, drawPuzzle, drawSlimes } from './world';

// Eased follow, so sudden player moves (ledge snap, knockback) glide instead of jerking the screen.
const smooth = new WeakMap<object, number>();

export function draw(g: CanvasRenderingContext2D, s: GameState, t: number, particles: Particle[]) {
  const p = s.player;
  const target = Math.max(0, Math.min(p.x - 200, LEVEL_W - W));
  const prev = smooth.get(s) ?? target;
  const eased = prev + (target - prev) * 0.25;
  smooth.set(s, eased);
  const cam = Math.round(eased);
  drawBackground(g, cam, t);

  g.save();
  g.translate(-cam, 0);
  drawPlatforms(g, s.platforms, t);
  drawGems(g, s.coins, t);
  drawSlimes(g, s.enemies, t);
  drawPuzzle(g, s, t);
  drawPortal(g, t, s.key.got);
  drawKeyGem(g, s.key, t);
  if (p.hurt <= 0 || Math.floor(t / 4) % 2) drawPlayer(g, p, t, s.cooldown); // blink while invulnerable
  drawParticles(g, particles);
  g.restore();

  drawVignette(g);
  drawHud(g, s);
}
