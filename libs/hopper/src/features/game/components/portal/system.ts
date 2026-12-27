import { PORTAL_H, PORTAL_W } from '../../../../shared/level/level';
import { overlaps } from '../../../../shared/level/rules';
import * as ecs from '../../data/world';

const portalBox = { x: 0, y: 0, w: PORTAL_W, h: PORTAL_H };

export function portalSystem(sim: ecs.Sim) {
  const key = sim.queries.keys.entities[0];
  const portalAt = sim.queries.portals.entities[0];
  if (key === undefined || portalAt === undefined) return;
  const portalBody = ecs.body(sim.state, portalAt);
  portalBox.x = portalBody.x;
  portalBox.y = portalBody.y - PORTAL_H;
  for (const hero of sim.queries.walkers)
    if (
      ecs.pickup(sim.state, key).got &&
      ecs.grounded(sim.state, hero).on &&
      overlaps(ecs.body(sim.state, hero), portalBox)
    )
      ecs.session(sim.state).status = 'win';
}
