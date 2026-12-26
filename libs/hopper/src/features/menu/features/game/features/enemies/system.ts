import { overlaps, overlapsAny } from '../../../../../../shared/data/rules';
import type { Box, Enemy, Player } from '../../../../../../shared/data/types';
import * as ecs from '../../../../../../shared/ecs/world';
import { RECOVER, updateEnemy } from './enemy';

const HURT_FRAMES = 90;
const LAUNCH = 10;
const DEATH_KNOCKBACK = 5;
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

function moveEnemy(enemy: Enemy, platforms: Box[], walls: Box[], targets: Target[]) {
  const x = enemy.x;
  const wasSupported = standsOn(enemy, platforms);
  const target = nearest(enemy, targets);
  updateEnemy(enemy, target.player, target.cooldown <= 0);
  if (wasSupported && !standsOn(enemy, platforms)) {
    enemy.x = x;
    enemy.dir = -enemy.dir;
  }
  fall(enemy, platforms);
  if (enemy.x < 0 || overlapsAny(enemy, walls)) enemy.dir = -enemy.dir;
}

function die(sim: ecs.Sim, killer: Enemy) {
  const player = ecs.player(sim);
  sim.state.status = 'dead';
  const side = killer.x + killer.w / 2 < player.x + player.w / 2 ? 1 : -1;
  player.facing = -side;
  player.vx = side * DEATH_KNOCKBACK;
  player.vy = 0;
  for (const slime of ecs.enemies(sim)) Object.assign(slime, { mode: 'patrol', timer: 0, vx: 0 });
}

export function enemySystem(sim: ecs.Sim, others: Target[] = []) {
  const player = ecs.player(sim);
  const platforms = sim.lists.platforms;
  const targets = others.length
    ? [{ player, cooldown: sim.state.cooldown }, ...others.filter(other => other.player.hearts > 0)]
    : [{ player, cooldown: sim.state.cooldown }];
  if (player.hurt > 0) player.hurt--;
  const walls = sim.lists.walls;
  const falling = player.vy > 0;
  for (const enemy of sim.lists.enemies) {
    if (enemy.dead) continue;
    moveEnemy(enemy, platforms, walls, targets);
    if (!overlaps(player, enemy)) continue;
    if (falling && player.y + player.h - enemy.y < 16) {
      enemy.dead = true;
      player.vy = -8;
      sim.state.score += 100;
    } else if (player.hurt <= 0) {
      player.hearts--;
      player.hurt = HURT_FRAMES;
      player.vy = -6;
      player.hang = 0;
      player.cling = 0;
      player.climb = undefined;
      if (player.hearts <= 0) die(sim, enemy);
    }
  }
}

export function launch(sim: ecs.Sim, body: Box, exit: Box) {
  for (const enemy of sim.lists.enemies) {
    if (enemy.dead || enemy === body || !overlaps(enemy, exit)) continue;
    const dir = enemy.x + enemy.w / 2 < body.x + body.w / 2 ? -1 : 1;
    const x = dir > 0 ? Math.max(enemy.x, exit.x + exit.w + 2) : Math.min(enemy.x, exit.x - enemy.w - 2);
    Object.assign(enemy, { x, vy: -LAUNCH, vx: dir * 3, dir, mode: 'recover', timer: RECOVER });
  }
}
