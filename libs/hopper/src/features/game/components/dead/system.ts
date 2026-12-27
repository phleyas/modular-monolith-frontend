import { overlaps } from '../../../../shared/level/rules';
import type { Box } from '../../../../shared/level/types';
import * as ecs from '../../data/world';
import { stepX } from '../body/system';

export function deadSystem(sim: ecs.Sim) {
  const owned = ecs.begin(sim);
  for (const hero of sim.queries.walkers) {
    const velocity = ecs.velocity(sim.state, hero);
    velocity.vx *= 0.85;
    stepX(sim, hero, ecs.session(sim.state).w);
    velocity.vy += 0.5;
    moveVertically(sim, hero, ecs.ledgeBodies(sim));
  }
  ecs.end(sim, owned);
}

export function deathSystem(sim: ecs.Sim) {
  deadSystem(sim);
}

function moveVertically(sim: ecs.Sim, hero: ecs.Entity, solids: Box[]) {
  const body = ecs.body(sim.state, hero);
  const velocity = ecs.velocity(sim.state, hero);
  body.y += velocity.vy;
  ecs.grounded(sim.state, hero).on = false;
  for (const solid of solids) {
    if (!overlaps(body, solid)) continue;
    if (velocity.vy > 0) {
      body.y = solid.y - body.h;
      ecs.grounded(sim.state, hero).on = true;
    } else body.y = solid.y + solid.h;
    velocity.vy = 0;
  }
}
