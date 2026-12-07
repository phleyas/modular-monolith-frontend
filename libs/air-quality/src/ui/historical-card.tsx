import { useAtomValue } from '@effect/atom-react';
import { ChartLazy, Dropdown, usePrefersDark } from '@frontend/shared';
import { HourlyMeasurementDTO, SensorDTO } from '@frontend/open-api';
import { ApexOptions } from 'apexcharts';
import * as AsyncResult from 'effect/reactivity/AsyncResult';
import { useMemo, useState } from 'react';
import { historyAtom, HOURS } from '../state/air-quality-atoms';
import { ChartBuilder } from './chart-builder';

interface HistoryState {
  loading: boolean;
  error: boolean;
  measurements: HourlyMeasurementDTO[];
}

const sensorName = (s?: SensorDTO) => s?.parameter?.displayName ?? s?.parameter?.name ?? '';

const STALE_AFTER_MS = 2 * 60 * 60 * 1000;

export function HistoricalCard({ sensors, className }: Readonly<{ sensors: SensorDTO[]; className?: string }>) {
  const [pickedSensorId, setPickedSensorId] = useState<number>();

  const selectedSensor = sensors.find(s => s.id === pickedSensorId) ?? sensors[0];
  const selectedSensorId = selectedSensor?.id;
  // Sensors can stop reporting, so the window ends at the last reading instead of "now".
  const lastReading = selectedSensor?.datetimeLast?.utc ?? undefined;
  const lastReadingMs = lastReading?.getTime();
  const [mountedAt] = useState(Date.now);
  const isStale = lastReadingMs !== undefined && mountedAt - lastReadingMs > STALE_AFTER_MS;

  const result = useAtomValue(historyAtom(selectedSensorId ?? undefined, lastReadingMs));
  const state: HistoryState = {
    loading: !AsyncResult.isNotInitial(result),
    error: AsyncResult.isFailure(result),
    measurements: AsyncResult.getOrElse(result, (): HourlyMeasurementDTO[] => []),
  };

  const dark = usePrefersDark();
  const chartOptions = useMemo<ApexOptions>(() => {
    const points = state.measurements
      .filter(m => typeof m.value === 'number' && m.period?.datetimeTo?.utc)
      .map(m => ({ x: (m.period?.datetimeTo?.utc as Date).getTime(), y: m.value as number }));
    const units = selectedSensor?.parameter?.units ?? '';

    const options = new ChartBuilder()
      .setChartType('area')
      .setSeries([
        { name: selectedSensor?.parameter?.displayName ?? selectedSensor?.parameter?.name ?? '', data: points },
      ])
      .setTheme(dark)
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
  }, [state.measurements, selectedSensor, dark]);

  let body;
  if (state.loading) {
    body = <p className="p-6 text-center text-gray-500 dark:text-gray-400">Loading…</p>;
  } else if (state.error) {
    body = <p className="p-6 text-center text-red-600">Could not load historical data.</p>;
  } else if (state.measurements.length === 0) {
    body = <p className="p-6 text-center text-gray-500 dark:text-gray-400">No readings in this {HOURS} hour window.</p>;
  } else {
    body = <ChartLazy options={chartOptions} />;
  }

  return (
    <div
      className={`${
        className ?? ''
      } w-full h-full p-2 bg-white border border-gray-200 rounded-lg shadow-sm dark:bg-gray-800 dark:border-gray-700`}>
      <div className="flex items-center justify-between gap-2 px-2 pt-1">
        <div>
          <h3 className="text-md font-semibold text-gray-900 dark:text-white">Last {HOURS} hours</h3>
          {isStale && lastReading && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              Last reading {lastReading.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'medium' })}
            </p>
          )}
        </div>
        <div className="w-40 shrink-0">
          <Dropdown
            label={sensorName(selectedSensor)}
            payload={sensors}
            labelFn={sensorName}
            keyFn={(sensor: SensorDTO) => sensor.id ?? ''}
            onSelect={(sensor: SensorDTO) => setPickedSensorId(sensor.id ?? undefined)}
          />
        </div>
      </div>
      {body}
    </div>
  );
}
