import { Button, Input, LoadingSpinner, Table } from '@frontend/shared';
import { For, Show } from 'solid-js';
import { useAirQuality } from '../state/air-quality-atoms';
import { LOCATION_PATTERN } from './locations-dropdown';

const TD = 'px-6 py-4';

export function LocationsTable() {
  const aq = useAirQuality();

  return (
    <>
      <div class="flex flex-col md:flex-row gap-4 pb-2">
        <Input value={aq.country()} onChange={aq.setCountry} placeholder="Country" pattern={LOCATION_PATTERN} />
        <Input
          value={aq.city()}
          onChange={aq.setCity}
          placeholder="City"
          onEnter={aq.reload}
          pattern={LOCATION_PATTERN}
        />
        <Button
          disabled={aq.loadingLocations() || !aq.city().trim() || !aq.country().trim()}
          onClick={aq.reload}
          label="Search"
        />
      </div>

      <Table
        data={aq.locations()}
        header={
          <For each={['Name', 'Locality', 'Country', 'Latitude', 'Longitude', 'Last measurement', 'Sensors']}>
            {h => (
              <th scope="col" class="px-6 py-3">
                {h}
              </th>
            )}
          </For>
        }
        renderRow={row => (
          <>
            <td class={TD}>{row.name}</td>
            <td class={TD}>{row.locality}</td>
            <td class={TD}>{row.country?.name}</td>
            <td class={TD}>{row.coordinates?.latitude}</td>
            <td class={TD}>{row.coordinates?.longitude}</td>
            <td class={TD}>{row.datetimeLast?.local?.toLocaleString()}</td>
            <td class={TD}>{row.sensors?.length}</td>
          </>
        )}
      />

      <Show when={aq.loadingLocations()}>
        <LoadingSpinner />
      </Show>
    </>
  );
}
