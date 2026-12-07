import {
  Configuration,
  HourlyMeasurementDTO,
  LocationDTO,
  LocationsApi,
  MeasurementsApi,
  SensorDTO,
  SensorsApi,
} from '@frontend/open-api';
import { Context, Effect, Layer } from 'effect';
import { UnknownError } from 'effect/Cause';

export class AirQualityData extends Context.Service<
  AirQualityData,
  {
    getLocations: (city: string, country: string) => Effect.Effect<LocationDTO[], UnknownError>;
    getSensors: (locationId: number) => Effect.Effect<SensorDTO[], UnknownError>;
    getHourlyMeasurements: (
      sensorId: number,
      hours: number,
      to?: Date
    ) => Effect.Effect<HourlyMeasurementDTO[], UnknownError>;
  }
>()('AirQualityData') {}

export const AirQualityDataLive = Layer.sync(AirQualityData, () => {
  const basePath: string =
    import.meta.env['VITE_API_BASE_URL'] ??
    (import.meta.env.DEV ? 'http://localhost:5000' : 'https://api.ignaciokoestner.de');
  const configuration = new Configuration({ basePath });
  const locationsApi = new LocationsApi(configuration);
  const sensorsApi = new SensorsApi(configuration);
  const measurementsApi = new MeasurementsApi(configuration);

  return AirQualityData.of({
    getLocations: (city, country) =>
      Effect.tryPromise(() => locationsApi.getLocations({ city, country })).pipe(Effect.map(r => r.locations ?? [])),
    getSensors: locationId =>
      Effect.tryPromise(() => sensorsApi.getSensors({ locationId })).pipe(Effect.map(r => r.sensors ?? [])),
    getHourlyMeasurements: (sensorId, hours, to) =>
      Effect.tryPromise(() => measurementsApi.getMeasurements({ sensorId, hours, to })).pipe(
        Effect.map(r => r.measurements ?? [])
      ),
  });
});
