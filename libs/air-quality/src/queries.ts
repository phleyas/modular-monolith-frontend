import type { HourlyMeasurementDTO, LocationDTO, SensorDTO } from '@frontend/open-api';
import { Query } from '@effect/ui';
import { Effect, Schema } from 'effect';
import { AirQualityApi, ApiError } from './api';

// The DTOs are generated types, so the results are trusted as the API returns them.
const Typed = <T>() => Schema.declare((_u: unknown): _u is T => true);

export class GetLocations extends Query.Service<GetLocations>()('air-quality/GetLocations', {
  args: { city: Schema.String, country: Schema.String },
  success: Schema.Array(Typed<LocationDTO>()),
  error: ApiError,
  staleTime: '5 minutes',
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* AirQualityApi;
      return ({ city, country }) => api.getLocations(city, country);
    })
  );
}

export class GetSensors extends Query.Service<GetSensors>()('air-quality/GetSensors', {
  args: { locationId: Schema.Number },
  success: Schema.Array(Typed<SensorDTO>()),
  error: ApiError,
  staleTime: '5 minutes',
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* AirQualityApi;
      return ({ locationId }) => api.getSensors(locationId);
    })
  );
}

export class GetMeasurements extends Query.Service<GetMeasurements>()('air-quality/GetMeasurements', {
  args: { sensorId: Schema.Number, hours: Schema.Number, to: Schema.NullOr(Schema.Number) },
  success: Schema.Array(Typed<HourlyMeasurementDTO>()),
  error: ApiError,
  staleTime: '5 minutes',
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* AirQualityApi;
      return ({ sensorId, hours, to }) => api.getMeasurements(sensorId, hours, to === null ? undefined : new Date(to));
    })
  );
}
