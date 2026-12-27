import { WAVE_FRAMES } from '../../../../shared/level/rules';
import type { Input } from '../../../../shared/level/types';
import * as ecs from '../../data/world';

export function waveSystem(sim: ecs.Sim) {
  const input = sim.input;
  if (!input) return;
  const owned = ecs.begin(sim);
  for (const hero of sim.queries.walkers) updateWave(sim, hero, input);
  ecs.end(sim, owned);
}

export function updateWave(sim: ecs.Sim, hero: ecs.Entity, input: Input) {
  const busy = input.left || input.right || input.jump || input.attack || input.grab;
  const wave = ecs.wave(sim.state, hero);
  const frames = wave?.frames;
  if (busy || !ecs.grounded(sim.state, hero).on || ecs.climb(sim.state, hero) || ecs.hang(sim.state, hero).frames) {
    if (wave) ecs.removeComponent(sim, hero, 'wave');
  } else if (frames !== undefined && wave) {
    if (frames + 1 < WAVE_FRAMES) wave.frames = frames + 1;
    else ecs.removeComponent(sim, hero, 'wave');
  } else if (input.wave) ecs.addComponent(sim, hero, 'wave', { frames: 0 });
}
