import { LEVEL_W } from '../../data/level';
import type { GameState } from '../../data/types';
import { W } from '../constants';
import { drawBackground, drawVignette } from './background';
import { drawHud } from './hud';
import { drawParticles, Particle } from './particles';
import { drawGems, drawKeyGem, drawPlatforms, drawPlayer, drawPortal, drawPuzzle, drawSlimes } from './world';

export function draw(g: CanvasRenderingContext2D, s: GameState, t: number, particles: Particle[]) {
  const p = s.player;
  const cam = Math.max(0, Math.min(p.x - 200, LEVEL_W - W));
  drawBackground(g, cam, t);

  g.save();
  g.translate(-Math.round(cam), 0);
  drawPlatforms(g, s.platforms, t);
  drawGems(g, s.coins, t);
  drawSlimes(g, s.enemies, t);
  drawPuzzle(g, s, t);
  drawPortal(g, t, s.key.got);
  drawKeyGem(g, s.key, t);
  drawPlayer(g, p, t, s.cooldown);
  drawParticles(g, particles);
  g.restore();

  drawVignette(g);
  drawHud(g, s);
}
