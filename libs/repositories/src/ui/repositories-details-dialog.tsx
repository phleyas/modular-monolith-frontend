import { AvatarPlaceholder } from '@frontend/shared';
import { For, onSettled, Show } from 'solid-js';
import { GithubRepository } from '../data/github-api-response';

const FIELDS: [string, (r: GithubRepository) => string | number | null, string?][] = [
  ['Owner', r => r.owner.login],
  ['Repository Name', r => r.name],
  ['Stargazers', r => r.stargazers_count],
  ['Open issues', r => r.open_issues_count],
  ['Updated at', r => r.updated_at],
  ['Created at', r => r.created_at],
  ['Description', r => r.description, 'col-span-2'],
];

export function RepositoriesDetailsDialog(props: Readonly<{ data: GithubRepository; onClose: () => void }>) {
  onSettled(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && props.onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  return (
    <dialog
      open
      aria-modal="true"
      aria-label="Repository Details"
      class="fixed inset-0 z-50 m-0 p-0 w-full h-full max-w-none max-h-none flex items-center justify-center bg-transparent">
      <button
        type="button"
        tabindex={-1}
        aria-label="Close dialog"
        class="absolute inset-0 bg-gray-900/50 cursor-default"
        onClick={() => props.onClose()}
      />
      <div class="relative p-4 w-full max-w-2xl max-h-full">
        <div class="relative bg-white rounded-lg shadow-sm dark:bg-gray-700">
          <div class="flex items-center justify-between p-4 md:p-5 border-b rounded-t dark:border-gray-600 border-gray-200">
            <h3 class="text-xl font-semibold text-gray-900 dark:text-white">Repository Details</h3>
            <button
              type="button"
              class="text-gray-400 bg-transparent hover:bg-gray-200 hover:text-gray-900 rounded-lg text-sm w-8 h-8 ms-auto inline-flex justify-center items-center dark:hover:bg-gray-600 dark:hover:text-white"
              onClick={() => props.onClose()}>
              <svg
                class="w-3 h-3"
                aria-hidden="true"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 14 14">
                <path
                  stroke="currentColor"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="m1 1 6 6m0 0 6 6M7 7l6-6M7 7l-6 6"
                />
              </svg>
              <span class="sr-only">Close modal</span>
            </button>
          </div>
          <div class="p-4 md:p-5 space-y-4">
            <Show when={props.data.owner.avatar_url} fallback={<AvatarPlaceholder />}>
              <img class="w-10 h-10 rounded-full" src={props.data.owner.avatar_url} height={10} width={10} alt="avatar" />
            </Show>
            <dl class="grid grid-cols-2 gap-x-8 max-w-md text-gray-900 divide-y divide-gray-200 dark:text-white dark:divide-gray-700">
              <For each={FIELDS}>
                {([label, get, extra]) => (
                  <div class={['flex flex-col pt-3', extra]}>
                    <dt class="mb-1 text-gray-500 dark:text-gray-400">{label}</dt>
                    <dd class="text-md font-semibold">{get(props.data)}</dd>
                  </div>
                )}
              </For>
            </dl>
          </div>
          <div class="flex justify-center items-center p-4 md:p-5 border-t border-gray-200 rounded-b dark:border-gray-600">
            <button
              onClick={() => props.onClose()}
              type="button"
              class="py-2.5 px-5 text-sm font-medium text-gray-900 focus:outline-none bg-white rounded-lg border border-gray-200 hover:bg-gray-100 hover:text-blue-700 focus:z-10 focus:ring-4 focus:ring-gray-100 dark:focus:ring-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:border-gray-600 dark:hover:text-white dark:hover:bg-gray-700">
              Close
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
