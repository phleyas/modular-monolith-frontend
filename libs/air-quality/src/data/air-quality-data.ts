import { Configuration, LocationsApi, MeasurementsApi, SensorsApi } from '@frontend/open-api';

const basePath: string =
  import.meta.env['VITE_API_BASE_URL'] ??
  (import.meta.env.DEV ? 'http://localhost:5000' : 'https://api.ignaciokoestner.de');
const configuration = new Configuration({ basePath });
const locationsApi = new LocationsApi(configuration);
const sensorsApi = new SensorsApi(configuration);
const measurementsApi = new MeasurementsApi(configuration);

export const getLocations = async (city: string, country: string) =>
  (await locationsApi.getLocations({ city, country })).locations ?? [];

export const getSensors = async (locationId: number) => (await sensorsApi.getSensors({ locationId })).sensors ?? [];

export const getHourlyMeasurements = async (sensorId: number, hours: number, to?: Date) =>
  (await measurementsApi.getMeasurements({ sensorId, hours, to })).measurements ?? [];
