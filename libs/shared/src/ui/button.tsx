import { merge } from 'solid-js';
import type { JSX } from '@solidjs/web';

interface ButtonProps {
  label?: string;
  disabled?: boolean;
  onClick?: JSX.EventHandler<HTMLButtonElement, MouseEvent>;
}

export function Button(raw: Readonly<ButtonProps>) {
  const props = merge({ label: 'Button', disabled: false }, raw);
  const state = () =>
    props.disabled
      ? 'opacity-50 cursor-not-allowed'
      : 'hover:bg-gray-100 dark:hover:bg-gray-700 dark:hover:border-gray-600 focus:outline-none focus:ring-4 focus:ring-gray-100 dark:focus:ring-gray-700';
  return (
    <button
      type="button"
      disabled={props.disabled}
      onClick={e => props.onClick?.(e)}
      class={[
        state(),
        'text-gray-900 bg-white border border-gray-300 font-medium rounded-lg text-sm px-5 py-2.5 mb-2 dark:bg-gray-800 dark:text-white dark:border-gray-600',
      ]}>
      {props.label}
    </button>
  );
}
