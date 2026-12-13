import { AvatarPlaceholder, LoadingSpinner, Table } from '@frontend/shared';
import { useAtom } from '@effect/atom-solid';
import { Option } from 'effect';
import * as AsyncResult from 'effect/reactivity/AsyncResult';
import { createMemo, createSignal, For, Show } from 'solid-js';
import { GithubRepository } from '../data/github-api-response';
import { repositoriesAtom } from '../data/repositories-atom';
import { RepositoriesDetailsDialog } from './repositories-details-dialog';

const HEADERS = ['Name', 'Description', 'Stars', 'Open issues', 'Created at', 'Updated at'];

export function RepositoriesTable() {
  const [result, load] = useAtom(() => repositoriesAtom);
  // A failed page load keeps the items loaded so far.
  const repositories = createMemo(() =>
    Option.match(AsyncResult.value(result()), { onNone: () => [] as GithubRepository[], onSome: v => v.items })
  );
  const isLoading = () => result().waiting;
  const [selected, setSelected] = createSignal<GithubRepository>();

  const onNearEnd = debounce(() => load(), 300);

  return (
    <>
      <Table
        data={repositories()}
        onNearEnd={onNearEnd}
        header={
          <>
            <For each={HEADERS}>
              {h => (
                <th scope="col" class="px-6 py-3">
                  {h}
                </th>
              )}
            </For>
          </>
        }
        renderRow={row => (
          <>
            <td class="flex items-center px-6 py-4 text-gray-900 whitespace-nowrap dark:text-white">
              <Show when={row.owner.avatar_url} fallback={<AvatarPlaceholder />}>
                <img class="w-10 h-10 rounded-full" src={row.owner.avatar_url} height={10} width={10} alt="avatar" />
              </Show>
              <div class="ps-3">
                <button onClick={() => setSelected(row)} class="text-base font-semibold">
                  {row.name}
                </button>
                <div class="font-normal text-gray-500">{row.owner.login}</div>
              </div>
            </td>
            <td class="px-6 py-4">{row.description}</td>
            <td class="px-6 py-4">{row.stargazers_count}</td>
            <td class="px-6 py-4">{row.open_issues_count}</td>
            <td class="px-6 py-4">{row.created_at}</td>
            <td class="px-6 py-4">{row.updated_at}</td>
          </>
        )}
      />

      <Show when={isLoading()}>
        <LoadingSpinner />
      </Show>
      <Show when={selected()}>
        {sel => <RepositoriesDetailsDialog data={sel()} onClose={() => setSelected(undefined)} />}
      </Show>
    </>
  );
}

function debounce(fn: () => void, ms: number): () => void {
  let timer: ReturnType<typeof setTimeout>;
  return () => {
    clearTimeout(timer);
    timer = setTimeout(fn, ms);
  };
}
