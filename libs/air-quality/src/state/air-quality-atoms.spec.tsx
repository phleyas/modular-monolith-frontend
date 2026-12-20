import { RegistryProvider } from '@effect/atom-react';
import { act, renderHook, waitFor } from '@testing-library/react';
import fc from 'fast-check';
import { ReactNode } from 'react';
import { Effect, Layer } from 'effect';
import { AirQualityApiError, AirQualityData } from '../data/air-quality-data';
import { AtomRegistry } from 'effect/reactivity';
import { historyAtom, runtime, useAirQuality } from './air-quality-atoms';

// The service is provided as a layer of fakes; each fake wraps a vi.fn that returns a promise.
const getLocations = vi.fn();
const getSensors = vi.fn();
const FakeLayer = Layer.succeed(
  AirQualityData,
  AirQualityData.of({
    getLocations: (city, country) =>
      Effect.tryPromise({
        try: () => getLocations(city, country),
        catch: cause => new AirQualityApiError({ operation: 'getLocations', cause }),
      }),
    getSensors: id =>
      Effect.tryPromise({
        try: () => getSensors(id),
        catch: cause => new AirQualityApiError({ operation: 'getSensors', cause }),
      }),
    getMap: () => Effect.succeed([]),
    getHourlyMeasurements: () => Effect.succeed([]),
  })
);
// A fresh registry per render, so keep-alive atoms do not leak between tests.
const wrapper = ({ children }: { children: ReactNode }) => (
  <RegistryProvider initialValues={[[runtime.layer, FakeLayer]]}>{children}</RegistryProvider>
);
const render = () => renderHook(() => useAirQuality(), { wrapper });

describe('useAirQuality', () => {
  it('loads locations, picks the first and loads its sensors', async () => {
    getLocations.mockResolvedValue([{ id: 7 }, { id: 8 }]);
    getSensors.mockResolvedValue([{ id: 1 }]);
    const { result } = render();
    await waitFor(() => expect(result.current.sensors).toEqual([{ id: 1 }]));
    expect(result.current.chosenLocationId).toBe(7);
    expect(getSensors).toHaveBeenCalledWith(7);
  });

  it('searches again only when city or country changed', async () => {
    getLocations.mockClear().mockResolvedValue([]);
    const { result } = render();
    await waitFor(() => expect(result.current.loadingLocations).toBe(false));
    getLocations.mockClear();
    act(() => result.current.reload());
    expect(getLocations).not.toHaveBeenCalled();
    act(() => result.current.setCity('Berlin'));
    act(() => result.current.reload());
    await waitFor(() => expect(getLocations).toHaveBeenCalledWith('Berlin', 'Germany'));
  });
});

const ids = fc.array(fc.integer({ min: 1, max: 5 }), { minLength: 1, maxLength: 4 });

describe('useAirQuality (properties)', () => {
  beforeEach(() => getSensors.mockReset());

  it('chooses the first loaded location', async () => {
    await fc.assert(
      fc.asyncProperty(ids, async loaded => {
        getLocations.mockResolvedValue(loaded.map(id => ({ id })));
        getSensors.mockResolvedValue([]);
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
        getLocations.mockResolvedValue(all.map(id => ({ id })));
        getSensors.mockClear().mockImplementation(async id => [{ id }]);
        const { result, unmount } = render();
        await waitFor(() => expect(result.current.chosenLocationId).toBe(1));
        for (const id of picks) {
          act(() => result.current.chooseLocation(id));
          await waitFor(() => expect(result.current.sensors).toEqual([{ id }]));
        }
        const expected = new Set([1, ...picks]);
        expect(getSensors).toHaveBeenCalledTimes(expected.size);
        unmount();
      }),
      { numRuns: 20 }
    );
  });

  it('retries sensors after a failed load', async () => {
    getLocations.mockResolvedValue([{ id: 1 }, { id: 2 }]);
    getSensors.mockRejectedValueOnce(new Error('boom')).mockImplementation(async id => [{ id }]);
    const { result } = render();
    await waitFor(() => expect(result.current.loadingSensors).toBe(false));
    expect(result.current.sensors).toEqual([]);
    act(() => result.current.chooseLocation(2));
    await waitFor(() => expect(result.current.sensors).toEqual([{ id: 2 }]));
    act(() => result.current.chooseLocation(1));
    await waitFor(() => expect(result.current.sensors).toEqual([{ id: 1 }]));
  });

  it('retries locations after a failed load', async () => {
    getLocations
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

describe('historyAtom', () => {
  it('is not fetched again after leaving and returning', async () => {
    const getHourlyMeasurements = vi.fn(() => Effect.succeed([]));
    const layer = Layer.succeed(
      AirQualityData,
      AirQualityData.of({
        getLocations: () => Effect.succeed([]),
        getSensors: () => Effect.succeed([]),
        getMap: () => Effect.succeed([]),
        getHourlyMeasurements,
      })
    );
    const registry = AtomRegistry.make({ initialValues: [[runtime.layer, layer]] });
    const atom = historyAtom(1, 1000);
    for (let i = 0; i < 2; i++) {
      const unsubscribe = registry.subscribe(atom, () => undefined, { immediate: true });
      await waitFor(() => expect(getHourlyMeasurements).toHaveBeenCalled());
      unsubscribe();
    }
    expect(getHourlyMeasurements).toHaveBeenCalledTimes(1);
  });
});

describe('historyAtom (properties)', () => {
  const key = fc.tuple(
    fc.integer({ min: 1, max: 50 }),
    fc.option(fc.integer({ min: 0, max: 1e12 }), { nil: undefined })
  );

  it('returns the same atom for the same key and different atoms for different keys', () => {
    fc.assert(
      fc.property(key, key, ([s1, t1], [s2, t2]) => {
        expect(historyAtom(s1, t1)).toBe(historyAtom(s1, t1));
        if (s1 !== s2 || t1 !== t2) expect(historyAtom(s1, t1)).not.toBe(historyAtom(s2, t2));
      })
    );
  });

  it('shares one atom for every missing sensor id', () => {
    fc.assert(
      fc.property(
        fc.option(fc.integer(), { nil: undefined }),
        fc.option(fc.integer(), { nil: undefined }),
        (t1, t2) => {
          expect(historyAtom(undefined, t1)).toBe(historyAtom(undefined, t2));
        }
      )
    );
  });
});

describe('useAirQuality (more properties)', () => {
  beforeEach(() => {
    getLocations.mockReset();
    getSensors.mockReset().mockResolvedValue([]);
  });

  it('falls back to the first location when the picked one is not loaded', async () => {
    await fc.assert(
      fc.asyncProperty(ids, async loaded => {
        getLocations.mockResolvedValue(loaded.map(id => ({ id })));
        const { result, unmount } = render();
        await waitFor(() => expect(result.current.chosenLocationId).toBe(loaded[0]));
        act(() => result.current.chooseLocation(999));
        expect(result.current.chosenLocationId).toBe(loaded[0]);
        unmount();
      }),
      { numRuns: 10 }
    );
  });

  it('searches with exactly the typed city and country', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 1 }).filter(s => s !== 'Cologne'),
        fc.string({ minLength: 1 }),
        async (city, country) => {
          getLocations.mockClear().mockResolvedValue([]);
          const { result, unmount } = render();
          await waitFor(() => expect(result.current.loadingLocations).toBe(false));
          act(() => result.current.setCountry(country));
          act(() => result.current.setCity(city));
          act(() => result.current.reload());
          await waitFor(() => expect(getLocations).toHaveBeenLastCalledWith(city, country));
          unmount();
        }
      ),
      { numRuns: 10 }
    );
  });

  it('clears the city whenever the country changes', async () => {
    await fc.assert(
      fc.asyncProperty(fc.string(), fc.string(), async (city, country) => {
        getLocations.mockResolvedValue([]);
        const { result, unmount } = render();
        act(() => result.current.setCity(city));
        act(() => result.current.setCountry(country));
        expect(result.current.country).toBe(country);
        expect(result.current.city).toBe('');
        unmount();
      }),
      { numRuns: 15 }
    );
  });
});

describe('useAirQuality (random actions)', () => {
  type Action =
    | { type: 'city'; value: string }
    | { type: 'country'; value: string }
    | { type: 'choose'; id: number }
    | { type: 'reload' };
  const text = fc.constantFrom('', 'Berlin', 'Köln', 'Paris');
  const action: fc.Arbitrary<Action> = fc.oneof(
    fc.record({ type: fc.constant('city' as const), value: text }),
    fc.record({ type: fc.constant('country' as const), value: text }),
    fc.record({ type: fc.constant('choose' as const), id: fc.integer({ min: 0, max: 5 }) }),
    fc.constant({ type: 'reload' as const })
  );
  const LOADED = [1, 2, 3];

  beforeEach(() => {
    getLocations.mockReset().mockResolvedValue(LOADED.map(id => ({ id })));
    getSensors.mockReset().mockResolvedValue([]);
  });

  it('matches a simple model after any sequence of user actions', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(action, { maxLength: 12 }), async actions => {
        getLocations.mockClear();
        const { result, unmount } = render();
        await waitFor(() => expect(result.current.chosenLocationId).toBe(1));

        const model = {
          city: 'Cologne',
          country: 'Germany',
          query: 'Cologne|Germany',
          picked: undefined as number | undefined,
          searches: 1,
        };
        for (const a of actions) {
          if (a.type === 'city') {
            act(() => result.current.setCity(a.value));
            model.city = a.value;
          } else if (a.type === 'country') {
            act(() => result.current.setCountry(a.value));
            model.country = a.value;
            model.city = '';
          } else if (a.type === 'choose') {
            act(() => result.current.chooseLocation(a.id));
            model.picked = a.id;
          } else {
            act(() => result.current.reload());
            const next = `${model.city}|${model.country}`;
            if (next !== model.query) {
              model.query = next;
              model.searches++;
            }
          }
          await waitFor(() => expect(getLocations).toHaveBeenCalledTimes(model.searches));
          expect(result.current.city).toBe(model.city);
          expect(result.current.country).toBe(model.country);
          const expected = model.picked !== undefined && LOADED.includes(model.picked) ? model.picked : LOADED[0];
          await waitFor(() => expect(result.current.chosenLocationId).toBe(expected));
        }
        unmount();
      }),
      { numRuns: 15 }
    );
  }, 60_000);
});
