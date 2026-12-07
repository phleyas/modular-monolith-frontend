import { useAtom, useAtomRefresh, useAtomSet, useAtomValue } from '@effect/atom-react';
import { LocationDTO, SensorDTO } from '@frontend/open-api';
import { Effect } from 'effect';
import * as AsyncResult from 'effect/reactivity/AsyncResult';
import * as Atom from 'effect/reactivity/Atom';
import { getLocations, getSensors } from '../data/air-quality-data';

// keepAlive: state survives navigating between the air-quality pages.
const cityAtom = Atom.keepAlive(Atom.make('Cologne'));
const countryAtom = Atom.keepAlive(Atom.make('Germany'));
// Committed search; city/country above are only the drafts typed into the inputs.
const queryAtom = Atom.keepAlive(Atom.make({ city: 'Cologne', country: 'Germany' }));
const pickedLocationIdAtom = Atom.keepAlive(Atom.make<number | undefined>(undefined));

const locationsAtom = Atom.keepAlive(
  Atom.make(get => {
    const { city, country } = get(queryAtom);
    return Effect.tryPromise(() => getLocations(city, country));
  })
);

const chosenLocationIdAtom = Atom.make(get => {
  const locations = AsyncResult.getOrElse(get(locationsAtom), (): LocationDTO[] => []);
  const picked = get(pickedLocationIdAtom);
  return locations.some(l => l.id === picked) ? picked : locations[0]?.id;
});

// One cached atom per location, like the request cache it replaces.
const sensorsFamily = Atom.family((locationId: number) =>
  Atom.keepAlive(Atom.make(Effect.tryPromise(() => getSensors(locationId))))
);

const sensorsAtom = Atom.make(get => {
  const id = get(chosenLocationIdAtom);
  if (id === undefined) return AsyncResult.success<SensorDTO[]>([]);
  const result = get(sensorsFamily(id));
  // Failures are not kept: leaving this location re-arms its request, as the old cache did.
  if (AsyncResult.isFailure(result)) {
    const { registry } = get;
    get.addFinalizer(() => queueMicrotask(() => registry.refresh(sensorsFamily(id))));
  }
  return result;
});

export function useAirQuality() {
  const city = useAtomValue(cityAtom);
  const country = useAtomValue(countryAtom);
  const locationsResult = useAtomValue(locationsAtom);
  const sensorsResult = useAtomValue(sensorsAtom);
  const setCity = useAtomSet(cityAtom);
  const setCountry = useAtomSet(countryAtom);
  const [query, setQuery] = useAtom(queryAtom);
  const chooseLocation = useAtomSet(pickedLocationIdAtom);
  const refreshLocations = useAtomRefresh(locationsAtom);

  return {
    city,
    country,
    locations: AsyncResult.getOrElse(locationsResult, (): LocationDTO[] => []),
    sensors: AsyncResult.getOrElse(sensorsResult, (): SensorDTO[] => []),
    chosenLocationId: useAtomValue(chosenLocationIdAtom),
    loadingLocations: locationsResult.waiting,
    loadingSensors: sensorsResult.waiting,
    setCity,
    setCountry: (value: string) => {
      setCountry(value);
      setCity('');
    },
    chooseLocation,
    // An unchanged query only re-fetches after a failure, as the old request cache did.
    reload: () => {
      if (city !== query.city || country !== query.country) setQuery({ city, country });
      else if (AsyncResult.isFailure(locationsResult)) refreshLocations();
    },
  };
}
