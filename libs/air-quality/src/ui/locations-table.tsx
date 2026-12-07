import { Button, Input, LoadingSpinner, Table } from '@frontend/shared';
import { useAirQuality } from '../state/air-quality-atoms';
import { LOCATION_PATTERN } from './locations-dropdown';

const TD = 'px-6 py-4';

export function LocationsTable() {
  const { city, country, locations, loadingLocations, setCity, setCountry, reload: search } = useAirQuality();

  return (
    <>
      <div className="flex flex-col md:flex-row gap-4 pb-2">
        <Input value={country} onChange={setCountry} placeholder="Country" pattern={LOCATION_PATTERN} />
        <Input value={city} onChange={setCity} placeholder="City" onEnter={search} pattern={LOCATION_PATTERN} />
        <Button disabled={loadingLocations || !city.trim() || !country.trim()} onClick={search} label="Search" />
      </div>

      <Table
        rowKey={row => row.id ?? ''}
        data={locations}
        header={
          <>
            {['Name', 'Locality', 'Country', 'Latitude', 'Longitude', 'Last measurement', 'Sensors'].map(h => (
              <th key={h} scope="col" className="px-6 py-3">
                {h}
              </th>
            ))}
          </>
        }
        renderRow={row => (
          <>
            <td className={TD}>{row.name}</td>
            <td className={TD}>{row.locality}</td>
            <td className={TD}>{row.country?.name}</td>
            <td className={TD}>{row.coordinates?.latitude}</td>
            <td className={TD}>{row.coordinates?.longitude}</td>
            <td className={TD}>{row.datetimeLast?.local?.toLocaleString()}</td>
            <td className={TD}>{row.sensors?.length}</td>
          </>
        )}
      />

      {loadingLocations && <LoadingSpinner />}
    </>
  );
}
