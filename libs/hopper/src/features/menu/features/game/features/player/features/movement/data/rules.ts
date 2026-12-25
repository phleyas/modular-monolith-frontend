import { LEVEL_W, widthOf } from '../../../../../../../../../shared/data/constants';
import { isHopping, overlaps, pushedAside } from '../../../../../../../../../shared/data/rules';
import type { Box, GameState, Input, Player } from '../../../../../../../../../shared/data/types';
import { grabLedge, holdsOn, mantle } from '../features/ledge/data/rules';
import { followWall, gripWall, holdsWall } from '../features/wall/data/rules';

export function updateRun(player: Player, input: Input) {
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (player.hang && holdsOn(player, dir)) return;
  if (player.cling && holdsWall(player, input)) return;
  if (dir) player.run += (1 - player.run) * 0.05;
  else if (player.ground) player.run = 0;
  player.vx = dir * 3.5 * (0.3 + 0.7 * player.run);
  if (player.vx) player.facing = Math.sign(player.vx);
  player.walk += ((player.ground && player.vx !== 0 ? 1 : 0) - player.walk) * 0.2;
  if (input.jump && player.ground) {
    player.vy = -11;
    player.ground = false;
  }
  player.vy += 0.5;
}

export const stepX = (player: Player, levelW = LEVEL_W) => {
  player.x = Math.min(Math.max(0, player.x + player.vx), levelW - player.w);
};

export function collidePlayer(state: GameState, input: Input) {
  const player = state.player;
  if (player.climb) return;
  const cubes: Box[] = state.cubes.filter(cube => !cube.held && !isHopping(cube));
  const solids = [...state.platforms, state.shelf, ...cubes, ...(state.open ? [] : [state.gate])];
  const before = { ...player, x: player.x - player.vx };
  for (const solid of solids)
    if (overlaps(player, solid)) pushOut(player, solid, overlaps(before, solid) && !cubes.includes(solid));
  moveVertically(player, solids);
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (player.hang) mantle(state, input);
  else if (player.cling) followWall(state);
  else {
    grabLedge(state, dir);
    gripWall(state, dir);
  }
}

export function settleBody(state: GameState) {
  const player = state.player;
  player.vx *= 0.85;
  stepX(player, widthOf(state));
  player.vy += 0.5;
  moveVertically(player, [...state.platforms, state.shelf]);
}

function pushOut(player: Player, solid: Box, stuck: boolean) {
  const dx = (player.vx > 0 ? solid.x - player.w : solid.x + solid.w) - player.x;
  if (!stuck) {
    player.x += dx;
    return;
  }
  const aside = pushedAside(player, solid) - player.x;
  const dy = (player.y + player.h / 2 < solid.y + solid.h / 2 ? solid.y - player.h : solid.y + solid.h) - player.y;
  if (Math.abs(aside) <= Math.abs(dy)) player.x += aside;
  else player.y += dy;
}

function moveVertically(player: Player, solids: Box[]) {
  player.y += player.vy;
  player.ground = false;
  for (const solid of solids) {
    if (!overlaps(player, solid)) continue;
    if (player.vy > 0) {
      player.y = solid.y - player.h;
      player.ground = true;
    } else player.y = solid.y + solid.h;
    player.vy = 0;
  }
}
