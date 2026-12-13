import { LoadingSpinner, Table } from '@frontend/shared';
import { For, Show } from 'solid-js';
import { useAirQuality } from '../state/air-quality-atoms';
import { LocationsDropdown } from './locations-dropdown';
import { formatNumber } from './sensors-card';

const short = (d?: Date | null) => d?.toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' });
const TH = 'px-6 py-3';
const TD = 'px-6 py-4';

export function SensorsTable() {
  const aq = useAirQuality();
  const isLoading = () => aq.loadingLocations() || aq.loadingSensors();

  return (
    <>
      <LocationsDropdown
        country={aq.country()}
        city={aq.city()}
        locations={aq.locations()}
        selectedLocationId={aq.chosenLocationId()}
        disabled={isLoading()}
        onCityChange={aq.setCity}
        onCountryChange={aq.setCountry}
        onLocationChange={aq.chooseLocation}
        onReload={aq.reload}
      />

      <Table
        data={aq.sensors()}
        header={
          <For each={['Name', 'First Datetime', 'Last Datetime', 'Latest', 'Description', 'Parameter']}>
            {h => (
              <th scope="col" class={TH}>
                {h}
              </th>
            )}
          </For>
        }
        renderRow={row => (
          <>
            <td class={TD}>
              <button onClick={() => console.log('Sensor clicked:', row)} class="w-full text-left">
                {row.name}
              </button>
            </td>
            <td class={TD}>{short(row.datetimeFirst?.local)}</td>
            <td class={TD}>{short(row.datetimeLast?.local)}</td>
            <td class={TD}>{formatNumber(row.latest?.value, 3)}</td>
            <td class={TD}>{row.parameter?.description ?? ''}</td>
            <td class={TD}>{row.parameter?.displayName}</td>
          </>
        )}
      />

      <Show when={isLoading()}>
        <LoadingSpinner />
      </Show>
    </>
  );
}
