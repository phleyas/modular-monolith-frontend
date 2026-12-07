import { Component, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Avatar, Table, Spinner, td, type Column } from '@frontend/shared';
import { Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Repository, TrendingRepositories } from './github';

const Message = UiSchema.TaggedEnum({
  ReachedEnd: {},
  OpenedDetails: { repo: Repository },
  ClosedDetails: {},
});

const date = (iso: string) => new Date(iso).toLocaleDateString();

const columns: ReadonlyArray<Column<Repository, typeof Message.Type>> = [
  {
    header: 'Name',
    cell: (h, row) =>
      h.td.class('flex items-center px-6 py-4 text-gray-900 whitespace-nowrap dark:text-white').children(
        Avatar(h, row.owner.avatar_url),
        h.div.class('ps-3').children(
          h.button.attr('type', 'button').class('text-base font-semibold').on('click', Message.OpenedDetails({ repo: row })).children(row.name),
          h.div.class('font-normal text-gray-500').children(row.owner.login)
        )
      ),
  },
  { header: 'Description', cell: (h, r) => h.td.class(td).children(r.description ?? '') },
  { header: 'Stars', cell: (h, r) => h.td.class(td).children(String(r.stargazers_count)) },
  { header: 'Open issues', cell: (h, r) => h.td.class(td).children(String(r.open_issues_count)) },
  { header: 'Created at', cell: (h, r) => h.td.class(td).children(date(r.created_at)) },
  { header: 'Updated at', cell: (h, r) => h.td.class(td).children(date(r.updated_at)) },
];

const detail = (label: string, value: string, wide = false) => (h: Html.H<typeof Message.Type>) =>
  h.div.class('flex flex-col pt-3', wide && 'col-span-2').children(
    h.dt.class('mb-1 text-gray-500 dark:text-gray-400').children(label),
    h.dd.class('text-md font-semibold').children(value)
  );

export const RepositoriesTableNoDeps = Html.component({
  name: 'RepositoriesTable',
  model: Schema.Struct({ selected: Schema.NullOr(Repository) }),
  message: Message,
  queries: { repos: { query: TrendingRepositories, args: () => ({}) } },
}).make({
  init: () => ({ selected: null }),
  update: ($, message) =>
    Message.match(message, {
      // Only asks for a page while one is available, so rapid scrolling can't double-fetch.
      ReachedEnd: () =>
        AsyncResult.isSuccess($.queries.repos) && $.queries.repos.value.more._tag === 'Available'
          ? $.loadMore('repos')
          : $.model,
      OpenedDetails: ({ repo }) => $.evolve({ selected: repo }),
      ClosedDetails: () => $.evolve({ selected: null }),
    }),
  view: (h, model) => {
    const result = h.queries.repos;
    const items = AsyncResult.isSuccess(result) ? result.value.items : [];
    const loading = !AsyncResult.isSuccess(result) || result.value.more._tag === 'Loading';
    const repo = model.selected;
    return h.div(
      Table(h, columns, items, Message.ReachedEnd()),
      loading && Spinner(h),
      h.dialog
        .attr('aria-label', 'Repository Details')
        .class('p-0 w-full max-w-2xl rounded-lg backdrop:bg-gray-900/50 dark:bg-gray-700')
        .modal(repo !== null)
        .on('cancel', Message.ClosedDetails())
        .on('close', Message.ClosedDetails())
        .children(
          repo !== null &&
            h.div.class('p-4 md:p-5 space-y-4 text-gray-900 dark:text-white').children(
              h.h3.class('text-xl font-semibold').children('Repository Details'),
              Avatar(h, repo.owner.avatar_url),
              h.dl.class('grid grid-cols-2 gap-x-8 max-w-md divide-y divide-gray-200 dark:divide-gray-700').children(
                detail('Owner', repo.owner.login)(h),
                detail('Repository Name', repo.name)(h),
                detail('Stargazers', String(repo.stargazers_count))(h),
                detail('Open issues', String(repo.open_issues_count))(h),
                detail('Updated at', date(repo.updated_at))(h),
                detail('Created at', date(repo.created_at))(h),
                detail('Description', repo.description ?? '', true)(h)
              ),
              h.div.class('flex justify-center').children(
                h.button
                  .attr('type', 'button')
                  .class('py-2.5 px-5 text-sm font-medium text-gray-900 bg-white rounded-lg border border-gray-200 hover:bg-gray-100 dark:bg-gray-800 dark:text-gray-400 dark:border-gray-600')
                  .on('click', Message.ClosedDetails())
                  .children('Close')
              )
            )
        )
    );
  },
  head: () => [],
});

export const RepositoriesTable = RepositoriesTableNoDeps.pipe(Component.provide(TrendingRepositories.layer));
