import 'reflect-metadata';
import { container } from 'tsyringe';
import { Configuration, LocationsApi, MeasurementsApi, SensorsApi } from '@frontend/open-api';

export function registerApiClients(): void {
  const basePath: string =
    import.meta.env['VITE_API_BASE_URL'] ??
    (import.meta.env.DEV ? 'http://localhost:5000' : 'https://api.ignaciokoestner.de');

  const configuration = new Configuration({ basePath });

  container.register(LocationsApi, { useValue: new LocationsApi(configuration) });
  container.register(SensorsApi, { useValue: new SensorsApi(configuration) });
  container.register(MeasurementsApi, { useValue: new MeasurementsApi(configuration) });
}
