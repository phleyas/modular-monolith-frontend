import { Effect, Option } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { BUILTIN_LEVELS } from '../data/builtin-levels';
import { LevelDef } from '../data/types';
import { slotKey, storage } from './save';

const PREFIX = 'hopper:level:';
const SEEDED = 'hopper:seeded';
const REPLACES: Record<string, string[]> = {
  'builtin-sky-tower-4': ['builtin-sky-tower', 'builtin-sky-tower-2', 'builtin-sky-tower-3'],
  'builtin-slime-gauntlet-3': ['builtin-slime-gauntlet', 'builtin-slime-gauntlet-2'],
};
const FIRST_SEED = ['builtin-first-steps', 'builtin-sky-tower', 'builtin-slime-gauntlet'];

const store = Effect.map(KeyValueStore.KeyValueStore, kv => ({
  kv,
  levels: KeyValueStore.toSchemaStore(kv, LevelDef),
}));

const run = <A>(e: Effect.Effect<A, unknown, KeyValueStore.KeyValueStore>) =>
  Effect.runPromise(e.pipe(Effect.provide(storage)));

const readSeeded = (raw: string): string[] => (raw === '1' ? FIRST_SEED : JSON.parse(raw));

export const listLevels = () =>
  run(
    Effect.gen(function* () {
      const { kv, levels } = yield* store;
      const raw = yield* kv.get(SEEDED);
      const seeded: string[] = raw === undefined ? [] : readSeeded(raw);
      const fresh = BUILTIN_LEVELS.filter(l => !seeded.includes(l.id));
      if (fresh.length) {
        yield* Effect.forEach(fresh, l =>
          Effect.gen(function* () {
            yield* levels.set(PREFIX + l.id, l);
            for (const old of REPLACES[l.id] ?? [])
              yield* Effect.forEach([PREFIX + old, slotKey(old)], k => kv.remove(k));
          })
        );
        yield* kv.set(SEEDED, JSON.stringify([...seeded, ...fresh.map(l => l.id)]));
      }
      const keys = (yield* kv.keys).filter(k => k.startsWith(PREFIX));
      const found = yield* Effect.forEach(keys, k =>
        levels.get(k).pipe(Effect.catch(() => Effect.succeed(Option.none())))
      );
      return found.flatMap(o => (Option.isSome(o) ? [o.value] : [])).sort((a, b) => a.name.localeCompare(b.name));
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
