import { AvatarPlaceholder } from '@frontend/shared';
import { useEffect } from 'react';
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

export function RepositoriesDetailsDialog({
  data,
  onClose,
}: Readonly<{ data: GithubRepository; onClose: () => void }>) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <dialog
      open
      aria-modal="true"
      aria-label="Repository Details"
      className="fixed inset-0 z-50 m-0 p-0 w-full h-full max-w-none max-h-none flex items-center justify-center bg-transparent">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close dialog"
        className="absolute inset-0 bg-gray-900/50 cursor-default"
        onClick={onClose}
      />
      <div className="relative p-4 w-full max-w-2xl max-h-full">
        <div className="relative bg-white rounded-lg shadow-sm dark:bg-gray-700">
          <div className="flex items-center justify-between p-4 md:p-5 border-b rounded-t dark:border-gray-600 border-gray-200">
            <h3 className="text-xl font-semibold text-gray-900 dark:text-white">Repository Details</h3>
            <button
              type="button"
              className="text-gray-400 bg-transparent hover:bg-gray-200 hover:text-gray-900 rounded-lg text-sm w-8 h-8 ms-auto inline-flex justify-center items-center dark:hover:bg-gray-600 dark:hover:text-white"
              onClick={onClose}>
              <svg
                className="w-3 h-3"
                aria-hidden="true"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 14 14">
                <path
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="m1 1 6 6m0 0 6 6M7 7l6-6M7 7l-6 6"
                />
              </svg>
              <span className="sr-only">Close modal</span>
            </button>
          </div>
          <div className="p-4 md:p-5 space-y-4">
            {data.owner.avatar_url ? (
              <img className="w-10 h-10 rounded-full" src={data.owner.avatar_url} height={10} width={10} alt="avatar" />
            ) : (
              <AvatarPlaceholder />
            )}
            <dl className="grid grid-cols-2 gap-x-8 max-w-md text-gray-900 divide-y divide-gray-200 dark:text-white dark:divide-gray-700">
              {FIELDS.map(([label, get, extra]) => (
                <div key={label} className={`flex flex-col pt-3 ${extra ?? ''}`}>
                  <dt className="mb-1 text-gray-500 dark:text-gray-400">{label}</dt>
                  <dd className="text-md font-semibold">{get(data)}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="flex justify-center items-center p-4 md:p-5 border-t border-gray-200 rounded-b dark:border-gray-600">
            <button
              onClick={onClose}
              type="button"
              className="py-2.5 px-5 text-sm font-medium text-gray-900 focus:outline-none bg-white rounded-lg border border-gray-200 hover:bg-gray-100 hover:text-blue-700 focus:z-10 focus:ring-4 focus:ring-gray-100 dark:focus:ring-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:border-gray-600 dark:hover:text-white dark:hover:bg-gray-700">
              Close
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
