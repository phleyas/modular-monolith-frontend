import fc from 'fast-check';
import { cached } from './cached';

let namespace = 0;

describe('cached (properties)', () => {
  it('loads each key once and returns its value', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.string({ maxLength: 3 })), async keys => {
        const ns = `test-${namespace++}`;
        const load = vi.fn(async (key: string) => `value:${key}`);
        const results = await Promise.all(keys.map(key => cached(ns, key, () => load(key))));
        expect(results).toEqual(keys.map(key => `value:${key}`));
        expect(load).toHaveBeenCalledTimes(new Set(keys).size);
      })
    );
  });

  it('retries a key after its load failed', async () => {
    await fc.assert(
      fc.asyncProperty(fc.string(), async key => {
        const ns = `test-${namespace++}`;
        await expect(cached(ns, key, () => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
        await expect(cached(ns, key, async () => 'ok')).resolves.toBe('ok');
      })
    );
  });
});
