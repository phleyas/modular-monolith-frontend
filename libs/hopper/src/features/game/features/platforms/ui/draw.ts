import { drawPlatform } from '../../../../../shared/ui/platform';
import type { Entity, GameState } from '../../../data/world';
import * as ecs from '../../../data/world';

export function drawPlatforms(ctx: CanvasRenderingContext2D, state: GameState, platforms: Entity[], time: number) {
  for (const platform of platforms)
    drawPlatform(ctx, { ...ecs.body(state, platform), kind: ecs.surface(state, platform).kind }, time);
}
