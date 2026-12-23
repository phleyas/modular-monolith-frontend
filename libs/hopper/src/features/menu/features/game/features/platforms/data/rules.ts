import { HANG_DROP, overlaps, pushedAside } from '../../../../../../../shared/data/rules';
import type { Box, GameState, Player } from '../../../../../../../shared/data/types';
import { DRIFT, MOVERS } from '../../../../../../../shared/data/level';

const DRIFT_SPEED = (2 * Math.PI) / 240;
// eighths of a pixel: whole pixels made the platform stutter (moves of 1, 0, 1, 0...), and eighths stay exact in floats so riders' `===` contact checks still hold
const SUBPIXEL = 8;
const drift = (frame: number) => Math.round(DRIFT * SUBPIXEL * Math.sin(frame * DRIFT_SPEED)) / SUBPIXEL;

function shoveOut(body: Box, platform: Box, axis: 'x' | 'y') {
  if (axis === 'x') body.x = pushedAside(body, platform);
  else body.y = body.y + body.h / 2 < platform.y + platform.h / 2 ? platform.y - body.h : platform.y + platform.h;
}

export function movePlatforms(state: GameState) {
  const frame = state.frame ?? 0;
  state.frame = frame + 1;
  const delta = drift(frame + 1) - drift(frame);
  if (!delta) return;
  const player = state.player;
  const riders = [player, ...state.cubes.filter(cube => !cube.held), ...state.enemies.filter(enemy => !enemy.dead)];
  for (const platform of state.platforms) {
    const axis = MOVERS[platform.kind];
    if (axis) movePlatform(player, riders, platform, axis, delta);
  }
}

const hangsFrom = (player: Player, platform: Box) =>
  player.hang > 0 &&
  player.y === platform.y + HANG_DROP &&
  Math.abs(player.facing > 0 ? platform.x - player.x - player.w : player.x - platform.x - platform.w) <= 1;

function movePlatform(player: Player, riders: Box[], platform: Box, axis: 'x' | 'y', delta: number) {
  const onTop = riders.filter(body => body.y + body.h === platform.y && acrossX(body, platform));
  const climbing = player.climb?.y === platform.y - player.h && acrossX({ x: player.climb.x, w: player.w }, platform);
  const held = hangsFrom(player, platform) || climbing;
  platform[axis] += delta;
  for (const body of onTop) body[axis] += delta;
  if (held && !onTop.includes(player)) player[axis] += delta;
  if (climbing && player.climb) {
    player.climb[`${axis}0`] += delta;
    player.climb[axis] += delta;
  }
  for (const body of riders)
    if (!onTop.includes(body) && !(body === player && held) && overlaps(body, platform)) shoveOut(body, platform, axis);
}

const acrossX = (body: { x: number; w: number }, platform: Box) =>
  body.x < platform.x + platform.w && platform.x < body.x + body.w;
