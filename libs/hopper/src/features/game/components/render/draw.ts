import type { Hero, Sim } from '../../data/world';
import { lerp } from '../../../../shared/level/rules';
import type { World } from './scenery/world';
import { viewOf } from './view';

export function draw(
  sim: Sim,
  world: World,
  time: number,
  shake = 0,
  alpha = 1,
  other?: { player: Hero; cooldown: number }
) {
  const state = sim.state;
  const view = viewOf(state);
  const cam = lerp(view.lastCam, view.cam, alpha);
  const camY = lerp(view.lastCamY, view.camY, alpha);
  const shakeX = Math.round((Math.random() - 0.5) * shake * 2);
  const shakeY = Math.round((Math.random() - 0.5) * shake * 2);
  world.render(state, cam - shakeX, camY - shakeY, time, view.enter, other);
}
