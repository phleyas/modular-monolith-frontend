import { LEVEL_H, LEVEL_W } from '../../data/level';
import type { GameState, Player } from '../../data/types';
import { H, W } from '../constants';
import { drawBackground, drawVignette } from './background';
import { drawHud } from './hud';
import { drawParticles, Particle } from './particles';
import {
  drawGems,
  drawHoles,
  drawKeyGem,
  drawPlatforms,
  drawPlayer,
  drawPortal,
  drawPuzzle,
  drawSlimes,
} from './world';

const smooth = new WeakMap<object, { cam: number; camY: number; goalY: number; end: number; enter: number }>();
const EDGE = 70;
const ENTER_FRAMES = 75;

export function draw(
  g: CanvasRenderingContext2D,
  s: GameState,
  t: number,
  particles: Particle[],
  shake = 0,
  hasNext = false
) {
  const p = s.player;
  const target = Math.max(0, Math.min(p.x - 280 + p.facing * 60, LEVEL_W - W));
  const centred = Math.max(0, Math.min(p.y + p.h / 2 - H * 0.6, LEVEL_H - H));
  const prev = smooth.get(s) ?? { cam: target, camY: centred, goalY: centred, end: 0, enter: 0 };
  const onScreenY = p.y - prev.camY;
  if (p.ground || p.hang || onScreenY < EDGE || onScreenY + p.h > H - EDGE) prev.goalY = centred;
  prev.cam += (target - prev.cam) * 0.1;
  prev.camY += (prev.goalY - prev.camY) * 0.06;
  prev.enter = s.status === 'win' ? Math.min(1, prev.enter + 1 / ENTER_FRAMES) : 0;
  const banner = s.status === 'play' || (s.status === 'win' && prev.enter < 1);
  prev.end = banner ? 0 : Math.min(1, prev.end + 0.05);
  smooth.set(s, prev);
  const cam = Math.round(prev.cam);
  const camY = Math.round(prev.camY);
  const sx = Math.round((Math.random() - 0.5) * shake * 2);
  const sy = Math.round((Math.random() - 0.5) * shake * 2);
  g.fillStyle = '#1b1646';
  g.fillRect(0, 0, W, H);
  g.save();
  g.translate(sx, sy);
  drawBackground(g, cam, camY, t);

  g.save();
  g.translate(-cam, -camY);
  drawPlatforms(g, s.platforms, t);
  drawHoles(g, s.holes ?? [], t);
  drawGems(g, s.coins, t);
  drawSlimes(g, s.enemies, t);
  drawPuzzle(g, s, t);
  drawPortal(g, t, s.key.got, s.portalX, s.portalY, prev.enter);
  drawKeyGem(g, s.key, t);
  if (prev.enter > 0) drawEntering(g, s, t);
  else if (p.hurt <= 0 || Math.floor(t / 4) % 2) drawPlayer(g, p, t, s.cooldown);
  drawParticles(g, particles);
  g.restore();
  g.restore();

  drawVignette(g);
  if (p.hurt > 75) {
    g.fillStyle = `rgba(255,40,70,${((p.hurt - 75) / 15) * 0.3})`;
    g.fillRect(0, 0, W, H);
  }
  drawHud(g, s, prev.end, t, hasNext);
}

const ghosts = new WeakMap<object, Player>();
const WALK = 1.6;
const TRAIL = 40;

function drawEntering(g: CanvasRenderingContext2D, s: GameState, t: number) {
  const p = s.player;
  const px = s.portalX + 30;
  const dir = px >= p.x + p.w / 2 ? 1 : -1;
  const ghost = ghosts.get(s) ?? { ...p, facing: dir, vx: dir * WALK, run: 0, walk: 1, ground: true, hang: 0 };
  ghosts.set(s, ghost);
  if ((ghost.x + (dir > 0 ? 0 : ghost.w) - px) * dir < TRAIL) ghost.x += dir * WALK;
  g.save();
  g.beginPath();
  g.rect(dir > 0 ? px - 1000 : px, ghost.y - 200, 1000, ghost.h + 240);
  g.clip();
  drawPlayer(g, ghost, t, 0);
  g.restore();
  const inside = Math.min(1, Math.max(0, ((ghost.x + ghost.w / 2 - px) * dir + ghost.w / 2) / ghost.w));
  if (inside > 0 && inside < 1) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = '#d8fff8';
    g.shadowColor = '#7de2d1';
    g.shadowBlur = 14;
    g.globalAlpha = 0.8 * Math.sin(inside * Math.PI) + 0.2;
    g.fillRect(px - 1.5, ghost.y - 4, 3, ghost.h + 4);
    g.restore();
  }
}
