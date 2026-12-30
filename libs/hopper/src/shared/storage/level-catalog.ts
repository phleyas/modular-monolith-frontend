import { Context, Effect, Layer, Option, Schema } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { BUILTIN_LEVELS } from '../level/builtin-levels';
import { LevelDef } from '../level/types';
import { slotKey } from './storage';

const PREFIX = 'hopper:level:';
const SEEDED = 'hopper:seeded';
const REPLACES: Record<string, string[]> = {
  'builtin-sky-tower-4': ['builtin-sky-tower', 'builtin-sky-tower-2', 'builtin-sky-tower-3'],
  'builtin-slime-gauntlet-3': ['builtin-slime-gauntlet', 'builtin-slime-gauntlet-2'],
  'builtin-which-way-2': ['builtin-one-way', 'builtin-which-way'],
};
const FIRST_SEED = ['builtin-first-steps', 'builtin-sky-tower', 'builtin-slime-gauntlet'];
const decodeSeeded = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Array(Schema.String)));

export const readSeeded = (raw: string | undefined): readonly string[] => {
  if (raw === undefined) return [];
  if (raw === '1') return FIRST_SEED;
  return Option.getOrElse(decodeSeeded(raw), () => BUILTIN_LEVELS.map(level => level.id));
};

export class LevelCatalog extends Context.Service<
  LevelCatalog,
  {
    readonly list: Effect.Effect<LevelDef[]>;
    readonly save: (def: LevelDef) => Effect.Effect<void>;
    readonly delete: (id: string) => Effect.Effect<void>;
  }
>()('@hopper/LevelCatalog') {
  static readonly layer = Layer.effect(
    LevelCatalog,
    Effect.gen(function* () {
      const kv = yield* KeyValueStore.KeyValueStore;
      const levels = KeyValueStore.toSchemaStore(kv, LevelDef);

      const list = Effect.fn('LevelCatalog.list')(
        function* () {
          const seeded = readSeeded(yield* kv.get(SEEDED));
          const fresh = BUILTIN_LEVELS.filter(level => !seeded.includes(level.id));
          if (fresh.length) {
            yield* Effect.forEach(fresh, level =>
              Effect.gen(function* () {
                yield* levels.set(PREFIX + level.id, level);
                for (const old of REPLACES[level.id] ?? [])
                  yield* Effect.forEach([PREFIX + old, slotKey(old)], storageKey => kv.remove(storageKey));
              })
            );
            yield* kv.set(SEEDED, JSON.stringify([...seeded, ...fresh.map(level => level.id)]));
          }
          const keys = (yield* kv.keys).filter(storageKey => storageKey.startsWith(PREFIX));
          const found = yield* Effect.forEach(keys, storageKey =>
            levels.get(storageKey).pipe(
              Effect.tapError(error => Effect.logWarning(`Skipping unreadable level ${storageKey}`, error)),
              Effect.orElseSucceed(() => Option.none())
            )
          );
          return found
            .flatMap(maybeLevel => (Option.isSome(maybeLevel) ? [maybeLevel.value] : []))
            .sort((first, second) => first.name.localeCompare(second.name));
        },
        effect =>
          effect.pipe(
            Effect.tapError(Effect.logError),
            Effect.orElseSucceed((): LevelDef[] => [])
          )
      )();

      const save = Effect.fn('LevelCatalog.save')(
        function* (def: LevelDef) {
          yield* levels.set(PREFIX + def.id, def);
          yield* kv.remove(slotKey(def.id));
        },
        effect => effect.pipe(Effect.tapError(Effect.logError), Effect.ignore)
      );

      const remove = Effect.fn('LevelCatalog.delete')(
        function* (id: string) {
          yield* kv.remove(PREFIX + id);
          yield* kv.remove(slotKey(id));
        },
        effect => effect.pipe(Effect.tapError(Effect.logError), Effect.ignore)
      );

      return LevelCatalog.of({ list, save, delete: remove });
    })
  );

  static readonly testLayer = LevelCatalog.layer.pipe(Layer.provide(KeyValueStore.layerMemory));
}
