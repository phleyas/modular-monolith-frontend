import { overlaps } from '../../../../../../shared/data/rules';
import * as ecs from '../../../../../../shared/ecs/world';

export function pickupSystem(sim: ecs.Sim) {
  const player = ecs.player(sim);
  for (const gem of sim.lists.gems)
    if (!gem.got && overlaps(player, gem)) {
      gem.got = true;
      sim.state.score += 10;
    }
  const key = ecs.key(sim);
  if (key && !key.got && overlaps(player, key)) {
    key.got = true;
    sim.state.score += 100;
  }
}
