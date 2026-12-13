import { SensorDTO } from '@frontend/open-api';
import { For } from 'solid-js';

const HEALTHY_RANGES: Record<string, string> = {
  no2: '0-40 µg/m³',
  pm10: '0-35 µg/m³',
  pm25: '0-20 µg/m³',
  o3: '0-120 µg/m³',
  relativehumidity: '40-60 %',
};

const healthyRange = (sensor: SensorDTO) => {
  const key = sensor.parameter?.name?.toLowerCase();
  return (key && HEALTHY_RANGES[key]) || 'n/a';
};

export const formatNumber = (value: number | null | undefined, maxFractionDigits: number) =>
  value == null ? '' : value.toLocaleString('en-US', { maximumFractionDigits: maxFractionDigits });

export function SensorsCard(props: Readonly<{ sensors: SensorDTO[] }>) {
  return (
    <div class="w-full h-full p-2 bg-white border border-gray-200 rounded-lg shadow-sm dark:bg-gray-800 dark:border-gray-700">
      <dl class="max-w-md mx-auto text-gray-900 dark:text-white">
        <For each={props.sensors}>
          {sensor => (
            <div class="grid grid-cols-3 gap-y-2 md:gap-x-8 py-3 border-b border-gray-200 dark:border-gray-700 last:border-b-0">
              <div class="flex flex-col">
                <dt class="mb-1 text-gray-500 dark:text-gray-400">Name</dt>
                <dd class="text-md font-semibold whitespace-nowrap">{sensor.parameter?.displayName}</dd>
              </div>
              <div class="flex flex-col">
                <dt class="mb-1 text-gray-500 dark:text-gray-400">Latest</dt>
                <dd class="text-md font-semibold">{formatNumber(sensor.latest?.value, 2)}</dd>
              </div>
              <div class="flex flex-col">
                <dt class="mb-1 text-gray-500 dark:text-gray-400 whitespace-nowrap">Healthy range</dt>
                <dd class="text-md font-semibold">{healthyRange(sensor)}</dd>
              </div>
            </div>
          )}
        </For>
      </dl>
    </div>
  );
}
