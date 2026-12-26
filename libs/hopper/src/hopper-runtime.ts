import { Effect, Layer, ManagedRuntime } from 'effect';
import { ApiConfig } from './shared/data/api-config';
import { layerIndexedDb } from './shared/data/indexed-db';
import { LevelCatalog } from './shared/data/level-catalog';
import { STORAGE_ERROR } from './shared/data/storage';
import { HopperRelay } from './features/menu/features/game/hopper-relay';
import { HopperSave } from './features/menu/features/game/hopper-save';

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
