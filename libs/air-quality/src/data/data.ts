import { HourlyMeasurementDTO, LocationDTO, SensorDTO } from '@frontend/open-api';
import { locationsApi, measurementsApi, sensorsApi } from './api';
import { cached } from './cached';

export const getLocations = (city: string, country: string): Promise<LocationDTO[]> =>
  cached(
    'locations',
    `${city}|${country}`,
    async () => (await locationsApi.getLocations({ city, country })).locations ?? []
  );

export const getSensors = (locationId: number): Promise<SensorDTO[]> =>
  cached('sensors', String(locationId), async () => (await sensorsApi.getSensors({ locationId })).sensors ?? []);

export async function getHourlyMeasurements(
  sensorId: number,
  hours: number,
  to?: Date
): Promise<HourlyMeasurementDTO[]> {
  return (await measurementsApi.getMeasurements({ sensorId, hours, to })).measurements ?? [];
}
