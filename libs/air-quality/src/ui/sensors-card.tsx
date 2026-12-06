import { SensorDTO } from '@frontend/open-api';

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

export function SensorsCard({ sensors }: Readonly<{ sensors: SensorDTO[] }>) {
  return (
    <div className="w-full h-full p-2 bg-white border border-gray-200 rounded-lg shadow-sm dark:bg-gray-800 dark:border-gray-700">
      <dl className="max-w-md mx-auto text-gray-900 dark:text-white">
        {sensors.map(sensor => (
          <div
            key={sensor.id}
            className="grid grid-cols-3 gap-y-2 md:gap-x-8 py-3 border-b border-gray-200 dark:border-gray-700 last:border-b-0">
            <div className="flex flex-col">
              <dt className="mb-1 text-gray-500 dark:text-gray-400">Name</dt>
              <dd className="text-md font-semibold whitespace-nowrap">{sensor.parameter?.displayName}</dd>
            </div>
            <div className="flex flex-col">
              <dt className="mb-1 text-gray-500 dark:text-gray-400">Latest</dt>
              <dd className="text-md font-semibold">{formatNumber(sensor.latest?.value, 2)}</dd>
            </div>
            <div className="flex flex-col">
              <dt className="mb-1 text-gray-500 dark:text-gray-400 whitespace-nowrap">Healthy range</dt>
              <dd className="text-md font-semibold">{healthyRange(sensor)}</dd>
            </div>
          </div>
        ))}
      </dl>
    </div>
  );
}
