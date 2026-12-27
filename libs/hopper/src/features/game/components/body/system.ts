import { LEVEL_H, LEVEL_W } from '../../../../shared/level/constants';
import * as ecs from '../../data/world';

export function bodySystem(sim: ecs.Sim) {
  const owned = ecs.begin(sim);
  for (const hero of sim.queries.walkers) stepX(sim, hero, ecs.session(sim.state).w);
  ecs.end(sim, owned);
}

export function stepSystem(sim: ecs.Sim) {
  bodySystem(sim);
}

export const stepX = (sim: ecs.Sim, hero: ecs.Entity, levelW = LEVEL_W) => {
  const body = ecs.body(sim.state, hero);
  const velocity = ecs.velocity(sim.state, hero);
  body.x = Math.min(Math.max(0, body.x + velocity.vx), levelW - body.w);
};

export function fallSystem(sim: ecs.Sim) {
  for (const hero of sim.queries.walkers) {
    if (ecs.body(sim.state, hero).y > LEVEL_H + 60) ecs.session(sim.state).status = 'dead';
  }
}
