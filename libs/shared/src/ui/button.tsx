import { controlState } from './control-state';

interface ButtonProps {
  label?: string;
  disabled?: boolean;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

export function Button({ label = 'Button', disabled = false, onClick }: Readonly<ButtonProps>) {
  const state = controlState(disabled);
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`${state} text-gray-900 bg-white border border-gray-300 font-medium rounded-lg text-sm px-5 py-2.5 mb-2 dark:bg-gray-800 dark:text-white dark:border-gray-600`}>
      {label}
    </button>
  );
}
