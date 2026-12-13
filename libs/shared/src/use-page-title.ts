import { onSettled } from 'solid-js';

export function usePageTitle(title: string): void {
  onSettled(() => {
    document.title = title;
  });
}
