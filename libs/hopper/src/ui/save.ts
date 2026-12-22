import { Effect, Option } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { GameState } from '../data/types';
import { initialState } from '../data/game';
import { layerIndexedDb } from './indexed-db';

const KEY = 'hopper:save';

export const storage = layerIndexedDb('hopper');

const store = Effect.map(KeyValueStore.KeyValueStore, kv => KeyValueStore.toSchemaStore(kv, GameState));

export const resetGame = Effect.gen(function* () {
  yield* (yield* store).remove(KEY);
}).pipe(Effect.ignore, Effect.provide(storage));

// A missing, corrupt or outdated save falls back to a new game.
export const loadGame = Effect.gen(function* () {
  const saved = yield* (yield* store).get(KEY);
  return Option.getOrElse(saved, initialState);
}).pipe(
  Effect.withSpan('Hopper.loadGame'),
  Effect.catch(() => Effect.succeed(initialState()))
);

// Any state is kept, including a finished game, so a reload shows the game-over screen. Storage failures (full,
// private mode) are logged, not fatal.
export const saveGame = Effect.fn('Hopper.saveGame')(
  function* (s: GameState) {
    const kv = yield* store;
    yield* kv.set(KEY, s);
  },
  effect => effect.pipe(Effect.tapError(Effect.logError), Effect.ignore)
);
