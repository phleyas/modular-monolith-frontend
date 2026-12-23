import { overlaps } from '../../../../../../shared/data/rules';
import type { GameState } from '../../../../../../shared/data/types';

export function collect(state: GameState) {
  const player = state.player;
  for (const gem of state.coins)
    if (!gem.got && overlaps(player, gem)) {
      gem.got = true;
      state.score += 10;
    }
  if (!state.key.got && overlaps(player, state.key)) {
    state.key.got = true;
    state.score += 100;
  }
}
