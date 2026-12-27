import { overlaps, overlapsAny } from '../../../../shared/level/rules';
import type { Box } from '../../../../shared/level/types';
import * as ecs from '../../data/world';
import { RECOVER, updateEnemy } from './brain';

const HURT_FRAMES = 90;
const LAUNCH = 10;
const DEATH_KNOCKBACK = 5;
export type Target = { player: ecs.Hero; cooldown: number };

function fall(sim: ecs.Sim, enemy: ecs.Entity, platforms: Box[]) {
  const body = ecs.body(sim.state, enemy);
  const velocity = ecs.velocity(sim.state, enemy);
  const bottom = body.y + body.h;
  velocity.vy += 0.5;
  body.y += velocity.vy;
  for (const platform of platforms)
    if (velocity.vy > 0 && bottom <= platform.y + 1 && overlaps(body, platform)) {
      body.y = platform.y - body.h;
      velocity.vy = 0;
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
const nearest = (enemy: Box, targets: { body: Box; cooldown: number }[]) =>
  targets.reduce(
    (best, target) =>
      Math.abs(centre(target.body) - centre(enemy)) < Math.abs(centre(best.body) - centre(enemy)) ? target : best,
    targets[0]
  );

function moveEnemy(
  sim: ecs.Sim,
  enemy: ecs.Entity,
  platforms: Box[],
  walls: Box[],
  targets: { body: Box; cooldown: number }[]
) {
  const body = ecs.body(sim.state, enemy);
  const brain = ecs.brain(sim.state, enemy);
  const x = body.x;
  const wasSupported = standsOn(body, platforms);
  const target = nearest(body, targets);
  updateEnemy(sim, enemy, target.body, target.cooldown <= 0);
  if (wasSupported && !standsOn(body, platforms)) {
    body.x = x;
    brain.dir = -brain.dir;
  }
  fall(sim, enemy, platforms);
  if (body.x < 0 || overlapsAny(body, walls)) brain.dir = -brain.dir;
}

function die(sim: ecs.Sim, hero: ecs.Entity, killer: ecs.Entity) {
  ecs.session(sim.state).status = 'dead';
  if (hero !== ecs.playerEntity(sim)) ecs.addComponent(sim, hero, 'dead', true);
  const heroBody = ecs.body(sim.state, hero);
  const killerBody = ecs.body(sim.state, killer);
  const side = killerBody.x + killerBody.w / 2 < heroBody.x + heroBody.w / 2 ? 1 : -1;
  ecs.facing(sim.state, hero).value = -side;
  const velocity = ecs.velocity(sim.state, hero);
  velocity.vx = side * DEATH_KNOCKBACK;
  velocity.vy = 0;
  for (const slime of sim.queries.enemies) {
    const brain = ecs.brain(sim.state, slime);
    brain.mode = 'patrol';
    brain.timer = 0;
    ecs.velocity(sim.state, slime).vx = 0;
  }
}

const targetsOf = (sim: ecs.Sim, others: Target[]) => [
  ...sim.queries.players.entities
    .filter(hero => ecs.health(sim.state, hero).hearts > 0 && !ecs.has(sim.state, hero, 'dead'))
    .map(hero => ({ body: ecs.body(sim.state, hero), cooldown: ecs.session(sim.state).cooldown })),
  ...others
    .filter(other => other.player.health.hearts > 0)
    .map(other => ({ body: other.player.body, cooldown: other.cooldown })),
];

function touchEnemy(sim: ecs.Sim, hero: ecs.Entity, enemy: ecs.Entity, falling: boolean) {
  const heroBody = ecs.body(sim.state, hero);
  const enemyBody = ecs.body(sim.state, enemy);
  if (!overlaps(heroBody, enemyBody)) return;
  const heroVelocity = ecs.velocity(sim.state, hero);
  if (falling && heroBody.y + heroBody.h - enemyBody.y < 16) {
    ecs.addComponent(sim, enemy, 'dead', true);
    heroVelocity.vy = -8;
    ecs.session(sim.state).score += 100;
    return;
  }
  const health = ecs.health(sim.state, hero);
  if (health.hurt > 0) return;
  health.hearts--;
  health.hurt = HURT_FRAMES;
  heroVelocity.vy = -6;
  ecs.hang(sim.state, hero).frames = 0;
  if (ecs.cling(sim.state, hero)) ecs.removeComponent(sim, hero, 'cling');
  if (ecs.climb(sim.state, hero)) ecs.removeComponent(sim, hero, 'climb');
  if (health.hearts <= 0) die(sim, hero, enemy);
}

export function enemySystem(sim: ecs.Sim, others: Target[] = []) {
  const owned = ecs.begin(sim);
  const platforms = ecs.platformBodies(sim);
  const targets = targetsOf(sim, others);
  const walls = ecs.wallBodies(sim);
  const heroes = sim.queries.players.entities;
  const falling = heroes.map(hero => ecs.velocity(sim.state, hero).vy > 0);
  for (const enemy of sim.queries.brains) {
    if (ecs.has(sim.state, enemy, 'dead')) continue;
    if (targets.length) moveEnemy(sim, enemy, platforms, walls, targets);
    for (let i = 0; i < heroes.length; i++) touchEnemy(sim, heroes[i], enemy, falling[i]);
  }
  ecs.end(sim, owned);
}

export function launch(sim: ecs.Sim, body: Box, exit: Box) {
  for (const enemy of sim.queries.enemies) {
    const enemyBody = ecs.body(sim.state, enemy);
    if (ecs.has(sim.state, enemy, 'dead') || enemyBody === body || !overlaps(enemyBody, exit)) continue;
    const dir = enemyBody.x + enemyBody.w / 2 < body.x + body.w / 2 ? -1 : 1;
    const x = dir > 0 ? Math.max(enemyBody.x, exit.x + exit.w + 2) : Math.min(enemyBody.x, exit.x - enemyBody.w - 2);
    enemyBody.x = x;
    const velocity = ecs.velocity(sim.state, enemy);
    velocity.vy = -LAUNCH;
    velocity.vx = dir * 3;
    const brain = ecs.brain(sim.state, enemy);
    brain.dir = dir;
    brain.mode = 'recover';
    brain.timer = RECOVER;
  }
}
