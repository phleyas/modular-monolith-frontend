import { overlaps, overlapsAny } from '../../../../../../shared/data/rules';
import type { Box, Enemy, GameState, Player } from '../../../../../../shared/data/types';
import { RECOVER, updateEnemy } from './enemy';

const HURT_FRAMES = 90;
const LAUNCH = 10;
const DEATH_KNOCKBACK = 5;
// someone else in the level: slimes go for whoever is nearest, but only this player's hits count here
export type Target = { player: Player; cooldown: number };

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

const centre = (box: Box) => box.x + box.w / 2;
const nearest = (enemy: Enemy, targets: Target[]) =>
  targets.reduce(
    (best, target) =>
      Math.abs(centre(target.player) - centre(enemy)) < Math.abs(centre(best.player) - centre(enemy)) ? target : best,
    targets[0]
  );

function moveEnemy(enemy: Enemy, state: GameState, walls: Box[], targets: Target[]) {
  const x = enemy.x;
  const wasSupported = standsOn(enemy, state.platforms);
  const target = nearest(enemy, targets);
  updateEnemy(enemy, target.player, target.cooldown <= 0);
  if (wasSupported && !standsOn(enemy, state.platforms)) {
    enemy.x = x;
    enemy.dir = -enemy.dir;
  }
  fall(enemy, state.platforms);
  if (enemy.x < 0 || overlapsAny(enemy, walls)) enemy.dir = -enemy.dir;
}

function die(state: GameState, killer: Enemy) {
  const player = state.player;
  state.status = 'dead';
  const side = killer.x + killer.w / 2 < player.x + player.w / 2 ? 1 : -1;
  player.facing = -side;
  player.vx = side * DEATH_KNOCKBACK;
  player.vy = 0;
  // the world stops updating once dead; leave slimes calm instead of frozen mid-strike, which the drawing keeps shaking
  for (const slime of state.enemies) Object.assign(slime, { mode: 'patrol', timer: 0, vx: 0 });
}

export function updateEnemies(state: GameState, others: Target[] = []) {
  const player = state.player;
  const targets = [{ player, cooldown: state.cooldown }, ...others.filter(other => other.player.hearts > 0)];
  if (player.hurt > 0) player.hurt--;
  const walls = state.platforms.slice(1);
  const falling = player.vy > 0;
  for (const enemy of state.enemies) {
    if (enemy.dead) continue;
    moveEnemy(enemy, state, walls, targets);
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
      if (player.hearts <= 0) die(state, enemy);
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
