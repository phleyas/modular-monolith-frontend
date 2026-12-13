import { createSignal, For, merge } from 'solid-js';

interface DropdownProps<T> {
  label?: string;
  disabled?: boolean;
  payload?: T[];
  onSelect: (item: T) => void;
  labelFn?: (item: T) => string;
}

const defaultLabel = (item: unknown) => (item as { label?: string })?.label ?? String(item);

export function Dropdown<T>(raw: Readonly<DropdownProps<T>>) {
  const props = merge({ label: '', disabled: false, payload: [] as T[], labelFn: defaultLabel }, raw);
  const [open, setOpen] = createSignal(false);
  const state = () =>
    props.disabled
      ? 'opacity-50 cursor-not-allowed'
      : 'hover:bg-gray-100 dark:hover:bg-gray-700 dark:hover:border-gray-600 focus:outline-none focus:ring-4 focus:ring-gray-100 dark:focus:ring-gray-700';

  return (
    <div class="relative block w-full">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        disabled={props.disabled}
        class={[
          state(),
          'text-gray-900 bg-white border w-full border-gray-300 font-medium rounded-lg text-sm px-5 py-2.5 dark:bg-gray-800 dark:text-white dark:border-gray-600',
        ]}>
        <div class="flex items-center justify-between">
          {props.label}
          <svg
            class="w-2.5 h-2.5 ms-2"
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 10 6">
            <path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m1 1 4 4 4-4" />
          </svg>
        </div>
      </button>

      <div
        class={[
          { hidden: !open() },
          'absolute left-0 right-0 top-full mt-1 z-50 max-h-60 overflow-y-auto bg-white divide-y divide-gray-100 rounded-lg shadow-lg border border-gray-200 w-full dark:bg-gray-700 dark:border-gray-600',
        ]}>
        <ul class="py-2 text-sm text-gray-700 dark:text-gray-200">
          <For each={props.payload}>
            {item => (
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    props.onSelect(item);
                  }}
                  class="w-full block text-left px-4 py-2 hover:bg-gray-100 dark:hover:bg-gray-600 dark:hover:text-white">
                  {props.labelFn(item)}
                </button>
              </li>
            )}
          </For>
        </ul>
      </div>
    </div>
  );
}
