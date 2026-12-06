import { Configuration, LocationsApi, MeasurementsApi, SensorsApi } from '@frontend/open-api';

const basePath: string =
  import.meta.env['VITE_API_BASE_URL'] ??
  (import.meta.env.DEV ? 'http://localhost:5000' : 'https://api.ignaciokoestner.de');

const configuration = new Configuration({ basePath });

export const locationsApi = new LocationsApi(configuration);
export const sensorsApi = new SensorsApi(configuration);
export const measurementsApi = new MeasurementsApi(configuration);
