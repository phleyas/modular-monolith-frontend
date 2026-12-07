import { RegistryProvider } from '@effect/atom-react';
import { act, renderHook, waitFor } from '@testing-library/react';
import fc from 'fast-check';
import { ReactNode } from 'react';
import { getLocations, getSensors } from '../data/air-quality-data';
import { useAirQuality } from './air-quality-atoms';

vi.mock('../data/air-quality-data', () => ({ getLocations: vi.fn(), getSensors: vi.fn() }));

describe('useAirQuality', () => {
  it('loads locations, picks the first and loads its sensors', async () => {
    vi.mocked(getLocations).mockResolvedValue([{ id: 7 }, { id: 8 }]);
    vi.mocked(getSensors).mockResolvedValue([{ id: 1 }]);
    const { result } = renderHook(() => useAirQuality());
    await waitFor(() => expect(result.current.sensors).toEqual([{ id: 1 }]));
    expect(result.current.chosenLocationId).toBe(7);
    expect(getSensors).toHaveBeenCalledWith(7);
  });

  it('searches again only when city or country changed', async () => {
    vi.mocked(getLocations).mockClear().mockResolvedValue([]);
    const { result } = renderHook(() => useAirQuality());
    await waitFor(() => expect(result.current.loadingLocations).toBe(false));
    act(() => result.current.reload());
    expect(getLocations).not.toHaveBeenCalled();
    act(() => result.current.setCity('Berlin'));
    act(() => result.current.reload());
    await waitFor(() => expect(getLocations).toHaveBeenCalledWith('Berlin', 'Germany'));
  });
});

// A fresh registry per run, so keep-alive atoms do not leak between runs.
const wrapper = ({ children }: { children: ReactNode }) => <RegistryProvider>{children}</RegistryProvider>;
const render = () => renderHook(() => useAirQuality(), { wrapper });
const ids = fc.array(fc.integer({ min: 1, max: 5 }), { minLength: 1, maxLength: 4 });

describe('useAirQuality (properties)', () => {
  beforeEach(() => vi.mocked(getSensors).mockReset());

  it('chooses the first loaded location', async () => {
    await fc.assert(
      fc.asyncProperty(ids, async loaded => {
        vi.mocked(getLocations).mockResolvedValue(loaded.map(id => ({ id })));
        vi.mocked(getSensors).mockResolvedValue([]);
        const { result, unmount } = render();
        await waitFor(() => expect(result.current.chosenLocationId).toBe(loaded[0]));
        unmount();
      }),
      { numRuns: 20 }
    );
  });

  it('loads the sensors of each chosen location once', async () => {
    await fc.assert(
      fc.asyncProperty(ids, async picks => {
        const all = [1, 2, 3, 4, 5];
        vi.mocked(getLocations).mockResolvedValue(all.map(id => ({ id })));
        vi.mocked(getSensors)
          .mockClear()
          .mockImplementation(async id => [{ id }]);
        const { result, unmount } = render();
        await waitFor(() => expect(result.current.chosenLocationId).toBe(1));
        for (const id of picks) {
          act(() => result.current.chooseLocation(id));
          await waitFor(() => expect(result.current.sensors).toEqual([{ id }]));
        }
        const expected = new Set([1, ...picks]);
        expect(vi.mocked(getSensors)).toHaveBeenCalledTimes(expected.size);
        unmount();
      }),
      { numRuns: 20 }
    );
  });

  it('retries sensors after a failed load', async () => {
    vi.mocked(getLocations).mockResolvedValue([{ id: 1 }, { id: 2 }]);
    vi.mocked(getSensors)
      .mockRejectedValueOnce(new Error('boom'))
      .mockImplementation(async id => [{ id }]);
    const { result } = render();
    await waitFor(() => expect(result.current.loadingSensors).toBe(false));
    expect(result.current.sensors).toEqual([]);
    act(() => result.current.chooseLocation(2));
    await waitFor(() => expect(result.current.sensors).toEqual([{ id: 2 }]));
    act(() => result.current.chooseLocation(1));
    await waitFor(() => expect(result.current.sensors).toEqual([{ id: 1 }]));
  });

  it('retries locations after a failed load', async () => {
    vi.mocked(getLocations)
      .mockReset()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue([{ id: 3 }]);
    const { result } = render();
    await waitFor(() => expect(result.current.loadingLocations).toBe(false));
    expect(result.current.locations).toEqual([]);
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.locations).toEqual([{ id: 3 }]));
  });
});
