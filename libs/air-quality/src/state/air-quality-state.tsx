import { LocationDTO, SensorDTO } from '@frontend/open-api';
import { createContext, Dispatch, ReactNode, useContext, useEffect, useReducer } from 'react';
import { getLocations, getSensors } from '../data/air-quality-data';

export interface AirQualityState {
  locations: LocationDTO[];
  sensors: SensorDTO[];
  loadingLocations: boolean;
  loadingSensors: boolean;
  city: string;
  country: string;
  chosenLocationId: number | undefined;
  /** Bumped by `loadLocations` to re-run the locations request. */
  locationsRequest: number;
}

export type AirQualityAction =
  | { type: 'loadLocations' }
  | { type: 'setCity'; city: string }
  | { type: 'setCountry'; country: string }
  | { type: 'chooseLocation'; locationId: number | undefined }
  | { type: 'locationsLoaded'; locations: LocationDTO[] }
  | { type: 'locationsFailed' }
  | { type: 'sensorsLoaded'; sensors: SensorDTO[] }
  | { type: 'sensorsFailed' };

export const initialState: AirQualityState = {
  locations: [],
  sensors: [],
  loadingLocations: true,
  loadingSensors: false,
  city: 'Cologne',
  country: 'Germany',
  chosenLocationId: undefined,
  locationsRequest: 1,
};

export function reducer(state: AirQualityState, action: AirQualityAction): AirQualityState {
  switch (action.type) {
    case 'loadLocations':
      return { ...state, loadingLocations: true, locationsRequest: state.locationsRequest + 1 };
    case 'setCity':
      return {
        ...state,
        city: action.city,
        chosenLocationId: undefined,
        locations: [],
        sensors: [],
        loadingSensors: false,
      };
    case 'setCountry':
      return {
        ...state,
        country: action.country,
        city: '',
        chosenLocationId: undefined,
        locations: [],
        sensors: [],
        loadingSensors: false,
      };
    case 'chooseLocation':
      if (action.locationId === state.chosenLocationId) return state;
      return {
        ...state,
        chosenLocationId: action.locationId,
        sensors: [],
        loadingSensors: action.locationId !== undefined,
      };
    case 'locationsLoaded': {
      const chosenLocationId = action.locations[0]?.id;
      // Same location as before: the sensors effect will not re-run, so keep what we have.
      const changed = chosenLocationId !== state.chosenLocationId;
      return {
        ...state,
        locations: action.locations,
        loadingLocations: false,
        chosenLocationId,
        sensors: changed ? [] : state.sensors,
        loadingSensors: changed && chosenLocationId !== undefined,
      };
    }
    case 'locationsFailed':
      return { ...state, loadingLocations: false, loadingSensors: false, locations: [], sensors: [] };
    case 'sensorsLoaded':
      return { ...state, sensors: action.sensors, loadingSensors: false };
    case 'sensorsFailed':
      return { ...state, sensors: [], loadingSensors: false };
  }
}

const StateContext = createContext<AirQualityState>(initialState);
const DispatchContext = createContext<Dispatch<AirQualityAction>>(() => undefined);

export function AirQualityProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const { locationsRequest, chosenLocationId } = state;

  // Runs on mount (request 1) and on every explicit reload; the latest request wins.
  useEffect(() => {
    let stale = false;
    getLocations(state.city, state.country).then(
      locations => !stale && dispatch({ type: 'locationsLoaded', locations }),
      () => !stale && dispatch({ type: 'locationsFailed' })
    );
    return () => {
      stale = true;
    };
    // city/country are read when a reload is requested, not on every keystroke
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationsRequest]);

  useEffect(() => {
    if (chosenLocationId === undefined) return;
    let stale = false;
    getSensors(chosenLocationId).then(
      sensors => !stale && dispatch({ type: 'sensorsLoaded', sensors }),
      () => !stale && dispatch({ type: 'sensorsFailed' })
    );
    return () => {
      stale = true;
    };
  }, [chosenLocationId]);

  return (
    <DispatchContext.Provider value={dispatch}>
      <StateContext.Provider value={state}>{children}</StateContext.Provider>
    </DispatchContext.Provider>
  );
}

export const useAirQuality = () => useContext(StateContext);
export const useAirQualityDispatch = () => useContext(DispatchContext);
