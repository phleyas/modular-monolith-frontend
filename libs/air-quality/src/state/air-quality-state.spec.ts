import { LocationDTO, SensorDTO } from '@frontend/open-api';
import fc from 'fast-check';
import { AirQualityAction, initialState, reducer } from './air-quality-state';

const location = (id: number) => ({ id } as LocationDTO);
const sensor = (id: number) => ({ id } as SensorDTO);

describe('air quality reducer', () => {
  it('chooses the first location when locations load and starts loading sensors', () => {
    const next = reducer(initialState, { type: 'locationsLoaded', locations: [location(7), location(8)] });
    expect(next.chosenLocationId).toBe(7);
    expect(next.loadingLocations).toBe(false);
    expect(next.loadingSensors).toBe(true);
  });

  it('keeps sensors when the reloaded locations pick the same location', () => {
    const loaded = { ...initialState, chosenLocationId: 7, sensors: [sensor(1)] };
    const next = reducer(loaded, { type: 'locationsLoaded', locations: [location(7)] });
    expect(next.sensors).toEqual([sensor(1)]);
    expect(next.loadingSensors).toBe(false);
  });

  it('clears the selection when the country changes', () => {
    const loaded = { ...initialState, chosenLocationId: 7, locations: [location(7)], sensors: [sensor(1)] };
    const next = reducer(loaded, { type: 'setCountry', country: 'France' });
    expect(next).toMatchObject({
      country: 'France',
      city: '',
      chosenLocationId: undefined,
      locations: [],
      sensors: [],
    });
  });

  it('requests a new locations load', () => {
    const next = reducer(initialState, { type: 'loadLocations' });
    expect(next.locationsRequest).toBe(initialState.locationsRequest + 1);
    expect(next.loadingLocations).toBe(true);
  });

  it('empties everything on failure', () => {
    const next = reducer({ ...initialState, sensors: [sensor(1)] }, { type: 'locationsFailed' });
    expect(next).toMatchObject({ loadingLocations: false, locations: [], sensors: [] });
  });
});

const id = fc.integer({ min: 1, max: 5 });
const locations = fc.array(id.map(location), { maxLength: 3 });
const sensors = fc.array(id.map(sensor), { maxLength: 3 });

const action: fc.Arbitrary<AirQualityAction> = fc.oneof(
  fc.constant({ type: 'loadLocations' as const }),
  fc.string().map(city => ({ type: 'setCity' as const, city })),
  fc.string().map(country => ({ type: 'setCountry' as const, country })),
  fc.option(id, { nil: undefined }).map(locationId => ({ type: 'chooseLocation' as const, locationId })),
  locations.map(locations => ({ type: 'locationsLoaded' as const, locations })),
  fc.constant({ type: 'locationsFailed' as const }),
  sensors.map(sensors => ({ type: 'sensorsLoaded' as const, sensors })),
  fc.constant({ type: 'sensorsFailed' as const })
);

const run = (actions: AirQualityAction[]) => actions.reduce(reducer, initialState);

describe('air quality reducer (properties)', () => {
  it('never mutates the previous state', () => {
    fc.assert(
      fc.property(fc.array(action), action, (history, next) => {
        const state = run(history);
        const snapshot = structuredClone(state);
        reducer(state, next);
        expect(state).toEqual(snapshot);
      })
    );
  });

  it('only waits for sensors when a location is chosen', () => {
    fc.assert(
      fc.property(fc.array(action), history => {
        const state = run(history);
        if (state.loadingSensors) expect(state.chosenLocationId).toBeDefined();
      })
    );
  });

  it('never lowers the locations request counter', () => {
    fc.assert(
      fc.property(fc.array(action), action, (history, next) => {
        const state = run(history);
        expect(reducer(state, next).locationsRequest).toBeGreaterThanOrEqual(state.locationsRequest);
      })
    );
  });

  it('chooses the first loaded location', () => {
    fc.assert(
      fc.property(fc.array(action), locations, (history, loaded) => {
        const state = reducer(run(history), { type: 'locationsLoaded', locations: loaded });
        expect(state.chosenLocationId).toBe(loaded[0]?.id);
        expect(state.loadingLocations).toBe(false);
      })
    );
  });
});
