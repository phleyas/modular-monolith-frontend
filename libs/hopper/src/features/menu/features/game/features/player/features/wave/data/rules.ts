import { setWave, WAVE_FRAMES, waveOf } from '../../../../../../../../../shared/data/rules';
import type { Input, Player } from '../../../../../../../../../shared/data/types';

// a wave starts on a press while standing still; any other input, or leaving the ground, ends it at once
export function updateWave(player: Player, input: Input) {
  const busy = input.left || input.right || input.jump || input.attack || input.grab;
  const frames = waveOf(player);
  if (busy || !player.ground || player.climb || player.hang) setWave(player, undefined);
  else if (frames !== undefined) {
    setWave(player, frames + 1 < WAVE_FRAMES ? frames + 1 : undefined);
  } else if (input.wave) setWave(player, 0);
}
