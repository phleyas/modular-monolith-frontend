export const controlState = (disabled: boolean) =>
  disabled
    ? 'opacity-50 cursor-not-allowed'
    : 'hover:bg-gray-100 dark:hover:bg-gray-700 dark:hover:border-gray-600 focus:outline-none focus:ring-4 focus:ring-gray-100 dark:focus:ring-gray-700';
