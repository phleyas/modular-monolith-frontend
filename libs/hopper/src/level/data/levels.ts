import { Effect, Option } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { BUILTIN_LEVELS } from './builtin-levels';
import { LevelDef } from '../../shared/data/types';
import { slotKey, storage } from '../../shared/data/storage';

const PREFIX = 'hopper:level:';
const SEEDED = 'hopper:seeded';
const REPLACES: Record<string, string[]> = {
  'builtin-sky-tower-4': ['builtin-sky-tower', 'builtin-sky-tower-2', 'builtin-sky-tower-3'],
  'builtin-slime-gauntlet-3': ['builtin-slime-gauntlet', 'builtin-slime-gauntlet-2'],
  'builtin-which-way-2': ['builtin-one-way', 'builtin-which-way'],
};
const FIRST_SEED = ['builtin-first-steps', 'builtin-sky-tower', 'builtin-slime-gauntlet'];

const store = Effect.map(KeyValueStore.KeyValueStore, kvStore => ({
  kv: kvStore,
  levels: KeyValueStore.toSchemaStore(kvStore, LevelDef),
}));

const run = <A>(effect: Effect.Effect<A, unknown, KeyValueStore.KeyValueStore>) =>
  Effect.runPromise(effect.pipe(Effect.provide(storage)));

const readSeeded = (raw: string): string[] => (raw === '1' ? FIRST_SEED : JSON.parse(raw));

export const listLevels = () =>
  run(
    Effect.gen(function* () {
      const { kv: kvStore, levels } = yield* store;
      const raw = yield* kvStore.get(SEEDED);
      const seeded: string[] = raw === undefined ? [] : readSeeded(raw);
      const fresh = BUILTIN_LEVELS.filter(level => !seeded.includes(level.id));
      if (fresh.length) {
        yield* Effect.forEach(fresh, level =>
          Effect.gen(function* () {
            yield* levels.set(PREFIX + level.id, level);
            for (const old of REPLACES[level.id] ?? [])
              yield* Effect.forEach([PREFIX + old, slotKey(old)], storageKey => kvStore.remove(storageKey));
          })
        );
        yield* kvStore.set(SEEDED, JSON.stringify([...seeded, ...fresh.map(level => level.id)]));
      }
      const keys = (yield* kvStore.keys).filter(storageKey => storageKey.startsWith(PREFIX));
      const found = yield* Effect.forEach(keys, storageKey =>
        levels.get(storageKey).pipe(Effect.catch(() => Effect.succeed(Option.none())))
      );
      return found
        .flatMap(maybeLevel => (Option.isSome(maybeLevel) ? [maybeLevel.value] : []))
        .sort((first, second) => first.name.localeCompare(second.name));
    })
  );

export const saveLevel = (def: LevelDef) =>
  run(
    Effect.gen(function* () {
      const { kv, levels } = yield* store;
      yield* levels.set(PREFIX + def.id, def);
      yield* kv.remove(slotKey(def.id));
    })
  );

export const deleteLevel = (id: string) =>
  run(
    Effect.gen(function* () {
      const { kv } = yield* store;
      yield* kv.remove(PREFIX + id);
      yield* kv.remove(slotKey(id));
    })
  );
