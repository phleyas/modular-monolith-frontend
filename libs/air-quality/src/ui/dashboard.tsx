import { Chart, LoadingSpinner, usePrefersDark } from '@frontend/shared';
import { ApexOptions } from 'apexcharts';
import { useMemo } from 'react';
import { useAirQuality, useAirQualityDispatch } from '../state/air-quality-state';
import { ChartBuilder } from './chart-builder';
import { HistoricalCard } from './historical-card';
import { LocationsDropdown } from './locations-dropdown';
import { SensorsCard } from './sensors-card';

export function Dashboard() {
  const { city, country, locations, sensors, chosenLocationId, loadingLocations, loadingSensors } = useAirQuality();
  const dispatch = useAirQualityDispatch();
  const isLoading = loadingLocations || loadingSensors;

  const dark = usePrefersDark();
  const chartOptions = useMemo<ApexOptions>(() => {
    const series = sensors
      .map(sensor => sensor.latest?.value)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const labels = sensors.map(sensor => `${sensor.parameter?.name ?? 'n/a'}`);
    const units = sensors.map(sensor => sensor.parameter?.units || '');

    return new ChartBuilder()
      .setChartType('radialBar')
      .setSeries(series)
      .setPlotOptions(units)
      .setResponsive()
      .setTheme(dark)
      .setLabels(labels)
      .build();
  }, [sensors, dark]);

  return (
    <>
      <LocationsDropdown
        disabled={isLoading}
        city={city}
        country={country}
        locations={locations}
        selectedLocationId={chosenLocationId}
        onCityChange={city => dispatch({ type: 'setCity', city })}
        onCountryChange={country => dispatch({ type: 'setCountry', country })}
        onLocationChange={locationId => dispatch({ type: 'chooseLocation', locationId })}
        onReload={() => dispatch({ type: 'loadLocations' })}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
        {sensors.length > 0 && (
          <>
            <div className="w-full h-full p-2 bg-white border border-gray-200 rounded-lg shadow-sm dark:bg-gray-800 dark:border-gray-700">
              <Chart options={chartOptions} />
            </div>
            <SensorsCard sensors={sensors} />
            <HistoricalCard className="md:col-span-2" sensors={sensors} />
          </>
        )}
      </div>

      {isLoading && <LoadingSpinner />}
    </>
  );
}
