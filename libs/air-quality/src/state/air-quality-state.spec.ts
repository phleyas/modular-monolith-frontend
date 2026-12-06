import { LocationDTO, SensorDTO } from '@frontend/open-api';
import { initialState, reducer } from './air-quality-state';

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
