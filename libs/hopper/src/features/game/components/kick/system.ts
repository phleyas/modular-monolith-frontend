import { overlaps, SWING } from '../../../../shared/level/rules';
import type { Box } from '../../../../shared/level/types';
import * as ecs from '../../data/world';

const swordBox = (sim: ecs.Sim, hero: ecs.Entity): Box => {
  const body = ecs.body(sim.state, hero);
  return {
    x: ecs.facing(sim.state, hero).value > 0 ? body.x + body.w : body.x - 34,
    y: body.y + 6,
    w: 34,
    h: 14,
  };
};

const kickBox = (sim: ecs.Sim, hero: ecs.Entity): Box => {
  const body = ecs.body(sim.state, hero);
  return {
    x: ecs.facing(sim.state, hero).value > 0 ? body.x + body.w : body.x - 22,
    y: body.y + body.h - 30,
    w: 22,
    h: 20,
  };
};

export const KICK_SPEED = 2;
export const KNOCK_SPEED = 6;
export const attackOf = (state: ecs.GameState, player: ecs.Entity) =>
  ecs.grounded(state, player).on && Math.abs(ecs.velocity(state, player).vx) < KICK_SPEED ? 'kick' : 'slash';
const heroAttack = (sim: ecs.Sim, hero: ecs.Entity) =>
  ecs.grounded(sim.state, hero).on && Math.abs(ecs.velocity(sim.state, hero).vx) < KICK_SPEED ? 'kick' : 'slash';

export function kickSystem(sim: ecs.Sim, attack: boolean) {
  const owned = ecs.begin(sim);
  ecs.session(sim.state).cooldown--;
  for (const hero of sim.queries.players) swing(sim, hero, attack);
  ecs.end(sim, owned);
}

export function combatSystem(sim: ecs.Sim, attack: boolean) {
  kickSystem(sim, attack);
}

function startAttack(sim: ecs.Sim, hero: ecs.Entity) {
  ecs.session(sim.state).cooldown = SWING * 2;
  if (heroAttack(sim, hero) === 'kick') {
    if (!ecs.has(sim.state, hero, 'kick')) ecs.addComponent(sim, hero, 'kick', true);
    return;
  }
  if (ecs.has(sim.state, hero, 'kick')) ecs.removeComponent(sim, hero, 'kick');
}

function hitWith(sim: ecs.Sim, hero: ecs.Entity) {
  const blade = ecs.has(sim.state, hero, 'kick') ? kickBox(sim, hero) : swordBox(sim, hero);
  for (const enemy of sim.queries.enemies) {
    if (ecs.has(sim.state, enemy, 'dead') || !overlaps(blade, ecs.body(sim.state, enemy))) continue;
    ecs.addComponent(sim, enemy, 'dead', true);
    ecs.session(sim.state).score += 50;
  }
  for (const crate of sim.queries.crates)
    if (
      !ecs.crate(sim.state, crate).held &&
      ecs.crate(sim.state, crate).hop === undefined &&
      overlaps(blade, ecs.body(sim.state, crate))
    )
      ecs.crate(sim.state, crate).slide = ecs.facing(sim.state, hero).value * KNOCK_SPEED;
}

function swing(sim: ecs.Sim, hero: ecs.Entity, attack: boolean) {
  if (attack && ecs.session(sim.state).cooldown <= 0) startAttack(sim, hero);
  if (ecs.session(sim.state).cooldown <= SWING) return;
  hitWith(sim, hero);
}
