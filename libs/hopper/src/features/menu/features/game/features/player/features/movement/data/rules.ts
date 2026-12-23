import { LEVEL_W } from '../../../../../../../../../shared/data/constants';
import { overlaps } from '../../../../../../../../../shared/data/rules';
import type { Box, GameState, Input, Player } from '../../../../../../../../../shared/data/types';
import { grabLedge, holdsOn, mantle } from '../features/ledge/data/rules';

export function updateRun(player: Player, input: Input) {
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (player.hang && holdsOn(player, dir)) return;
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

export const stepX = (player: Player) => {
  player.x = Math.min(Math.max(0, player.x + player.vx), LEVEL_W - player.w);
};

export function collidePlayer(state: GameState, input: Input) {
  const player = state.player;
  if (player.climb) return;
  const solids = [
    ...state.platforms,
    state.shelf,
    ...state.cubes.filter(cube => !cube.held),
    ...(state.open ? [] : [state.gate]),
  ];
  for (const solid of solids)
    if (overlaps(player, solid)) player.x = player.vx > 0 ? solid.x - player.w : solid.x + solid.w;
  moveVertically(player, solids);
  if (player.hang) mantle(state, input);
  else grabLedge(state, (input.right ? 1 : 0) - (input.left ? 1 : 0));
}

export function settleBody(state: GameState) {
  const player = state.player;
  player.vx *= 0.85;
  stepX(player);
  player.vy += 0.5;
  moveVertically(player, [...state.platforms, state.shelf]);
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
