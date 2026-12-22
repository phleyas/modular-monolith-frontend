import { Effect, Layer } from 'effect';
import { KeyValueStore } from 'effect/persistence';

const STORE = 'kv';

const fail = (method: string, key?: string) => (cause: unknown) =>
  new KeyValueStore.KeyValueStoreError({ message: `IndexedDB ${method} failed`, method, key, cause });

const request = <T>(r: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

const open = (name: string) =>
  Effect.acquireRelease(
    Effect.tryPromise({
      try: () => {
        const req = indexedDB.open(name, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        return request(req);
      },
      catch: fail('open'),
    }),
    db => Effect.sync(() => db.close())
  );

// Strings keyed by string in one object store; the schema store on top stores JSON.
export const layerIndexedDb = (name: string) =>
  Layer.effect(
    KeyValueStore.KeyValueStore,
    Effect.gen(function* () {
      const db = yield* open(name);
      const run = <T>(
        method: string,
        mode: IDBTransactionMode,
        f: (s: IDBObjectStore) => IDBRequest<T>,
        key?: string
      ) =>
        Effect.tryPromise({
          try: () => request(f(db.transaction(STORE, mode).objectStore(STORE))),
          catch: fail(method, key),
        });
      return KeyValueStore.makeStringOnly({
        get: key =>
          run<unknown>('get', 'readonly', s => s.get(key), key).pipe(Effect.map(v => v as string | undefined)),
        set: (key, value) => run('set', 'readwrite', s => s.put(value, key), key).pipe(Effect.asVoid),
        remove: key => run('remove', 'readwrite', s => s.delete(key), key).pipe(Effect.asVoid),
        clear: run('clear', 'readwrite', s => s.clear()).pipe(Effect.asVoid),
        size: run('size', 'readonly', s => s.count()),
        keys: run('keys', 'readonly', s => s.getAllKeys()).pipe(Effect.map(ks => ks.map(String))),
      });
    })
  );
