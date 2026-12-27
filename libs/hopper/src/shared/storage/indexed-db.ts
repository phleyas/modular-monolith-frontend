import { Effect, Layer } from 'effect';
import { KeyValueStore } from 'effect/persistence';

const STORE = 'kv';

const fail = (method: string, key?: string) => (cause: unknown) =>
  new KeyValueStore.KeyValueStoreError({ message: `IndexedDB ${method} failed`, method, key, cause });

const request = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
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

export const layerIndexedDb = (name: string) =>
  Layer.effect(
    KeyValueStore.KeyValueStore,
    Effect.gen(function* () {
      const db = yield* open(name);
      const run = <T>(
        method: string,
        mode: IDBTransactionMode,
        operation: (store: IDBObjectStore) => IDBRequest<T>,
        key?: string
      ) =>
        Effect.tryPromise({
          try: () => request(operation(db.transaction(STORE, mode).objectStore(STORE))),
          catch: fail(method, key),
        });
      return KeyValueStore.makeStringOnly({
        get: key =>
          run<unknown>('get', 'readonly', store => store.get(key), key).pipe(
            Effect.map(value => value as string | undefined)
          ),
        set: (key, value) => run('set', 'readwrite', store => store.put(value, key), key).pipe(Effect.asVoid),
        remove: key => run('remove', 'readwrite', store => store.delete(key), key).pipe(Effect.asVoid),
        clear: run('clear', 'readwrite', store => store.clear()).pipe(Effect.asVoid),
        size: run('size', 'readonly', store => store.count()),
        keys: run('keys', 'readonly', store => store.getAllKeys()).pipe(
          Effect.map(storedKeys => storedKeys.map(String))
        ),
      });
    })
  );
