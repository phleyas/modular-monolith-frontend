import { useSyncExternalStore } from 'react';

const query = () => window.matchMedia('(prefers-color-scheme: dark)');

const subscribe = (onChange: () => void) => {
  const media = query();
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
};

/** Tracks the OS colour scheme, which is what Tailwind's `dark:` variant follows here. */
export function usePrefersDark(): boolean {
  return useSyncExternalStore(subscribe, () => query().matches);
}
