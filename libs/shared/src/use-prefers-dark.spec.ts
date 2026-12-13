import { flush } from 'solid-js';
import { renderHook } from '@solidjs/testing-library';
import { usePrefersDark } from './use-prefers-dark';

describe('usePrefersDark', () => {
  it('follows changes to the OS colour scheme', () => {
    let matches = false;
    const listeners = new Set<() => void>();
    vi.stubGlobal('matchMedia', () => ({
      get matches() {
        return matches;
      },
      addEventListener: (_: string, cb: () => void) => listeners.add(cb),
      removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
    }));

    const { result: dark } = renderHook(() => usePrefersDark());
    flush();
    expect(dark()).toBe(false);

    matches = true;
    listeners.forEach(cb => cb());
    flush();
    expect(dark()).toBe(true);

    vi.unstubAllGlobals();
  });
});
