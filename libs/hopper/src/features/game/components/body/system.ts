import { GROUND, LEVEL_H, LEVEL_W, topOf } from '../../../../shared/level/constants';
import { DROWN_DEPTH } from '../../../../shared/level/level';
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

const drowns = (sim: ecs.Sim, body: ecs.Body) =>
  body.y + body.h > GROUND + DROWN_DEPTH &&
  sim.queries.pits.entities.some(pit => {
    if (ecs.pit(sim.state, pit).kind !== 'water') return false;
    const water = ecs.body(sim.state, pit);
    return body.x + body.w > water.x && body.x < water.x + water.w;
  });

export function fallSystem(sim: ecs.Sim) {
  for (const hero of sim.queries.walkers) {
    const body = ecs.body(sim.state, hero);
    if (body.y > LEVEL_H + 60 || drowns(sim, body)) ecs.session(sim.state).status = 'dead';
  }
}

const voidUnder = (sim: ecs.Sim, body: ecs.Body) =>
  sim.queries.pits.entities
    .filter(pit => ecs.pit(sim.state, pit).kind === 'void')
    .map(pit => ecs.body(sim.state, pit))
    .find(hole => body.x + body.w > hole.x && body.x < hole.x + hole.w);

// random levels lead on: through a void pit down into a cave, out of a cave's top up into the open
export function travelSystem(sim: ecs.Sim) {
  const session = ecs.session(sim.state);
  if (!session.realm || session.status !== 'play') return;
  for (const hero of sim.queries.walkers) {
    const body = ecs.body(sim.state, hero);
    const hole = session.realm === 'open' && body.y > GROUND ? voidUnder(sim, body) : undefined;
    const up = session.realm === 'cave' && body.y + body.h <= topOf(session);
    if (!hole && !up) continue;
    session.status = 'travel';
    session.travel = { realm: hole ? 'cave' : 'open', x: Math.round(body.x), pitX: hole?.x };
    return;
  }
}
