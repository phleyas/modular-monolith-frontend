import type { Entity, GameState } from './world';
import * as ecs from './world';

export const isPushing = (state: GameState, player: Entity) => ecs.has(state, player, 'push');
export const isKicking = (state: GameState, player: Entity) => ecs.has(state, player, 'kick');
export const slideOf = (state: GameState, cube: Entity) => ecs.crate(state, cube).slide ?? 0;
export function setSlide(state: GameState, cube: Entity, vx: number) {
  const crate = ecs.crate(state, cube);
  if (Math.abs(vx) < 0.1) delete crate.slide;
  else crate.slide = vx;
}
