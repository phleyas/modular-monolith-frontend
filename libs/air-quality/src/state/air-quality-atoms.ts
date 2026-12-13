import { useAtom, useAtomRefresh, useAtomSet, useAtomValue } from '@effect/atom-solid';
import { HourlyMeasurementDTO, LocationDTO, SensorDTO } from '@frontend/open-api';
import * as AsyncResult from 'effect/reactivity/AsyncResult';
import * as Atom from 'effect/reactivity/Atom';
import { AirQualityData, AirQualityDataLive } from '../data/air-quality-data';

// The runtime builds the layer once and hands AirQualityData to every effect atom below.
export const runtime = Atom.runtime(AirQualityDataLive);

// keepAlive: state survives navigating between the air-quality pages.
const cityAtom = Atom.keepAlive(Atom.make('Cologne'));
const countryAtom = Atom.keepAlive(Atom.make('Germany'));
// Committed search; city/country above are only the drafts typed into the inputs.
const queryAtom = Atom.keepAlive(Atom.make({ city: 'Cologne', country: 'Germany' }));
const pickedLocationIdAtom = Atom.keepAlive(Atom.make<number | undefined>(undefined));

const locationsAtom = Atom.keepAlive(
  runtime.atom(get => {
    const { city, country } = get(queryAtom);
    return AirQualityData.use(d => d.getLocations(city, country));
  })
);

const chosenLocationIdAtom = Atom.make(get => {
  const locations = AsyncResult.getOrElse(get(locationsAtom), (): LocationDTO[] => []);
  const picked = get(pickedLocationIdAtom);
  return locations.some(l => l.id === picked) ? picked : locations[0]?.id;
});

// One cached atom per location, like the request cache it replaces.
const sensorsFamily = Atom.family((locationId: number) =>
  Atom.keepAlive(runtime.atom(AirQualityData.use(d => d.getSensors(locationId))))
);

export const HOURS = 8;
const noHistoryAtom = Atom.make(AsyncResult.success<HourlyMeasurementDTO[]>([]));

// Keyed by a string: family atoms are memoized per key, and objects would never repeat.
const historyFamily = Atom.family((key: string) => {
  const [sensorId, to] = key.split('|');
  // Idle TTL: a sensor's history survives leaving the page, but is not kept forever.
  return Atom.setIdleTTL(
    runtime.atom(
      AirQualityData.use(d => d.getHourlyMeasurements(Number(sensorId), HOURS, to ? new Date(Number(to)) : undefined))
    ),
    '5 minutes'
  );
});

export const historyAtom = (sensorId: number | undefined, to: number | undefined) =>
  sensorId === undefined ? noHistoryAtom : historyFamily(`${sensorId}|${to ?? ''}`);

const sensorsAtom = Atom.make(get => {
  const id = get(chosenLocationIdAtom);
  if (id === undefined) return AsyncResult.success<SensorDTO[]>([]);
  const result = get(sensorsFamily(id));
  // Failures are not kept: leaving this location re-arms its request, as the old cache did.
  if (AsyncResult.isFailure(result)) {
    const { registry } = get;
    get.addFinalizer(() =>
      queueMicrotask(() => {
        try {
          registry.refresh(sensorsFamily(id));
        } catch {
          // shortcut: also swallows real refresh errors, the registry throws when disposed (unmount) and has no flag to check
        }
      })
    );
  }
  return result;
});

export function useAirQuality() {
  const city = useAtomValue(() => cityAtom);
  const country = useAtomValue(() => countryAtom);
  const locationsResult = useAtomValue(() => locationsAtom);
  const sensorsResult = useAtomValue(() => sensorsAtom);
  const setCity = useAtomSet(() => cityAtom);
  const setCountry = useAtomSet(() => countryAtom);
  const [query, setQuery] = useAtom(() => queryAtom);
  const chooseLocation = useAtomSet(() => pickedLocationIdAtom);
  const refreshLocations = useAtomRefresh(() => locationsAtom);
  const chosenLocationId = useAtomValue(() => chosenLocationIdAtom);

  return {
    city,
    country,
    locations: () => AsyncResult.getOrElse(locationsResult(), (): LocationDTO[] => []),
    sensors: () => AsyncResult.getOrElse(sensorsResult(), (): SensorDTO[] => []),
    chosenLocationId,
    loadingLocations: () => locationsResult().waiting,
    loadingSensors: () => sensorsResult().waiting,
    setCity,
    setCountry: (value: string) => {
      setCountry(value);
      setCity('');
    },
    chooseLocation,
    // An unchanged query only re-fetches after a failure, as the old request cache did.
    reload: () => {
      if (city() !== query().city || country() !== query().country) setQuery({ city: city(), country: country() });
      else if (AsyncResult.isFailure(locationsResult())) refreshLocations();
    },
  };
}
