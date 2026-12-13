import { createSignal, onSettled } from 'solid-js';

const query = () => window.matchMedia('(prefers-color-scheme: dark)');

/** Tracks the OS colour scheme, which is what Tailwind's `dark:` variant follows here. */
export function usePrefersDark(): () => boolean {
  const [dark, setDark] = createSignal(query().matches);
  onSettled(() => {
    const media = query();
    const onChange = () => setDark(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  });
  return dark;
}
