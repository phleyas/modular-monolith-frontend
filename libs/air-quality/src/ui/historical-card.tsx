import { useAtomValue } from '@effect/atom-solid';
import { ChartLazy, Dropdown, usePrefersDark } from '@frontend/shared';
import { HourlyMeasurementDTO, SensorDTO } from '@frontend/open-api';
import { ApexOptions } from 'apexcharts';
import * as AsyncResult from 'effect/reactivity/AsyncResult';
import { createMemo, createSignal, Match, Show, Switch } from 'solid-js';
import { historyAtom, HOURS } from '../state/air-quality-atoms';
import { ChartBuilder } from './chart-builder';

interface HistoryState {
  loading: boolean;
  error: boolean;
  measurements: HourlyMeasurementDTO[];
}

const sensorName = (s?: SensorDTO) => s?.parameter?.displayName ?? s?.parameter?.name ?? '';

const STALE_AFTER_MS = 2 * 60 * 60 * 1000;

export function HistoricalCard(props: Readonly<{ sensors: SensorDTO[]; class?: string }>) {
  const [pickedSensorId, setPickedSensorId] = createSignal<number>();

  const selectedSensor = createMemo(() => props.sensors.find(s => s.id === pickedSensorId()) ?? props.sensors[0]);
  // Sensors can stop reporting, so the window ends at the last reading instead of "now".
  const lastReading = () => selectedSensor()?.datetimeLast?.utc ?? undefined;
  const lastReadingMs = () => lastReading()?.getTime();
  const mountedAt = Date.now();
  const isStale = () => {
    const ms = lastReadingMs();
    return ms !== undefined && mountedAt - ms > STALE_AFTER_MS;
  };

  const result = useAtomValue(() => historyAtom(selectedSensor()?.id ?? undefined, lastReadingMs()));
  const state = createMemo<HistoryState>(() => ({
    loading: !AsyncResult.isNotInitial(result()),
    error: AsyncResult.isFailure(result()),
    measurements: AsyncResult.getOrElse(result(), (): HourlyMeasurementDTO[] => []),
  }));

  const dark = usePrefersDark();
  const chartOptions = createMemo<ApexOptions>(() => {
    const points = state()
      .measurements.filter(m => typeof m.value === 'number' && m.period?.datetimeTo?.utc)
      .map(m => ({ x: (m.period?.datetimeTo?.utc as Date).getTime(), y: m.value as number }));
    const units = selectedSensor()?.parameter?.units ?? '';

    const options = new ChartBuilder()
      .setChartType('area')
      .setSeries([{ name: sensorName(selectedSensor()), data: points }])
      .setTheme(dark())
      .build();

    return {
      ...options,
      chart: { ...options.chart, toolbar: { show: false }, zoom: { enabled: false } },
      stroke: { curve: 'smooth', width: 2 },
      dataLabels: { enabled: false },
      xaxis: { type: 'datetime', labels: { datetimeUTC: false } },
      yaxis: { labels: { formatter: (v: number) => v.toFixed(1) }, title: { text: units } },
      tooltip: { x: { format: 'HH:mm' } },
    };
  });

  return (
    <div
      class={`${
        props.class ?? ''
      } w-full h-full p-2 bg-white border border-gray-200 rounded-lg shadow-sm dark:bg-gray-800 dark:border-gray-700`}>
      <div class="flex items-center justify-between gap-2 px-2 pt-1">
        <div>
          <h3 class="text-md font-semibold text-gray-900 dark:text-white">Last {HOURS} hours</h3>
          <Show when={isStale() && lastReading()}>
            {last => (
              <p class="text-xs text-amber-600 dark:text-amber-400">
                Last reading {last().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'medium' })}
              </p>
            )}
          </Show>
        </div>
        <div class="w-40 shrink-0">
          <Dropdown
            label={sensorName(selectedSensor())}
            payload={props.sensors}
            labelFn={sensorName}
            onSelect={(sensor: SensorDTO) => setPickedSensorId(sensor.id ?? undefined)}
          />
        </div>
      </div>
      <Switch>
        <Match when={state().loading}>
          <p class="p-6 text-center text-gray-500 dark:text-gray-400">Loading…</p>
        </Match>
        <Match when={state().error}>
          <p class="p-6 text-center text-red-600">Could not load historical data.</p>
        </Match>
        <Match when={state().measurements.length === 0}>
          <p class="p-6 text-center text-gray-500 dark:text-gray-400">No readings in this {HOURS} hour window.</p>
        </Match>
        <Match when={true}>
          <ChartLazy options={chartOptions()} />
        </Match>
      </Switch>
    </div>
  );
}
