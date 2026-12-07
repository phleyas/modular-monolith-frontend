import {
  Configuration,
  LocationsApi,
  MeasurementsApi,
  SensorsApi,
  type HourlyMeasurementDTO,
  type LocationDTO,
  type SensorDTO,
} from '@frontend/open-api';
import { Context, Effect, Layer, Schema } from 'effect';

export class ApiError extends Schema.TaggedError<ApiError>()('ApiError', { message: Schema.String }) {}

const call = <A>(f: () => Promise<A>) =>
  Effect.tryPromise({ try: f, catch: e => new ApiError({ message: String(e) }) });

export class AirQualityApi extends Context.Service<
  AirQualityApi,
  {
    getLocations(city: string, country: string): Effect.Effect<ReadonlyArray<LocationDTO>, ApiError>;
    getSensors(locationId: number): Effect.Effect<ReadonlyArray<SensorDTO>, ApiError>;
    getMeasurements(sensorId: number, hours: number, to?: Date): Effect.Effect<ReadonlyArray<HourlyMeasurementDTO>, ApiError>;
  }
>()('air-quality/AirQualityApi') {
  static readonly layer = (basePath: string) =>
    Layer.sync(AirQualityApi, () => {
      const config = new Configuration({ basePath });
      const locations = new LocationsApi(config);
      const sensors = new SensorsApi(config);
      const measurements = new MeasurementsApi(config);
      return AirQualityApi.of({
        getLocations: (city, country) =>
          call(() => locations.getLocations({ city, country })).pipe(Effect.map(r => r.locations ?? [])),
        getSensors: locationId =>
          call(() => sensors.getSensors({ locationId })).pipe(Effect.map(r => r.sensors ?? [])),
        getMeasurements: (sensorId, hours, to) =>
          call(() => measurements.getMeasurements({ sensorId, hours, ...(to ? { to } : {}) })).pipe(
            Effect.map(r => r.measurements ?? [])
          ),
      });
    });
}
