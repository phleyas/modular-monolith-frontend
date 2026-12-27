import * as ecs from '../../data/world';

export const MAX_HEARTS = 3;

export function healthSystem(sim: ecs.Sim) {
  const owned = ecs.begin(sim);
  for (const entity of sim.queries.healths) {
    const health = ecs.health(sim.state, entity);
    if (health.hurt > 0) health.hurt--;
  }
  ecs.end(sim, owned);
}
