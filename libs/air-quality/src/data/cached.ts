const caches = new Map<string, Map<string, Promise<unknown>>>();

/** Memoizes a promise per key; failed requests are evicted so they can be retried. */
export function cached<T>(namespace: string, key: string, load: () => Promise<T>): Promise<T> {
  let cache = caches.get(namespace);
  if (!cache) {
    cache = new Map();
    caches.set(namespace, cache);
  }
  let hit = cache.get(key) as Promise<T> | undefined;
  if (!hit) {
    hit = load();
    cache.set(key, hit);
    hit.catch(() => cache.delete(key));
  }
  return hit;
}
