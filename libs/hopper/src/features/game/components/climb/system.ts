import { CLIMB_FRAMES } from '../../../../shared/level/rules';
import * as ecs from '../../data/world';

const ease = (progress: number) => {
  const clamped = Math.min(1, Math.max(0, progress));
  return clamped * clamped * (3 - 2 * clamped);
};

export function climbStep(sim: ecs.Sim, hero: ecs.Entity, climb: NonNullable<ReturnType<typeof ecs.climb>>) {
  const progress = ++climb.t / CLIMB_FRAMES;
  const body = ecs.body(sim.state, hero);
  body.y = climb.y0 + (climb.y - climb.y0) * ease(progress / 0.7);
  body.x = climb.x0 + (climb.x - climb.x0) * ease((progress - 0.55) / 0.45);
  if (progress >= 1) {
    ecs.hang(sim.state, hero).frames = 0;
    ecs.grounded(sim.state, hero).on = true;
    ecs.removeComponent(sim, hero, 'climb');
    sim.scratch.climbed.push(hero);
  }
  const velocity = ecs.velocity(sim.state, hero);
  velocity.vx = velocity.vy = 0;
}

export function climbSystem(sim: ecs.Sim) {
  const owned = ecs.begin(sim);
  sim.scratch.climbed.length = 0;
  for (const hero of sim.queries.walkers) {
    const climb = ecs.climb(sim.state, hero);
    if (climb) climbStep(sim, hero, climb);
  }
  ecs.end(sim, owned);
}
