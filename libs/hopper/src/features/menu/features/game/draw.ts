import { LEVEL_H, topOf, widthOf } from '../../../../shared/data/constants';
import type { GameState, Player } from '../../../../shared/data/types';
import { H, W } from '../../../../shared/ui/constants';
import { drawBackground, drawVignette } from './features/scenery/background';
import { drawParticles, Particle } from './features/scenery/particles';
import { drawGems, drawKeyGem } from './features/gems/gems';
import { drawHoles } from './features/holes/ui/draw';
import { drawPlatforms } from './features/platforms/ui/draw';
import { drawPlayer } from './features/player/ui/player';
import { drawShadow } from './features/player/ui/limbs';
import { drawPortal } from './features/goal/ui/draw';
import { drawPuzzle } from './features/puzzle/ui/draw';
import { FALL_FRAMES } from './features/player/data/fall';
import { drawSlimes } from './features/enemies/slimes';
import { floorBelow, lerp } from '../../../../shared/data/rules';
import * as ecs from '../../../../shared/ecs/world';
import type { World } from './features/scenery/world';

type View = {
  cam: number;
  camY: number;
  lastCam: number;
  lastCamY: number;
  goalY: number;
  end: number;
  enter: number;
  fall: number;
  look: number;
};
const views = new WeakMap<object, View>();
const worlds = new WeakMap<CanvasRenderingContext2D, World>();
// a 3D world rendering under this context's canvas takes over the sky, platforms, gems and cubes
export const attachWorld = (ctx: CanvasRenderingContext2D, world: World) => worlds.set(ctx, world);
const CAMERA_EDGE = 70;
const LOOK_AHEAD = 60;
const LOOK_EASE = 0.025;
const HURT_PULSE = (2 * Math.PI) / 30;
const ENTER_FRAMES = 75;
const hurtAlpha = (player: Player) => (player.hurt > 0 ? 0.65 + 0.35 * Math.cos(player.hurt * HURT_PULSE) : 1);
const OTHER_ALPHA = 0.55;
const CULL_MARGIN = 64;

export const nearView =
  (cam: number, camY: number) =>
  ({ x, y, w = 0, h = 0 }: { x: number; y: number; w?: number; h?: number }) =>
    x + w > cam - CULL_MARGIN && x < cam + W + CULL_MARGIN && y + h > camY - CULL_MARGIN && y < camY + H + CULL_MARGIN;

const viewOf = (state: GameState) => {
  const player = ecs.player(ecs.simOf(state));
  const camX = Math.max(0, Math.min(player.x - 280 + player.facing * LOOK_AHEAD, widthOf(state) - W));
  const camY = Math.max(topOf(state), Math.min(player.y + player.h / 2 - H * 0.6, LEVEL_H - H));
  const view = views.get(state) ?? {
    cam: camX,
    camY,
    lastCam: camX,
    lastCamY: camY,
    goalY: camY,
    end: 0,
    enter: 0,
    fall: 0,
    look: player.facing * LOOK_AHEAD,
  };
  views.set(state, view);
  return view;
};

export function advanceView(state: GameState) {
  const sim = ecs.simOf(state);
  const player = ecs.player(sim);
  const view = viewOf(state);
  const centred = Math.max(topOf(state), Math.min(player.y + player.h / 2 - H * 0.6, LEVEL_H - H));
  view.look += (player.facing * LOOK_AHEAD - view.look) * LOOK_EASE;
  const target = Math.max(0, Math.min(player.x - 280 + view.look, widthOf(state) - W));
  const onScreenY = player.y - view.camY;
  if (player.ground || player.hang || onScreenY < CAMERA_EDGE || onScreenY + player.h > H - CAMERA_EDGE)
    view.goalY = centred;
  view.lastCam = view.cam;
  view.lastCamY = view.camY;
  view.cam += (target - view.cam) * 0.1;
  view.camY += (view.goalY - view.camY) * 0.06;
  view.enter = sim.status === 'win' ? Math.min(1, view.enter + 1 / ENTER_FRAMES) : 0;
  view.fall = sim.status === 'dead' ? view.fall + 1 : 0;
  const banner = sim.status === 'play' || (sim.status === 'win' && view.enter < 1);
  view.end = banner ? 0 : Math.min(1, view.end + 0.05);
  if (view.enter > 0) walkGhost(state);
  return view.end > 0;
}

export function draw(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  time: number,
  particles: Particle[],
  shake = 0,
  alpha = 1,
  other?: { player: Player; cooldown: number }
) {
  const world = worlds.get(ctx);
  const sim = ecs.simOf(state);
  const player = ecs.player(sim);
  const view = viewOf(state);
  const px = ctx.getTransform().a || 1;
  const cam = Math.round(lerp(view.lastCam, view.cam, alpha) * px) / px;
  const camY = Math.round(lerp(view.lastCamY, view.camY, alpha) * px) / px;
  const shakeX = Math.round((Math.random() - 0.5) * shake * 2);
  const shakeY = Math.round((Math.random() - 0.5) * shake * 2);
  ctx.save();
  drawBackdrop(ctx, world, state, { cam, camY, time, shakeX, shakeY });
  ctx.save();
  ctx.translate(-cam, -camY);
  drawActors(ctx, sim, state, { time, cam, camY, enter: view.enter, flat: !world }, other);
  drawHero(ctx, sim, state, player, time, alpha, view);
  drawParticles(ctx, particles);
  ctx.restore();
  ctx.restore();

  drawVignette(ctx);
  if (player.hurt > 75) {
    ctx.fillStyle = `rgba(255,40,70,${((player.hurt - 75) / 15) * 0.3})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  world: World | undefined,
  state: GameState,
  view: { cam: number; camY: number; time: number; shakeX: number; shakeY: number }
) {
  const { cam, camY, time, shakeX, shakeY } = view;
  if (world) {
    // the 3D world under this canvas draws the sky, platforms, gems and cubes; this layer keeps the rest
    ctx.clearRect(0, 0, W, H);
    world.render(state, cam - shakeX, camY - shakeY, time);
  } else {
    ctx.fillStyle = '#1b1646';
    ctx.fillRect(0, 0, W, H);
  }
  ctx.translate(shakeX, shakeY);
  if (!world) drawBackground(ctx, cam, camY, time, topOf(state));
}

function drawActors(
  ctx: CanvasRenderingContext2D,
  sim: ReturnType<typeof ecs.simOf>,
  state: GameState,
  view: { time: number; cam: number; camY: number; enter: number; flat: boolean },
  other?: { player: Player; cooldown: number }
) {
  const { time, cam, camY, enter, flat } = view;
  const near = nearView(cam, camY);
  if (flat) drawPlatforms(ctx, ecs.platforms(sim).filter(near), time);
  drawHoles(ctx, ecs.holes(sim), time, near);
  if (flat) drawGems(ctx, ecs.gems(sim).filter(near), time);
  drawSlimes(ctx, ecs.enemies(sim).filter(near), time);
  drawPuzzle(ctx, state, time, flat);
  const portal = ecs.portal(sim);
  const key = ecs.key(sim);
  if (portal) drawPortal(ctx, time, !!key?.got, portal.x, portal.y, enter);
  if (flat && key) drawKeyGem(ctx, key, time);
  if (other && near(other.player)) {
    ctx.save();
    ctx.globalAlpha = OTHER_ALPHA * hurtAlpha(other.player);
    drawPlayer(ctx, other.player, time, other.cooldown);
    ctx.restore();
  }
}

function drawHero(
  ctx: CanvasRenderingContext2D,
  sim: ReturnType<typeof ecs.simOf>,
  state: GameState,
  player: Player,
  time: number,
  alpha: number,
  view: View
) {
  if (view.enter > 0) {
    drawEntering(ctx, state, time);
    return;
  }
  drawFloorShadow(ctx, state, player);
  if (sim.status === 'dead' && player.hearts <= 0) {
    drawPlayer(ctx, player, time, sim.cooldown, Math.min(view.fall - 1 + alpha, FALL_FRAMES));
    return;
  }
  ctx.save();
  ctx.globalAlpha = hurtAlpha(player);
  drawPlayer(ctx, player, time, sim.cooldown);
  ctx.restore();
}

function drawFloorShadow(ctx: CanvasRenderingContext2D, state: GameState, player: Player) {
  const sim = ecs.simOf(state);
  const surfaces = [...ecs.ledges(sim), ...ecs.freeCubes(sim)];
  const floor = floorBelow(player, surfaces);
  if (floor !== undefined) drawShadow(ctx, player.x + player.w / 2, floor, floor - player.y - player.h);
}

const ghosts = new WeakMap<object, Player>();
const GHOST_WALK_SPEED = 1.6;
const GHOST_TRAIL = 40;
const portalCenterOf = (state: GameState) => (ecs.portal(ecs.simOf(state))?.x ?? state.portalX) + 30;

function ghostOf(state: GameState) {
  const player = ecs.player(ecs.simOf(state));
  const dir = portalCenterOf(state) >= player.x + player.w / 2 ? 1 : -1;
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
  return ghost;
}

function walkGhost(state: GameState) {
  const ghost = ghostOf(state);
  const dir = ghost.facing;
  if ((ghost.x + (dir > 0 ? 0 : ghost.w) - portalCenterOf(state)) * dir < GHOST_TRAIL)
    ghost.x += dir * GHOST_WALK_SPEED;
}

function drawEntering(ctx: CanvasRenderingContext2D, state: GameState, time: number) {
  const ghost = ghostOf(state);
  const dir = ghost.facing;
  const portalCenterX = portalCenterOf(state);
  ctx.save();
  ctx.beginPath();
  ctx.rect(dir > 0 ? portalCenterX - 1000 : portalCenterX, ghost.y - 200, 1000, ghost.h + 240);
  ctx.clip();
  drawFloorShadow(ctx, state, ghost);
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
