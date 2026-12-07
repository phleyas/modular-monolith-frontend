import { LocationDTO, SensorDTO } from '@frontend/open-api';
import fc from 'fast-check';
import { AirQualityAction, initialState, reducer } from './air-quality-state';

const id = fc.integer({ min: 1, max: 5 });
const locations = fc.array(
  id.map(id => ({ id } as LocationDTO)),
  { maxLength: 3 }
);
const sensors = fc.array(
  id.map(id => ({ id } as SensorDTO)),
  { maxLength: 3 }
);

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
