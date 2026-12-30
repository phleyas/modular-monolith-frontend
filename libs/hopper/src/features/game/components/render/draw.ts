import type { GameState, Hero } from '../../data/world';
import { H, W } from '../../../../shared/level/constants';
import { drawPlayer } from '../../features/player/ui/player';
import { drawShadow } from '../../features/player/ui/limbs';
import { FALL_FRAMES } from '../../features/player/data/fall';
import { floorBelow, lerp } from '../../../../shared/level/rules';
import * as ecs from '../../data/world';
import { drawVignette } from './scenery/background';
import type { World } from './scenery/world';
import { ghostOf, nearView, portalCenterOf, viewOf } from './view';

const HURT_PULSE = (2 * Math.PI) / 30;
const hurtAlpha = (player: Hero) =>
  player.health.hurt > 0 ? 0.65 + 0.35 * Math.cos(player.health.hurt * HURT_PULSE) : 1;
const OTHER_ALPHA = 0.55;

export function draw(
  sim: ecs.Sim,
  ctx: CanvasRenderingContext2D,
  world: World,
  time: number,
  shake = 0,
  alpha = 1,
  other?: { player: Hero; cooldown: number }
) {
  const state = sim.state;
  const player = ecs.heroOf(state, ecs.playerOf(state));
  const view = viewOf(state);
  const visible = new Set(sim.queries.renderables.entities);
  const px = ctx.getTransform().a || 1;
  const cam = Math.round(lerp(view.lastCam, view.cam, alpha) * px) / px;
  const camY = Math.round(lerp(view.lastCamY, view.camY, alpha) * px) / px;
  const shakeX = Math.round((Math.random() - 0.5) * shake * 2);
  const shakeY = Math.round((Math.random() - 0.5) * shake * 2);
  world.render(state, cam - shakeX, camY - shakeY, time, view.enter);
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.translate(shakeX - cam, shakeY - camY);
  if (other && nearView(cam, camY)(other.player.body)) {
    ctx.save();
    ctx.globalAlpha = OTHER_ALPHA * hurtAlpha(other.player);
    drawPlayer(ctx, other.player, time, other.cooldown);
    ctx.restore();
  }
  drawHero(ctx, sim, player, time, alpha, view, visible);
  ctx.restore();

  drawVignette(ctx, state);
  if (player.health.hurt > 75) {
    ctx.fillStyle = `rgba(255,40,70,${((player.health.hurt - 75) / 15) * 0.3})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function drawHero(
  ctx: CanvasRenderingContext2D,
  sim: ecs.Sim,
  player: Hero,
  time: number,
  alpha: number,
  view: ReturnType<typeof viewOf>,
  visible: Set<ecs.Entity>
) {
  const state = sim.state;
  if (!visible.has(ecs.playerOf(state))) return;
  if (view.enter > 0) {
    drawEntering(ctx, state, time);
    return;
  }
  drawFloorShadow(ctx, state, player);
  if (ecs.session(state).status === 'dead' && player.health.hearts <= 0) {
    drawPlayer(ctx, player, time, ecs.session(state).cooldown, Math.min(view.fall - 1 + alpha, FALL_FRAMES));
    return;
  }
  ctx.save();
  ctx.globalAlpha = hurtAlpha(player);
  drawPlayer(ctx, player, time, ecs.session(state).cooldown);
  ctx.restore();
}

function drawFloorShadow(ctx: CanvasRenderingContext2D, state: GameState, player: Hero) {
  const sim = ecs.simOf(state);
  const surfaces = [...ecs.ledges(sim), ...ecs.freeCubes(sim).map(cube => ecs.body(state, cube))];
  const floor = floorBelow(player.body, surfaces);
  if (floor !== undefined)
    drawShadow(ctx, player.body.x + player.body.w / 2, floor, floor - player.body.y - player.body.h);
}

function drawEntering(ctx: CanvasRenderingContext2D, state: GameState, time: number) {
  const ghost = ghostOf(state);
  const dir = ghost.facing.value;
  const portalCenterX = portalCenterOf(state);
  ctx.save();
  ctx.beginPath();
  ctx.rect(dir > 0 ? portalCenterX - 1000 : portalCenterX, ghost.body.y - 200, 1000, ghost.body.h + 240);
  ctx.clip();
  drawFloorShadow(ctx, state, ghost);
  drawPlayer(ctx, ghost, time, 0);
  ctx.restore();
  const inside = Math.min(
    1,
    Math.max(0, ((ghost.body.x + ghost.body.w / 2 - portalCenterX) * dir + ghost.body.w / 2) / ghost.body.w)
  );
  if (inside > 0 && inside < 1) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#d8fff8';
    ctx.shadowColor = '#7de2d1';
    ctx.shadowBlur = 14;
    ctx.globalAlpha = 0.8 * Math.sin(inside * Math.PI) + 0.2;
    ctx.fillRect(portalCenterX - 1.5, ghost.body.y - 4, 3, ghost.body.h + 4);
    ctx.restore();
  }
}
