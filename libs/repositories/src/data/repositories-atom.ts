import { Effect, Option, Stream } from 'effect';
import * as Atom from 'effect/reactivity/Atom';
import { GithubApi } from './github-api';

const runtime = Atom.runtime(GithubApi.layer);

const lastYearDate = (() => {
  const date = new Date();
  date.setDate(date.getDate() - 365);
  return date.toISOString().slice(0, 10);
})();

const PAGE_SIZE = 50;

// One stream chunk per GitHub page; writing to the atom pulls the next page and appends it.
export const repositoriesAtom = runtime.pull(
  Stream.paginate(1, page =>
    GithubApi.use(api => api.getMostStarredRepositories(lastYearDate, page)).pipe(
      Effect.map(
        ({ items }) => [items, items.length < PAGE_SIZE ? Option.none<number>() : Option.some(page + 1)] as const
      )
    )
  )
);
