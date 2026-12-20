import { useAtomValue } from '@effect/atom-react';
import { Card, Chart, ChartConfig, Dropdown, usePrefersDark } from '@frontend/shared';
import { HourlyMeasurementDTO, SensorDTO } from '@frontend/open-api';
import * as AsyncResult from 'effect/reactivity/AsyncResult';
import { useMemo, useState } from 'react';
import { historyAtom, RANGES } from '../state/air-quality-atoms';

interface HistoryState {
  loading: boolean;
  error: boolean;
  measurements: HourlyMeasurementDTO[];
}

const sensorName = (s?: SensorDTO) => s?.parameter?.displayName ?? s?.parameter?.name ?? '';

const NO_MEASUREMENTS: HourlyMeasurementDTO[] = [];
const STALE_AFTER_MS = 2 * 60 * 60 * 1000;

export function HistoricalCard({ sensors, className }: Readonly<{ sensors: SensorDTO[]; className?: string }>) {
  const [pickedSensorId, setPickedSensorId] = useState<number>();
  const [hours, setHours] = useState(RANGES[0]);

  const selectedSensor = sensors.find(s => s.id === pickedSensorId) ?? sensors[0];
  const selectedSensorId = selectedSensor?.id;
  // Sensors can stop reporting, so the window ends at the last reading instead of "now".
  const lastReading = selectedSensor?.datetimeLast?.utc ?? undefined;
  const lastReadingMs = lastReading?.getTime();
  const [mountedAt] = useState(Date.now);
  const isStale = lastReadingMs !== undefined && mountedAt - lastReadingMs > STALE_AFTER_MS;

  const result = useAtomValue(historyAtom(selectedSensorId ?? undefined, lastReadingMs, hours));
  const state: HistoryState = {
    loading: !AsyncResult.isNotInitial(result),
    error: AsyncResult.isFailure(result),
    measurements: AsyncResult.getOrElse(result, () => NO_MEASUREMENTS),
  };

  const dark = usePrefersDark();
  const config = useMemo<ChartConfig>(
    () => ({
      kind: 'area',
      dark,
      name: sensorName(selectedSensor),
      unit: selectedSensor?.parameter?.units ?? '',
      points: state.measurements
        .filter(m => typeof m.value === 'number' && m.period?.datetimeTo?.utc)
        .map(m => ({ x: (m.period?.datetimeTo?.utc as Date).getTime(), y: m.value as number }))
        .sort((a, b) => a.x - b.x),
    }),
    [state.measurements, selectedSensor, dark]
  );

  let body;
  if (state.loading) {
    body = <p className="p-6 text-center text-gray-500 dark:text-gray-400">Loading…</p>;
  } else if (state.error) {
    body = <p className="p-6 text-center text-red-600">Could not load historical data.</p>;
  } else if (state.measurements.length === 0) {
    body = <p className="p-6 text-center text-gray-500 dark:text-gray-400">No readings in this {hours} hour window.</p>;
  } else {
    body = <Chart config={config} />;
  }

  return (
    <Card className={className}>
      <div className="flex items-center justify-between gap-2 px-2 pt-1">
        <div>
          <h3 className="text-md font-semibold text-gray-900 dark:text-white">Last {hours} hours</h3>
          <div className="mt-1 flex gap-1">
            {RANGES.map(h => (
              <button
                key={h}
                type="button"
                onClick={() => setHours(h)}
                className={`rounded px-2 py-0.5 text-xs ${
                  h === hours
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-100'
                }`}>
                {h}h
              </button>
            ))}
          </div>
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
    </Card>
  );
}
