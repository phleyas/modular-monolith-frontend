import { Card, ChartLazy, LoadingSpinner, usePrefersDark } from '@frontend/shared';
import type { ChartConfig } from '@frontend/shared';
import { useMemo } from 'react';
import { useAirQuality } from '../state/air-quality-atoms';
import { HistoricalCard } from './historical-card';
import { LocationsDropdown } from './locations-dropdown';
import { SensorsCard } from './sensors-card';

export function Dashboard() {
  const { city, country, locations, sensors, chosenLocationId, loadingLocations, loadingSensors, ...actions } =
    useAirQuality();
  const isLoading = loadingLocations || loadingSensors;

  const dark = usePrefersDark();
  const config = useMemo<ChartConfig>(
    () => ({
      kind: 'radial',
      dark,
      items: sensors.flatMap(sensor => {
        const value = sensor.latest?.value;
        return typeof value === 'number' && Number.isFinite(value)
          ? [{ label: sensor.parameter?.name ?? 'n/a', value, unit: sensor.parameter?.units || '' }]
          : [];
      }),
    }),
    [sensors, dark]
  );

  return (
    <>
      <LocationsDropdown
        disabled={isLoading}
        city={city}
        country={country}
        locations={locations}
        selectedLocationId={chosenLocationId}
        onCityChange={actions.setCity}
        onCountryChange={actions.setCountry}
        onLocationChange={actions.chooseLocation}
        onReload={actions.reload}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
        {sensors.length > 0 && (
          <>
            <Card>
              <ChartLazy config={config} />
            </Card>
            <SensorsCard sensors={sensors} />
            <HistoricalCard className="md:col-span-2" sensors={sensors} />
          </>
        )}
      </div>

      {isLoading && <LoadingSpinner />}
    </>
  );
}
