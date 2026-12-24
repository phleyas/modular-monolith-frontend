import {
  Configuration,
  HourlyMeasurementDTO,
  LocationDTO,
  LocationsApi,
  MapApi,
  MapPointDTO,
  MeasurementsApi,
  SensorDTO,
  SensorsApi,
} from '@frontend/open-api';
import { Config, Context, Duration, Effect, Layer, Schedule, Schema } from 'effect';

export class AirQualityApiError extends Schema.TaggedError<AirQualityApiError, { readonly brand: unique symbol }>()(
  'AirQualityApiError',
  {
    operation: Schema.String,
    cause: Schema.Defect(),
  }
) {}

export class AirQualityConfig extends Context.Service<AirQualityConfig, { readonly basePath: string }>()(
  '@app/AirQualityConfig'
) {
  static readonly layer = Layer.effect(
    AirQualityConfig,
    Effect.gen(function* () {
      const basePath = yield* Config.String('VITE_API_BASE_URL').pipe(
        Config.withDefault(import.meta.env.DEV ? 'http://localhost:5000' : 'https://api.ignaciokoestner.de')
      );
      return { basePath };
    })
  );
  static readonly testLayer = Layer.succeed(AirQualityConfig, { basePath: 'http://test.invalid' });
}

export class AirQualityData extends Context.Service<
  AirQualityData,
  {
    readonly getLocations: (city: string, country: string) => Effect.Effect<LocationDTO[], AirQualityApiError>;
    readonly getSensors: (locationId: number) => Effect.Effect<SensorDTO[], AirQualityApiError>;
    readonly getMap: Effect.Effect<MapPointDTO[], AirQualityApiError>;
    readonly getHourlyMeasurements: (
      sensorId: number,
      hours: number,
      to?: Date
    ) => Effect.Effect<HourlyMeasurementDTO[], AirQualityApiError>;
  }
>()('@app/AirQualityData') {}

const retryPolicy = { schedule: Schedule.exponential('200 millis'), times: 2 };

export const AirQualityDataLive = Layer.effect(
  AirQualityData,
  Effect.gen(function* () {
    const { basePath } = yield* AirQualityConfig;
    const configuration = new Configuration({ basePath });
    const locationsApi = new LocationsApi(configuration);
    const sensorsApi = new SensorsApi(configuration);
    const measurementsApi = new MeasurementsApi(configuration);
    const mapApi = new MapApi(configuration);

    const call = <A>(operation: string, run: () => Promise<A>) =>
      Effect.tryPromise({
        try: run,
        catch: cause => new AirQualityApiError({ operation, cause }),
      }).pipe(
        Effect.timeout(Duration.seconds(10)),
        Effect.catchTag('TimeoutError', cause => Effect.fail(new AirQualityApiError({ operation, cause }))),
        Effect.retry(retryPolicy)
      );

    return AirQualityData.of({
      getLocations: Effect.fn('AirQualityData.getLocations')(function* (city: string, country: string) {
        const r = yield* call('getLocations', () => locationsApi.getLocations({ city, country }));
        return r.locations ?? [];
      }),
      getSensors: Effect.fn('AirQualityData.getSensors')(function* (locationId: number) {
        const r = yield* call('getSensors', () => sensorsApi.getSensors({ locationId }));
        return r.sensors ?? [];
      }),
      getMap: call('getMap', () => mapApi.getMap()).pipe(
        Effect.map(r => r.points ?? []),
        Effect.withSpan('AirQualityData.getMap')
      ),
      getHourlyMeasurements: Effect.fn('AirQualityData.getHourlyMeasurements')(function* (
        sensorId: number,
        hours: number,
        to?: Date
      ) {
        const r = yield* call('getHourlyMeasurements', () => measurementsApi.getMeasurements({ sensorId, hours, to }));
        return r.measurements ?? [];
      }),
    });
  })
).pipe(Layer.provide(AirQualityConfig.layer));
