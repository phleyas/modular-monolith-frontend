import type { Platform } from '../../../../../../../shared/data/types';
import { drawPlatform } from '../../../../../../../shared/ui/platform';

export function drawPlatforms(ctx: CanvasRenderingContext2D, platforms: Platform[], time: number) {
  for (const platform of platforms) drawPlatform(ctx, platform, time);
}
