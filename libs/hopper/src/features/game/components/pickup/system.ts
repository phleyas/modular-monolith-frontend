import { overlaps } from '../../../../shared/level/rules';
import * as ecs from '../../data/world';

export function pickupSystem(sim: ecs.Sim) {
  const owned = ecs.begin(sim);
  for (const pickup of sim.queries.pickups) {
    if (ecs.pickup(sim.state, pickup).got) continue;
    for (const hero of sim.queries.walkers) {
      if (!overlaps(ecs.body(sim.state, hero), ecs.body(sim.state, pickup))) continue;
      ecs.pickup(sim.state, pickup).got = true;
      ecs.session(sim.state).score += ecs.has(sim.state, pickup, 'gem') ? 10 : 100;
      break;
    }
  }
  ecs.end(sim, owned);
}

export function gemSystem(sim: ecs.Sim) {
  pickupSystem(sim);
}

export function keySystem(sim: ecs.Sim) {
  pickupSystem(sim);
}
