import type { Hero } from '../../data/world';
import * as ecs from '../../data/world';
import { draw } from './draw';
import { advanceView } from './view';

export { attachWorld } from './draw';

export type RenderFrame = {
  ctx: CanvasRenderingContext2D;
  time: number;
  shake?: number;
  alpha?: number;
  other?: { player: Hero; cooldown: number };
};

export function renderSystem(sim: ecs.Sim): boolean;
export function renderSystem(sim: ecs.Sim, frame: RenderFrame): void;
export function renderSystem(sim: ecs.Sim, frame?: RenderFrame) {
  const visible = sim.queries.renderables.entities;
  if (!visible.length) return frame ? undefined : false;
  if (!frame) return advanceView(sim.state);
  draw(sim, frame.ctx, frame.time, frame.shake ?? 0, frame.alpha ?? 1, frame.other);
  return undefined;
}
