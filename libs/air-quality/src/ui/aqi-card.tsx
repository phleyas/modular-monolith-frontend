import { SensorDTO } from '@frontend/open-api';
import { Card } from '@frontend/shared';

// [cLow, cHigh, iLow, iHigh] per category, US EPA breakpoints in µg/m³.
const BREAKPOINTS: Record<string, number[][]> = {
  pm25: [
    [0, 12, 0, 50],
    [12.1, 35.4, 51, 100],
    [35.5, 55.4, 101, 150],
    [55.5, 150.4, 151, 200],
    [150.5, 250.4, 201, 300],
    [250.5, 500.4, 301, 500],
  ],
  pm10: [
    [0, 54, 0, 50],
    [55, 154, 51, 100],
    [155, 254, 101, 150],
    [255, 354, 151, 200],
    [355, 424, 201, 300],
    [425, 604, 301, 500],
  ],
};

const CATEGORIES = [
  { max: 50, label: 'Good', color: 'bg-green-500' },
  { max: 100, label: 'Moderate', color: 'bg-yellow-400' },
  { max: 150, label: 'Unhealthy for Sensitive Groups', color: 'bg-orange-500' },
  { max: 200, label: 'Unhealthy', color: 'bg-red-600' },
  { max: 300, label: 'Very Unhealthy', color: 'bg-purple-600' },
  { max: Infinity, label: 'Hazardous', color: 'bg-red-900' },
];

export const subIndex = (pollutant: string, concentration: number) => {
  const rows = BREAKPOINTS[pollutant];
  if (!rows) return undefined;
  const row = rows.find(([, high]) => concentration <= high);
  if (!row) return 500;
  const [cLow, cHigh, iLow, iHigh] = row;
  return Math.round(((iHigh - iLow) / (cHigh - cLow)) * (Math.max(concentration, cLow) - cLow) + iLow);
};

// The overall AQI is the highest sub-index; only PM2.5 and PM10 are µg/m³-native, so other pollutants are ignored.
export const computeAqi = (sensors: SensorDTO[]) => {
  const values = sensors.flatMap(s => {
    const value = s.latest?.value;
    const name = s.parameter?.name?.toLowerCase() ?? '';
    const index = typeof value === 'number' && Number.isFinite(value) ? subIndex(name, value) : undefined;
    return index === undefined ? [] : [{ name: s.parameter?.displayName ?? name, index }];
  });
  return values.length ? values.reduce((a, b) => (b.index > a.index ? b : a)) : undefined;
};

export function AqiCard({ sensors }: Readonly<{ sensors: SensorDTO[] }>) {
  const aqi = computeAqi(sensors);
  const category = aqi && CATEGORIES.find(c => aqi.index <= c.max);
  return (
    <Card>
      <div className="flex flex-col items-center justify-center h-full py-4 text-gray-900 dark:text-white">
        <h2 className="mb-2 text-gray-500 dark:text-gray-400">Air Quality Index</h2>
        {aqi && category ? (
          <>
            <span
              className={`${category.color} flex items-center justify-center w-28 h-28 rounded-full text-4xl font-bold text-white`}
              aria-label={`AQI ${aqi.index}`}>
              {aqi.index}
            </span>
            <p className="mt-3 text-lg font-semibold">{category.label}</p>
            <p className="text-sm text-gray-500 dark:text-gray-400">Dominant pollutant: {aqi.name}</p>
          </>
        ) : (
          <p>n/a</p>
        )}
      </div>
    </Card>
  );
}
