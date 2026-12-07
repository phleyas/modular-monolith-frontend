import { act, renderHook, waitFor } from '@testing-library/react';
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
