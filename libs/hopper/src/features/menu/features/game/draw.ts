import { LEVEL_H, LEVEL_W } from '../../../../shared/data/constants';
import type { GameState, Player } from '../../../../shared/data/types';
import { H, W } from '../../../../shared/ui/constants';
import { drawBackground, drawVignette } from './features/scenery/background';
import { drawParticles, Particle } from './features/scenery/particles';
import { drawGems, drawKeyGem } from './features/gems/gems';
import { drawHoles } from './features/holes/ui/draw';
import { drawPlatforms } from './features/platforms/ui/draw';
import { drawPlayer } from './features/player/ui/player';
import { drawPortal } from './features/goal/ui/draw';
import { drawPuzzle } from './features/puzzle/ui/draw';
import { fallAngle } from './features/player/data/fall';
import { drawSlimes } from './features/enemies/slimes';

const smooth = new WeakMap<
  object,
  { cam: number; camY: number; goalY: number; end: number; enter: number; fall: number }
>();
const CAMERA_EDGE = 70;
const ENTER_FRAMES = 75;

export function draw(ctx: CanvasRenderingContext2D, state: GameState, time: number, particles: Particle[], shake = 0) {
  const player = state.player;
  const target = Math.max(0, Math.min(player.x - 280 + player.facing * 60, LEVEL_W - W));
  const centred = Math.max(0, Math.min(player.y + player.h / 2 - H * 0.6, LEVEL_H - H));
  const prev = smooth.get(state) ?? { cam: target, camY: centred, goalY: centred, end: 0, enter: 0, fall: 0 };
  const onScreenY = player.y - prev.camY;
  if (player.ground || player.hang || onScreenY < CAMERA_EDGE || onScreenY + player.h > H - CAMERA_EDGE)
    prev.goalY = centred;
  prev.cam += (target - prev.cam) * 0.1;
  prev.camY += (prev.goalY - prev.camY) * 0.06;
  prev.enter = state.status === 'win' ? Math.min(1, prev.enter + 1 / ENTER_FRAMES) : 0;
  prev.fall = state.status === 'dead' ? prev.fall + 1 : 0;
  const banner = state.status === 'play' || (state.status === 'win' && prev.enter < 1);
  prev.end = banner ? 0 : Math.min(1, prev.end + 0.05);
  smooth.set(state, prev);
  const px = ctx.getTransform().a || 1;
  const cam = Math.round(prev.cam * px) / px;
  const camY = Math.round(prev.camY * px) / px;
  const shakeX = Math.round((Math.random() - 0.5) * shake * 2);
  const shakeY = Math.round((Math.random() - 0.5) * shake * 2);
  ctx.fillStyle = '#1b1646';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(shakeX, shakeY);
  drawBackground(ctx, cam, camY, time);

  ctx.save();
  ctx.translate(-cam, -camY);
  drawPlatforms(ctx, state.platforms, time);
  drawHoles(ctx, state.holes ?? [], time);
  drawGems(ctx, state.coins, time);
  drawSlimes(ctx, state.enemies, time);
  drawPuzzle(ctx, state, time);
  drawPortal(ctx, time, state.key.got, state.portalX, state.portalY, prev.enter);
  drawKeyGem(ctx, state.key, time);
  if (prev.enter > 0) drawEntering(ctx, state, time);
  else if (state.status === 'dead' && player.hearts <= 0) {
    ctx.save();
    ctx.translate(player.x + player.w / 2, player.y + player.h);
    ctx.rotate(-player.facing * fallAngle(prev.fall));
    ctx.translate(-(player.x + player.w / 2), -(player.y + player.h));
    drawPlayer(ctx, player, time, state.cooldown);
    ctx.restore();
  } else if (player.hurt <= 0 || Math.floor(time / 4) % 2) drawPlayer(ctx, player, time, state.cooldown);
  drawParticles(ctx, particles);
  ctx.restore();
  ctx.restore();

  drawVignette(ctx);
  if (player.hurt > 75) {
    ctx.fillStyle = `rgba(255,40,70,${((player.hurt - 75) / 15) * 0.3})`;
    ctx.fillRect(0, 0, W, H);
  }
  return prev.end > 0;
}

const ghosts = new WeakMap<object, Player>();
const GHOST_WALK_SPEED = 1.6;
const GHOST_TRAIL = 40;

function drawEntering(ctx: CanvasRenderingContext2D, state: GameState, time: number) {
  const player = state.player;
  const portalCenterX = state.portalX + 30;
  const dir = portalCenterX >= player.x + player.w / 2 ? 1 : -1;
  const ghost = ghosts.get(state) ?? {
    ...player,
    facing: dir,
    vx: dir * GHOST_WALK_SPEED,
    run: 0,
    walk: 1,
    ground: true,
    hang: 0,
  };
  ghosts.set(state, ghost);
  if ((ghost.x + (dir > 0 ? 0 : ghost.w) - portalCenterX) * dir < GHOST_TRAIL) ghost.x += dir * GHOST_WALK_SPEED;
  ctx.save();
  ctx.beginPath();
  ctx.rect(dir > 0 ? portalCenterX - 1000 : portalCenterX, ghost.y - 200, 1000, ghost.h + 240);
  ctx.clip();
  drawPlayer(ctx, ghost, time, 0);
  ctx.restore();
  const inside = Math.min(1, Math.max(0, ((ghost.x + ghost.w / 2 - portalCenterX) * dir + ghost.w / 2) / ghost.w));
  if (inside > 0 && inside < 1) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#d8fff8';
    ctx.shadowColor = '#7de2d1';
    ctx.shadowBlur = 14;
    ctx.globalAlpha = 0.8 * Math.sin(inside * Math.PI) + 0.2;
    ctx.fillRect(portalCenterX - 1.5, ghost.y - 4, 3, ghost.h + 4);
    ctx.restore();
  }
}
