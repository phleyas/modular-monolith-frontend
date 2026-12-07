import { Query } from '@effect/ui';
import { Effect, Option, Schema } from 'effect';
import { HttpClient, HttpClientResponse } from 'effect/http';

export const Repository = Schema.Struct({
  id: Schema.Number,
  name: Schema.String,
  description: Schema.NullOr(Schema.String),
  stargazers_count: Schema.Number,
  open_issues_count: Schema.Number,
  created_at: Schema.String,
  updated_at: Schema.String,
  owner: Schema.Struct({ login: Schema.String, avatar_url: Schema.String }),
});
export type Repository = typeof Repository.Type;

const SearchResponse = Schema.Struct({ items: Schema.Array(Repository) });

const lastYear = () => {
  const date = new Date();
  date.setDate(date.getDate() - 365);
  return date.toISOString().slice(0, 10);
};

export class TrendingRepositories extends Query.InfiniteService<TrendingRepositories>()('repositories/Trending', {
  page: Schema.Array(Repository),
  items: page => page,
  key: repo => String(repo.id),
  cursor: Schema.Number,
  next: (last, all) => (last.length === 0 ? Option.none() : Option.some(all.length + 1)),
  staleTime: '5 minutes',
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = (yield* HttpClient.HttpClient).pipe(HttpClient.filterStatusOk);
      const since = lastYear();
      return (_args, cursor) =>
        client
          .get('https://api.github.com/search/repositories', {
            urlParams: { q: `created:>${since}`, sort: 'stars', order: 'desc', per_page: 50, page: Option.getOrElse(cursor, () => 1) },
          })
          .pipe(
            Effect.flatMap(HttpClientResponse.schemaBodyJson(SearchResponse)),
            Effect.map(r => r.items),
            Effect.orDie
          );
    })
  );
}
