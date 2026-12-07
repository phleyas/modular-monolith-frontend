import { LoadingSpinner, Table } from '@frontend/shared';
import { useAirQuality } from '../state/air-quality-atoms';
import { LocationsDropdown } from './locations-dropdown';
import { formatNumber } from './sensors-card';

const short = (d?: Date | null) => d?.toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' });
const TH = 'px-6 py-3';
const TD = 'px-6 py-4';

export function SensorsTable() {
  const { city, country, locations, sensors, chosenLocationId, loadingLocations, loadingSensors, ...actions } =
    useAirQuality();
  const isLoading = loadingLocations || loadingSensors;

  return (
    <>
      <LocationsDropdown
        country={country}
        city={city}
        locations={locations}
        selectedLocationId={chosenLocationId}
        disabled={isLoading}
        onCityChange={actions.setCity}
        onCountryChange={actions.setCountry}
        onLocationChange={actions.chooseLocation}
        onReload={actions.reload}
      />

      <Table
        rowKey={row => row.id ?? ''}
        data={sensors}
        header={
          <>
            {['Name', 'First Datetime', 'Last Datetime', 'Latest', 'Description', 'Parameter'].map(h => (
              <th key={h} scope="col" className={TH}>
                {h}
              </th>
            ))}
          </>
        }
        renderRow={row => (
          <>
            <td className={TD}>
              <button onClick={() => console.log('Sensor clicked:', row)} className="w-full text-left">
                {row.name}
              </button>
            </td>
            <td className={TD}>{short(row.datetimeFirst?.local)}</td>
            <td className={TD}>{short(row.datetimeLast?.local)}</td>
            <td className={TD}>{formatNumber(row.latest?.value, 3)}</td>
            <td className={TD}>{row.parameter?.description ?? ''}</td>
            <td className={TD}>{row.parameter?.displayName}</td>
          </>
        )}
      />

      {isLoading && <LoadingSpinner />}
    </>
  );
}
