import { WAVE_FRAMES, waving } from '../../../../../../../../../shared/data/rules';
import type { Input, Player } from '../../../../../../../../../shared/data/types';

// a wave starts on a press while standing still; any other input, or leaving the ground, ends it at once
export function updateWave(player: Player, input: Input) {
  const busy = input.left || input.right || input.jump || input.attack || input.grab;
  const frames = waving.get(player);
  if (busy || !player.ground || player.climb || player.hang) waving.delete(player);
  else if (frames !== undefined) {
    if (frames + 1 >= WAVE_FRAMES) waving.delete(player);
    else waving.set(player, frames + 1);
  } else if (input.wave) waving.set(player, 0);
}
