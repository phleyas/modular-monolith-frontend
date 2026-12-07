import { act, renderHook } from '@testing-library/react';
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

    const { result } = renderHook(() => usePrefersDark());
    expect(result.current).toBe(false);

    act(() => {
      matches = true;
      listeners.forEach(cb => cb());
    });
    expect(result.current).toBe(true);

    vi.unstubAllGlobals();
  });
});
