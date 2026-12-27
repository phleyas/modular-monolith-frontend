import { Effect, Layer, ManagedRuntime } from 'effect';
import { ApiConfig } from './shared/storage/api-config';
import { layerIndexedDb } from './shared/storage/indexed-db';
import { LevelCatalog } from './shared/storage/level-catalog';
import { STORAGE_ERROR } from './shared/storage/storage';
import { HopperRelay } from './features/game/session/hopper-relay';
import { HopperSave } from './features/game/session/hopper-save';

const hopperLayer = Layer.mergeAll(ApiConfig.layer, HopperSave.layer, LevelCatalog.layer, HopperRelay.layer).pipe(
  Layer.provideMerge(layerIndexedDb('hopper'))
);

export const storage = ManagedRuntime.make(hopperLayer);

type HopperServices = ApiConfig | LevelCatalog | HopperSave | HopperRelay;

export const runStored = <A>(effect: Effect.Effect<A, unknown, HopperServices>, onError: (message: string) => void) =>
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
