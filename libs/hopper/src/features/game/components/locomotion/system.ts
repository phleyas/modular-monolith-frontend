import type { Input } from '../../../../shared/level/types';
import * as ecs from '../../data/world';
import { holdsOn } from '../hang/system';
import { holdsWall } from '../cling/system';

// the ground the player covers while the sprint's enter animation plays (Sprint_Enter's travel at the hero's scale)
const ENTER_DISTANCE = 68;

const idle: Input = { left: false, right: false, jump: false, attack: false, grab: false, wave: false };

export function locomotionSystem(sim: ecs.Sim) {
  const input = sim.input;
  if (!input) return;
  const owned = ecs.begin(sim);
  for (const hero of sim.queries.walkers) updateRun(sim, hero, ecs.has(sim.state, hero, 'player') ? input : idle);
  ecs.end(sim, owned);
}

export function runSystem(sim: ecs.Sim) {
  locomotionSystem(sim);
}

export function updateRun(sim: ecs.Sim, hero: ecs.Entity, input: Input) {
  const hang = ecs.hang(sim.state, hero);
  const cling = ecs.cling(sim.state, hero);
  const grounded = ecs.grounded(sim.state, hero);
  const locomotion = ecs.locomotion(sim.state, hero);
  const velocity = ecs.velocity(sim.state, hero);
  const facing = ecs.facing(sim.state, hero);
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (hang.frames && holdsOn(sim, hero, dir)) return;
  if (cling?.frames && holdsWall(sim, hero, input)) return;
  if (dir) locomotion.run = Math.min(1, locomotion.run + Math.abs(velocity.vx) / ENTER_DISTANCE);
  else if (grounded.on) locomotion.run = 0;
  velocity.vx = dir * 3.5 * (0.3 + 0.7 * locomotion.run);
  if (velocity.vx) facing.value = Math.sign(velocity.vx);
  locomotion.walk += ((grounded.on && velocity.vx !== 0 ? 1 : 0) - locomotion.walk) * 0.2;
  if (input.jump && grounded.on) {
    velocity.vy = -11;
    grounded.on = false;
  }
  velocity.vy += 0.5;
}
