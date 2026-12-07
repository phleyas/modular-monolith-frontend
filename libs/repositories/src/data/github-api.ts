import { Context, Duration, Effect, Layer, Schedule, Schema } from 'effect';
import { GithubApiResponse, GithubApiResponseRaw } from './github-api-response';

const API_URL = 'https://api.github.com/search/repositories';

export class GithubApiError extends Schema.TaggedError<GithubApiError>()('GithubApiError', {
  cause: Schema.Defect(),
}) {}

export class GithubApi extends Context.Service<
  GithubApi,
  {
    /**
     * Fetches the most starred repositories created after the given date.
     * @param startDate Date string in YYYY-MM-DD format
     * @param page number starting from 1
     */
    readonly getMostStarredRepositories: (
      startDate: string,
      page: number
    ) => Effect.Effect<GithubApiResponse, GithubApiError>;
  }
>()('@app/GithubApi') {
  static readonly layer = Layer.succeed(GithubApi, {
    getMostStarredRepositories: Effect.fn('GithubApi.getMostStarredRepositories')(function* (
      startDate: string,
      page: number
    ) {
      const params = new URLSearchParams({
        q: `created:>${startDate}`,
        sort: 'stars',
        order: 'desc',
        per_page: '50',
        page: String(page),
      });
      const { total_count, incomplete_results, items } = yield* Effect.tryPromise(async signal => {
        const res = await fetch(`${API_URL}?${params}`, { signal });
        if (!res.ok) throw new Error(`GitHub API responded with ${res.status}`);
        return res.json();
      }).pipe(
        Effect.flatMap(Schema.decodeUnknownEffect(GithubApiResponseRaw)),
        Effect.timeout(Duration.seconds(10)),
        Effect.retry({ schedule: Schedule.exponential('200 millis'), times: 2 }),
        Effect.mapError(cause => new GithubApiError({ cause }))
      );

      return {
        total_count,
        incomplete_results,
        items: items.map(item => ({
          ...item,
          created_at: new Date(item.created_at).toLocaleDateString(),
          updated_at: new Date(item.updated_at).toLocaleDateString(),
        })),
      };
    }),
  });
}
