import { Effect, Schema } from 'effect';
import fc from 'fast-check';
import { GithubApi } from './github-api';
import { GithubApiResponseRaw } from './github-api-response';

const owner = fc.record({ login: fc.string(), avatar_url: fc.string(), html_url: fc.string() });
const repo = fc.record({
  id: fc.integer({ min: 1 }),
  name: fc.string(),
  full_name: fc.string(),
  description: fc.option(fc.string(), { nil: null }),
  stargazers_count: fc.nat(),
  open_issues_count: fc.nat(),
  updated_at: fc.date({ noInvalidDate: true }).map(d => d.toISOString()),
  created_at: fc.date({ noInvalidDate: true }).map(d => d.toISOString()),
  owner,
});
const response = fc.record({
  total_count: fc.nat(),
  incomplete_results: fc.boolean(),
  items: fc.array(repo, { maxLength: 5 }),
});

describe('GithubApiResponseRaw (properties)', () => {
  const decode = Schema.decodeUnknownSync(GithubApiResponseRaw);

  it('accepts any well-formed response', () => {
    fc.assert(
      fc.property(response, r => {
        expect(decode(r).items).toHaveLength(r.items.length);
      })
    );
  });

  it('rejects a response with an item missing a required field', () => {
    const required = ['id', 'name', 'full_name', 'stargazers_count', 'open_issues_count', 'owner'] as const;
    fc.assert(
      fc.property(repo, fc.constantFrom(...required), (item, field) => {
        const broken = { ...item, [field]: undefined };
        expect(() => decode({ total_count: 1, incomplete_results: false, items: [broken] })).toThrow();
      })
    );
  });
});

describe('GithubApi (properties)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('fetches each distinct page once, however often it is requested', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.integer({ min: 1, max: 4 }), { minLength: 1, maxLength: 8 }), async pages => {
        const fetchMock = vi.fn().mockResolvedValue({
          ok: true,
          json: async () => ({ total_count: 0, incomplete_results: false, items: [] }),
        });
        vi.stubGlobal('fetch', fetchMock);
        await Effect.runPromise(
          Effect.forEach(pages, p => GithubApi.use(api => api.getMostStarredRepositories('2024-01-01', p)), {
            concurrency: 'unbounded',
          }).pipe(Effect.provide(GithubApi.layer))
        );
        expect(fetchMock).toHaveBeenCalledTimes(new Set(pages).size);
      })
    );
  });

  it('formats dates and keeps the repositories of a page', async () => {
    await fc.assert(
      fc.asyncProperty(response, async r => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => r }));
        const out = await Effect.runPromise(
          GithubApi.use(api => api.getMostStarredRepositories('2024-01-01', 1)).pipe(Effect.provide(GithubApi.layer))
        );
        expect(out.items.map(i => i.id)).toEqual(r.items.map(i => i.id));
        out.items.forEach((item, n) =>
          expect(item.created_at).toBe(new Date(r.items[n].created_at).toLocaleDateString())
        );
      })
    );
  });
});
