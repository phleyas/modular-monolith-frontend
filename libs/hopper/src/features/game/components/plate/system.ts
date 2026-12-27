import { overlaps } from '../../../../shared/level/rules';
import * as ecs from '../../data/world';

export const platesPressed = (sim: ecs.Sim) => {
  const owned = ecs.begin(sim);
  const pressed = sim.queries.plates.entities.every(plate => {
    for (const crate of sim.queries.crates)
      if (!ecs.crate(sim.state, crate).held && overlaps(ecs.body(sim.state, crate), ecs.body(sim.state, plate)))
        return true;
    return false;
  });
  ecs.end(sim, owned);
  return pressed;
};

export function plateSystem(sim: ecs.Sim) {
  if (platesPressed(sim)) ecs.session(sim.state).open = true;
}

export function gateSystem(sim: ecs.Sim) {
  plateSystem(sim);
}
