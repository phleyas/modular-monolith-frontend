import { overlaps, SWING } from '../../../../../../../../../shared/data/rules';
import type { Box, GameState, Player } from '../../../../../../../../../shared/data/types';

export const MAX_HEARTS = 3;

const swordBox = (player: Player): Box => ({
  x: player.facing > 0 ? player.x + player.w : player.x - 34,
  y: player.y + 6,
  w: 34,
  h: 14,
});

export function swingSword(state: GameState, attack: boolean) {
  state.cooldown--;
  if (attack && state.cooldown <= 0) state.cooldown = SWING * 2;
  if (state.cooldown <= SWING) return;
  const blade = swordBox(state.player);
  for (const enemy of state.enemies)
    if (!enemy.dead && overlaps(blade, enemy)) {
      enemy.dead = true;
      state.score += 50;
    }
}
