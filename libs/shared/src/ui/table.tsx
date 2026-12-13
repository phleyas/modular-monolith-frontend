import { For, merge, Show } from 'solid-js';
import type { JSX } from '@solidjs/web';

interface TableProps<T extends object> {
  data: T[];
  header?: JSX.Element;
  renderRow?: (item: T) => JSX.Element;
  /** Makes the table scroll within `maxHeight` and fires when scrolled within `threshold` px of the end. */
  onNearEnd?: () => void;
  maxHeight?: string;
  threshold?: number;
}

export function Table<T extends object>(raw: Readonly<TableProps<T>>) {
  const props = merge({ maxHeight: '70vh', threshold: 100 }, raw);
  const scrollStyle = () =>
    props.onNearEnd
      ? { 'max-height': props.maxHeight, height: props.maxHeight, 'overflow-y': 'auto' as const, display: 'block' }
      : {};

  return (
    <div class="relative overflow-x-auto shadow-md sm:rounded-lg">
      <table
        style={scrollStyle()}
        onScroll={e => {
          const el = e.currentTarget;
          if (el.scrollHeight - el.scrollTop - el.clientHeight < props.threshold) props.onNearEnd?.();
        }}
        class="w-full text-sm text-left rtl:text-right text-gray-500 dark:text-gray-400">
        <thead class="text-xs sticky top-0 text-gray-700 uppercase bg-gray-50 dark:bg-gray-700 dark:text-gray-400">
          <tr>
            <Show when={props.data.length > 0}>
              {props.header ?? (
                <For each={Object.keys(props.data[0])}>
                  {key => (
                    <th scope="col" class="px-6 py-3">
                      {key}
                    </th>
                  )}
                </For>
              )}
            </Show>
          </tr>
        </thead>
        <tbody>
          <For each={props.data}>
            {item => (
              <tr class="bg-white border-b dark:bg-gray-800 dark:border-gray-700 border-gray-200 hover:bg-gray-50 dark:hover:bg-gray-600">
                {props.renderRow ? (
                  props.renderRow(item)
                ) : (
                  <For each={Object.values(item)}>{value => <td class="px-6 py-4">{String(value)}</td>}</For>
                )}
              </tr>
            )}
          </For>
        </tbody>
      </table>
    </div>
  );
}
