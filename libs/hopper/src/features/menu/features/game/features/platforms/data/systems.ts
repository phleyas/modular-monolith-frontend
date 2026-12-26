import { HANG_DROP, overlaps, pushedAside } from '../../../../../../../shared/data/rules';
import type { Box, Player } from '../../../../../../../shared/data/types';
import { DRIFT, MOVERS } from '../../../../../../../shared/data/level';
import * as ecs from '../../../../../../../shared/ecs/world';

const DRIFT_SPEED = (2 * Math.PI) / 240;
const SUBPIXEL = 8;
const drift = (frame: number) => Math.round(DRIFT * SUBPIXEL * Math.sin(frame * DRIFT_SPEED)) / SUBPIXEL;

function shoveOut(body: Box, platform: Box, axis: 'x' | 'y') {
  if (axis === 'x') body.x = pushedAside(body, platform);
  else body.y = body.y + body.h / 2 < platform.y + platform.h / 2 ? platform.y - body.h : platform.y + platform.h;
}

export function platformSystem(sim: ecs.Sim) {
  const frame = sim.state.frame ?? 0;
  sim.state.frame = frame + 1;
  const delta = drift(frame + 1) - drift(frame);
  if (!delta) return;
  const player = ecs.player(sim);
  for (const platform of sim.lists.platforms) {
    const axis = MOVERS[platform.kind];
    if (axis) movePlatform(sim, player, platform, axis, delta);
  }
}

const hangsFrom = (player: Player, platform: Box) =>
  player.hang > 0 &&
  player.y === platform.y + HANG_DROP &&
  Math.abs(player.facing > 0 ? platform.x - player.x - player.w : player.x - platform.x - platform.w) <= 1;

const standingOn = (body: Box, platform: Box) => body.y + body.h === platform.y && acrossX(body, platform);

function collectOnTop(sim: ecs.Sim, player: Player, platform: Box) {
  const onTop = sim.scratch.solids;
  onTop.length = 0;
  if (standingOn(player, platform)) onTop.push(player);
  for (const cube of sim.lists.cubes) if (!cube.held && standingOn(cube, platform)) onTop.push(cube);
  for (const enemy of sim.lists.enemies) if (!enemy.dead && standingOn(enemy, platform)) onTop.push(enemy);
  return onTop;
}

function shoveRider(body: Box, player: Player, platform: Box, axis: 'x' | 'y', onTop: readonly Box[], held: boolean) {
  if (!onTop.includes(body) && !(body === player && held) && overlaps(body, platform)) shoveOut(body, platform, axis);
}

function shoveRiders(sim: ecs.Sim, player: Player, platform: Box, axis: 'x' | 'y', onTop: readonly Box[], held: boolean) {
  shoveRider(player, player, platform, axis, onTop, held);
  for (const cube of sim.lists.cubes) if (!cube.held) shoveRider(cube, player, platform, axis, onTop, held);
  for (const enemy of sim.lists.enemies) if (!enemy.dead) shoveRider(enemy, player, platform, axis, onTop, held);
}

function movePlatform(sim: ecs.Sim, player: Player, platform: Box, axis: 'x' | 'y', delta: number) {
  const onTop = collectOnTop(sim, player, platform);
  const climbing = player.climb?.y === platform.y - player.h && acrossX({ x: player.climb.x, w: player.w }, platform);
  const held = hangsFrom(player, platform) || climbing;
  platform[axis] += delta;
  for (const body of onTop) body[axis] += delta;
  if (held && !onTop.includes(player)) player[axis] += delta;
  if (climbing && player.climb) {
    player.climb[`${axis}0`] += delta;
    player.climb[axis] += delta;
  }
  shoveRiders(sim, player, platform, axis, onTop, held);
}

const acrossX = (body: { x: number; w: number }, platform: Box) =>
  body.x < platform.x + platform.w && platform.x < body.x + body.w;
