import { Effect, ManagedRuntime } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { layerIndexedDb } from './indexed-db';

export const storage = ManagedRuntime.make(layerIndexedDb('hopper'));
export const slotKey = (levelId: string) => `hopper:save:${levelId}`;
export const STORAGE_ERROR = 'Could not reach the level storage. Try reloading the page.';

export const runStored = <A>(
  effect: Effect.Effect<A, unknown, KeyValueStore.KeyValueStore>,
  onError: (message: string) => void
) =>
  storage.runPromise(
    effect.pipe(
      Effect.map(value => ({ ok: true as const, value })),
      Effect.tapError(Effect.logError),
      Effect.catch(() =>
        Effect.sync(() => {
          onError(STORAGE_ERROR);
          return { ok: false as const };
        })
      )
    )
  );
