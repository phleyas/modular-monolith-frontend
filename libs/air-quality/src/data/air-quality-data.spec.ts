import { Effect } from 'effect';
import fc from 'fast-check';
import { AirQualityApiError, AirQualityData, AirQualityDataLive } from './air-quality-data';

const json = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
const run = <A>(call: (d: AirQualityData['Service']) => Effect.Effect<A, AirQualityApiError>) =>
  Effect.runPromise(
    Effect.gen(function* () {
      return yield* call(yield* AirQualityData);
    }).pipe(Effect.provide(AirQualityDataLive))
  );
const stubFetch = (impl: () => unknown) => {
  const mock = vi.fn<() => unknown>(impl);
  vi.stubGlobal('fetch', mock);
  return mock;
};
const urlOf = (mock: { mock: { calls: unknown[][] } }) => new URL(String(mock.mock.calls[0]?.[0]));

const ids = fc.uniqueArray(fc.integer({ min: 1, max: 1_000_000 }), { maxLength: 6 });

describe('AirQualityData (properties)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('returns the locations the API sent, in order', async () => {
    await fc.assert(
      fc.asyncProperty(ids, async list => {
        stubFetch(() => json({ locations: list.map(id => ({ id })) }));
        const out = await run(d => d.getLocations('Cologne', 'Germany'));
        expect(out.map(l => l.id)).toEqual(list);
      })
    );
  });

  it('returns the sensors the API sent, in order', async () => {
    await fc.assert(
      fc.asyncProperty(ids, async list => {
        stubFetch(() => json({ sensors: list.map(id => ({ id })) }));
        const out = await run(d => d.getSensors(1));
        expect(out.map(s => s.id)).toEqual(list);
      })
    );
  });

  it('returns an empty list when the response has no items', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('locations', 'sensors', 'measurements'), async kind => {
        stubFetch(() => json({}));
        const calls = {
          locations: () => run(d => d.getLocations('a', 'b')),
          sensors: () => run(d => d.getSensors(1)),
          measurements: () => run(d => d.getHourlyMeasurements(1, 8)),
        };
        const out: unknown[] = await calls[kind]();
        expect(out).toEqual([]);
      })
    );
  });

  it('sends city and country as query parameters', async () => {
    await fc.assert(
      fc.asyncProperty(fc.string({ minLength: 1 }), fc.string({ minLength: 1 }), async (city, country) => {
        const fetchMock = stubFetch(() => json({ locations: [] }));
        await run(d => d.getLocations(city, country));
        const url = urlOf(fetchMock);
        expect(url.searchParams.get('city')).toBe(city);
        expect(url.searchParams.get('country')).toBe(country);
      })
    );
  });

  it('sends the sensor id, hours and an ISO end time', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 1_000_000 }),
        fc.integer({ min: 1, max: 72 }),
        fc.option(fc.date({ noInvalidDate: true }), { nil: undefined }),
        async (sensorId, hours, to) => {
          const fetchMock = stubFetch(() => json({ measurements: [] }));
          await run(d => d.getHourlyMeasurements(sensorId, hours, to));
          const url = urlOf(fetchMock);
          expect(url.searchParams.get('sensorId')).toBe(String(sensorId));
          expect(url.searchParams.get('hours')).toBe(String(hours));
          expect(url.searchParams.get('to')).toBe(to ? to.toISOString() : null);
        }
      )
    );
  });

  it('retries failures twice, then fails with a tagged error', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(0, 1, 2, 3), async failures => {
        let calls = 0;
        const fetchMock = stubFetch(() =>
          calls++ < failures ? Promise.reject(new Error('down')) : json({ sensors: [{ id: 1 }] })
        );
        const result = await Effect.runPromise(
          Effect.gen(function* () {
            return yield* (yield* AirQualityData).getSensors(1);
          }).pipe(Effect.provide(AirQualityDataLive), Effect.result)
        );
        if (failures <= 2) {
          expect(result._tag).toBe('Success');
          expect(fetchMock).toHaveBeenCalledTimes(failures + 1);
        } else {
          expect(result._tag).toBe('Failure');
          expect(fetchMock).toHaveBeenCalledTimes(3);
        }
      }),
      { numRuns: 8 }
    );
  }, 20_000);
});
