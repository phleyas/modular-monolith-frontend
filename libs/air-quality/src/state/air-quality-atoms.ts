import { useAtom, useAtomSet, useAtomValue } from '@effect/atom-react';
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
  return id === undefined ? AsyncResult.success<SensorDTO[]>([]) : get(sensorsFamily(id));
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
    // Unchanged query is a no-op, as the old request cache made it.
    reload: () => (city !== query.city || country !== query.country) && setQuery({ city, country }),
  };
}
