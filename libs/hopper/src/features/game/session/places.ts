import * as ecs from '../data/world';
import type { GameState } from '../data/world';
import type { LevelDef } from '../../../shared/level/types';

// each random level is kept under its own key, so leaving through a pit or a shaft and coming back finds it as it was
export const placeKey = ({ realm, seed }: Pick<LevelDef, 'realm' | 'seed'>) => `hopper:place:${realm}:${seed}`;

const HERO = ['body', 'velocity', 'facing', 'grounded', 'hang', 'cling', 'climb', 'locomotion'] as const;

// the kept level with only the hero put where a fresh start of it would put them
export function arrive(kept: GameState, fresh: GameState): GameState {
  const [to, from] = [String(ecs.playerOf(kept)), String(ecs.playerOf(fresh))];
  for (const table of HERO) {
    const rows = kept.components[table] as Record<string, unknown>;
    const row = (fresh.components[table] as Record<string, unknown>)[from];
    if (row) rows[to] = structuredClone(row);
    else delete rows[to];
  }
  Object.assign(ecs.session(kept), { status: 'play' as const, travel: undefined });
  return kept;
}

// a cube the hero carries is let go of when they leave, so it is waiting in the level when they come back
export function letGo(state: GameState): GameState {
  for (const entity of ecs.cratesOf(state)) {
    const item = ecs.crate(state, entity);
    item.held = false;
    delete item.holder;
  }
  return state;
}
