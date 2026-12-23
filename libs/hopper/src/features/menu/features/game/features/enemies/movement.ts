import { overlaps, overlapsAny } from '../../../../../../shared/data/rules';
import type { Box, Enemy, GameState } from '../../../../../../shared/data/types';
import { RECOVER, updateEnemy } from './enemy';

const HURT_FRAMES = 90;
const LAUNCH = 10;

function fall(enemy: Enemy, platforms: Box[]) {
  const bottom = enemy.y + enemy.h;
  enemy.vy += 0.5;
  enemy.y += enemy.vy;
  for (const platform of platforms)
    if (enemy.vy > 0 && bottom <= platform.y + 1 && overlaps(enemy, platform)) {
      enemy.y = platform.y - enemy.h;
      enemy.vy = 0;
    }
}

const standsOn = (body: Box, platforms: Box[]) =>
  platforms.some(
    platform =>
      platform.y === body.y + body.h &&
      body.x + body.w / 2 >= platform.x &&
      body.x + body.w / 2 <= platform.x + platform.w
  );

function moveEnemy(enemy: Enemy, state: GameState, walls: Box[]) {
  const x = enemy.x;
  const wasSupported = standsOn(enemy, state.platforms);
  updateEnemy(enemy, state.player, state.cooldown <= 0);
  if (wasSupported && !standsOn(enemy, state.platforms)) {
    enemy.x = x;
    enemy.dir = -enemy.dir;
  }
  fall(enemy, state.platforms);
  if (enemy.x < 0 || overlapsAny(enemy, walls)) enemy.dir = -enemy.dir;
}

export function updateEnemies(state: GameState) {
  const player = state.player;
  if (player.hurt > 0) player.hurt--;
  const walls = state.platforms.slice(1);
  const falling = player.vy > 0;
  for (const enemy of state.enemies) {
    if (enemy.dead) continue;
    moveEnemy(enemy, state, walls);
    if (!overlaps(player, enemy)) continue;
    if (falling && player.y + player.h - enemy.y < 16) {
      enemy.dead = true;
      player.vy = -8;
      state.score += 100;
    } else if (player.hurt <= 0) {
      player.hearts--;
      player.hurt = HURT_FRAMES;
      player.vy = -6;
      player.hang = 0;
      player.climb = undefined;
      if (player.hearts <= 0) state.status = 'dead';
    }
  }
}

export function launch(state: GameState, body: Box, exit: Box) {
  for (const enemy of state.enemies) {
    if (enemy === body || enemy.dead || !overlaps(enemy, exit)) continue;
    const dir = enemy.x + enemy.w / 2 < body.x + body.w / 2 ? -1 : 1;
    const x = dir > 0 ? Math.max(enemy.x, exit.x + exit.w + 2) : Math.min(enemy.x, exit.x - enemy.w - 2);
    Object.assign(enemy, { x, vy: -LAUNCH, vx: dir * 3, dir, mode: 'recover', timer: RECOVER });
  }
}
