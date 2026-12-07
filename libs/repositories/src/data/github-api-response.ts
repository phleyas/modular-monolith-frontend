import { Schema } from 'effect';

export const RepositoryId = Schema.Number.pipe(Schema.brand('RepositoryId'));
export type RepositoryId = typeof RepositoryId.Type;

const Owner = Schema.Struct({
  login: Schema.String,
  avatar_url: Schema.String,
  html_url: Schema.String,
});

// Fields as GitHub sends them; dates are still ISO strings here.
export const GithubRepositoryRaw = Schema.Struct({
  id: RepositoryId,
  name: Schema.String,
  full_name: Schema.String,
  description: Schema.NullOr(Schema.String),
  stargazers_count: Schema.Number,
  open_issues_count: Schema.Number,
  updated_at: Schema.String,
  created_at: Schema.String,
  owner: Owner,
});

export const GithubApiResponseRaw = Schema.Struct({
  total_count: Schema.Number,
  incomplete_results: Schema.Boolean,
  items: Schema.Array(GithubRepositoryRaw),
});

// Display shape: dates are already localized.
export type GithubRepository = typeof GithubRepositoryRaw.Type;
export interface GithubApiResponse {
  total_count: number;
  incomplete_results: boolean;
  items: readonly GithubRepository[];
}
