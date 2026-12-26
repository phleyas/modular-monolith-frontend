import {
  isHopping,
  isKicking,
  overlaps,
  setSlide,
  startKick,
  startSlash,
  SWING,
} from '../../../../../../../../../shared/data/rules';
import type { Box, Player } from '../../../../../../../../../shared/data/types';
import * as ecs from '../../../../../../../../../shared/ecs/world';

export const MAX_HEARTS = 3;

const swordBox = (player: Player): Box => ({
  x: player.facing > 0 ? player.x + player.w : player.x - 34,
  y: player.y + 6,
  w: 34,
  h: 14,
});

const kickBox = (player: Player): Box => ({
  x: player.facing > 0 ? player.x + player.w : player.x - 22,
  y: player.y + player.h - 30,
  w: 22,
  h: 20,
});

export const KICK_SPEED = 2;
export const KNOCK_SPEED = 6;
export const attackOf = (player: Player) => (player.ground && Math.abs(player.vx) < KICK_SPEED ? 'kick' : 'slash');

export function combatSystem(sim: ecs.Sim, attack: boolean) {
  sim.state.cooldown--;
  const player = ecs.player(sim);
  if (attack && sim.state.cooldown <= 0) {
    sim.state.cooldown = SWING * 2;
    if (attackOf(player) === 'kick') startKick(player);
    else startSlash(player);
  }
  if (sim.state.cooldown <= SWING) return;
  const blade = isKicking(player) ? kickBox(player) : swordBox(player);
  for (const enemy of sim.lists.enemies)
    if (!enemy.dead && overlaps(blade, enemy)) {
      enemy.dead = true;
      sim.state.score += 50;
    }
  for (const cube of sim.lists.cubes)
    if (!cube.held && !isHopping(cube) && overlaps(blade, cube)) setSlide(cube, player.facing * KNOCK_SPEED);
}
