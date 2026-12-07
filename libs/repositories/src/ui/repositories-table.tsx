import { AvatarPlaceholder, LoadingSpinner, Table } from '@frontend/shared';
import { useAtom } from '@effect/atom-react';
import { Option } from 'effect';
import * as AsyncResult from 'effect/reactivity/AsyncResult';
import { useMemo, useState } from 'react';
import { GithubRepository } from '../data/github-api-response';
import { repositoriesAtom } from '../data/repositories-atom';
import { RepositoriesDetailsDialog } from './repositories-details-dialog';

const HEADERS = ['Name', 'Description', 'Stars', 'Open issues', 'Created at', 'Updated at'];

export function RepositoriesTable() {
  const [result, load] = useAtom(repositoriesAtom);
  // A failed page load keeps the items loaded so far.
  const repositories = Option.match(AsyncResult.value(result), { onNone: () => [], onSome: v => v.items });
  const isLoading = result.waiting;
  const [selected, setSelected] = useState<GithubRepository>();

  const onNearEnd = useMemo(() => debounce(() => load(), 300), [load]);

  return (
    <>
      <Table
        rowKey={row => row.id ?? ''}
        data={repositories}
        onNearEnd={onNearEnd}
        header={
          <>
            {HEADERS.map(h => (
              <th key={h} scope="col" className="px-6 py-3">
                {h}
              </th>
            ))}
          </>
        }
        renderRow={row => (
          <>
            <td className="flex items-center px-6 py-4 text-gray-900 whitespace-nowrap dark:text-white">
              {row.owner.avatar_url ? (
                <img
                  className="w-10 h-10 rounded-full"
                  src={row.owner.avatar_url}
                  height={10}
                  width={10}
                  alt="avatar"
                />
              ) : (
                <AvatarPlaceholder />
              )}
              <div className="ps-3">
                <button onClick={() => setSelected(row)} className="text-base font-semibold">
                  {row.name}
                </button>
                <div className="font-normal text-gray-500">{row.owner.login}</div>
              </div>
            </td>
            <td className="px-6 py-4">{row.description}</td>
            <td className="px-6 py-4">{row.stargazers_count}</td>
            <td className="px-6 py-4">{row.open_issues_count}</td>
            <td className="px-6 py-4">{row.created_at}</td>
            <td className="px-6 py-4">{row.updated_at}</td>
          </>
        )}
      />

      {isLoading && <LoadingSpinner />}
      {selected && <RepositoriesDetailsDialog data={selected} onClose={() => setSelected(undefined)} />}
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
