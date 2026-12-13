import { ChartLazy, LoadingSpinner, usePrefersDark } from '@frontend/shared';
import { ApexOptions } from 'apexcharts';
import { createMemo, Show } from 'solid-js';
import { useAirQuality } from '../state/air-quality-atoms';
import { ChartBuilder } from './chart-builder';
import { HistoricalCard } from './historical-card';
import { LocationsDropdown } from './locations-dropdown';
import { SensorsCard } from './sensors-card';

export function Dashboard() {
  const aq = useAirQuality();
  const isLoading = () => aq.loadingLocations() || aq.loadingSensors();

  const dark = usePrefersDark();
  const chartOptions = createMemo<ApexOptions>(() => {
    const sensors = aq.sensors();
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
      .setTheme(dark())
      .setLabels(labels)
      .build();
  });

  return (
    <>
      <LocationsDropdown
        disabled={isLoading()}
        city={aq.city()}
        country={aq.country()}
        locations={aq.locations()}
        selectedLocationId={aq.chosenLocationId()}
        onCityChange={aq.setCity}
        onCountryChange={aq.setCountry}
        onLocationChange={aq.chooseLocation}
        onReload={aq.reload}
      />

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
        <Show when={aq.sensors().length > 0}>
          <div class="w-full h-full p-2 bg-white border border-gray-200 rounded-lg shadow-sm dark:bg-gray-800 dark:border-gray-700">
            <ChartLazy options={chartOptions()} />
          </div>
          <SensorsCard sensors={aq.sensors()} />
          <HistoricalCard class="md:col-span-2" sensors={aq.sensors()} />
        </Show>
      </div>

      <Show when={isLoading()}>
        <LoadingSpinner />
      </Show>
    </>
  );
}
