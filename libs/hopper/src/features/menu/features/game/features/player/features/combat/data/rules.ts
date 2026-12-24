import {
  isHopping,
  isKicking,
  overlaps,
  setSlide,
  startKick,
  startSlash,
  SWING,
} from '../../../../../../../../../shared/data/rules';
import type { Box, GameState, Player } from '../../../../../../../../../shared/data/types';

export const MAX_HEARTS = 3;

const swordBox = (player: Player): Box => ({
  x: player.facing > 0 ? player.x + player.w : player.x - 34,
  y: player.y + 6,
  w: 34,
  h: 14,
});

// boot at hip height, about one leg length ahead of the hip
const kickBox = (player: Player): Box => ({
  x: player.facing > 0 ? player.x + player.w : player.x - 22,
  y: player.y + player.h - 30,
  w: 22,
  h: 20,
});

// standing or walking players kick; running or airborne ones slash
export const KICK_SPEED = 2;
// how fast a struck cube starts sliding away
export const KNOCK_SPEED = 6;
export const attackOf = (player: Player) => (player.ground && Math.abs(player.vx) < KICK_SPEED ? 'kick' : 'slash');

export function swingSword(state: GameState, attack: boolean) {
  state.cooldown--;
  const player = state.player;
  if (attack && state.cooldown <= 0) {
    state.cooldown = SWING * 2;
    if (attackOf(player) === 'kick') startKick(player);
    else startSlash(player);
  }
  if (state.cooldown <= SWING) return;
  const blade = isKicking(player) ? kickBox(player) : swordBox(player);
  for (const enemy of state.enemies)
    if (!enemy.dead && overlaps(blade, enemy)) {
      enemy.dead = true;
      state.score += 50;
    }
  for (const cube of state.cubes)
    if (!cube.held && !isHopping(cube) && overlaps(blade, cube)) setSlide(cube, player.facing * KNOCK_SPEED);
}
