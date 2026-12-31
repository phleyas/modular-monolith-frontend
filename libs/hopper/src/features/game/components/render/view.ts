import { H, LEVEL_H, topOf, W, widthOf } from '../../../../shared/level/constants';
import type { GameState, Hero } from '../../data/world';
import * as ecs from '../../data/world';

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
const CAMERA_EDGE = 70;
const LOOK_AHEAD = 60;
const LOOK_EASE = 0.025;
const ENTER_FRAMES = 75;
const CULL_MARGIN = 64;
const GHOST_WALK_SPEED = 1.6;
const GHOST_TRAIL = 40;
const ghosts = new WeakMap<object, Hero>();

export const nearView =
  (cam: number, camY: number) =>
  ({ x, y, w = 0, h = 0 }: { x: number; y: number; w?: number; h?: number }) =>
    x + w > cam - CULL_MARGIN && x < cam + W + CULL_MARGIN && y + h > camY - CULL_MARGIN && y < camY + H + CULL_MARGIN;

export const viewOf = (state: GameState) => {
  const player = ecs.heroOf(state, ecs.playerOf(state));
  const camX = Math.max(
    0,
    Math.min(player.body.x - 280 + player.facing.value * LOOK_AHEAD, widthOf(ecs.session(state)) - W)
  );
  const camY = Math.max(topOf(ecs.session(state)), Math.min(player.body.y + player.body.h / 2 - H * 0.6, LEVEL_H - H));
  const view = views.get(state) ?? {
    cam: camX,
    camY,
    lastCam: camX,
    lastCamY: camY,
    goalY: camY,
    end: 0,
    enter: 0,
    fall: 0,
    look: player.facing.value * LOOK_AHEAD,
  };
  views.set(state, view);
  return view;
};

export const portalCenterOf = (state: GameState) => (ecs.portal(ecs.simOf(state))?.x ?? 0) + 30;

export function ghostOf(state: GameState) {
  const player = ecs.heroOf(state, ecs.playerOf(state));
  const dir = portalCenterOf(state) >= player.body.x + player.body.w / 2 ? 1 : -1;
  const ghost = ghosts.get(state) ?? {
    id: player.id,
    body: { ...player.body },
    velocity: { vx: dir * GHOST_WALK_SPEED, vy: 0 },
    facing: { value: dir },
    locomotion: { walk: 1, run: 1 },
    grounded: { on: true },
    hang: { frames: 0 },
    health: { ...player.health },
  };
  ghosts.set(state, ghost);
  return ghost;
}

export function walkGhost(state: GameState) {
  const ghost = ghostOf(state);
  const dir = ghost.facing.value;
  if ((ghost.body.x + (dir > 0 ? 0 : ghost.body.w) - portalCenterOf(state)) * dir < GHOST_TRAIL)
    ghost.body.x += dir * GHOST_WALK_SPEED;
}

export function advanceView(state: GameState) {
  const player = ecs.heroOf(state, ecs.playerOf(state));
  const view = viewOf(state);
  const status = ecs.session(state).status;
  const centred = Math.max(
    topOf(ecs.session(state)),
    Math.min(player.body.y + player.body.h / 2 - H * 0.6, LEVEL_H - H)
  );
  view.look += (player.facing.value * LOOK_AHEAD - view.look) * LOOK_EASE;
  const target = Math.max(0, Math.min(player.body.x - 280 + view.look, widthOf(ecs.session(state)) - W));
  const onScreenY = player.body.y - view.camY;
  if (
    player.grounded.on ||
    player.hang.frames ||
    onScreenY < CAMERA_EDGE ||
    onScreenY + player.body.h > H - CAMERA_EDGE
  )
    view.goalY = centred;
  view.lastCam = view.cam;
  view.lastCamY = view.camY;
  view.cam += (target - view.cam) * 0.1;
  view.camY += (view.goalY - view.camY) * 0.06;
  view.enter = status === 'win' ? Math.min(1, view.enter + 1 / ENTER_FRAMES) : 0;
  view.fall = status === 'dead' ? view.fall + 1 : 0;
  const banner = status === 'play' || status === 'travel' || (status === 'win' && view.enter < 1);
  view.end = banner ? 0 : Math.min(1, view.end + 0.05);
  if (view.enter > 0) walkGhost(state);
  return view.end > 0;
}
