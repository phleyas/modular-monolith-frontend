import 'reflect-metadata';
import {
  HourlyMeasurementDTO,
  LocationDTO,
  LocationsApi,
  MeasurementsApi,
  SensorDTO,
  SensorsApi,
} from '@frontend/open-api';
import { container, inject, injectable } from 'tsyringe';
import { cached } from './cached';

@injectable()
export class AirQualityData {
  constructor(
    @inject(LocationsApi) private readonly locationsApi: LocationsApi,
    @inject(SensorsApi) private readonly sensorsApi: SensorsApi,
    @inject(MeasurementsApi) private readonly measurementsApi: MeasurementsApi
  ) {}

  getLocations(city: string, country: string): Promise<LocationDTO[]> {
    return cached(
      'locations',
      `${city}|${country}`,
      async () => (await this.locationsApi.getLocations({ city, country })).locations ?? []
    );
  }

  getSensors(locationId: number): Promise<SensorDTO[]> {
    return cached(
      'sensors',
      String(locationId),
      async () => (await this.sensorsApi.getSensors({ locationId })).sensors ?? []
    );
  }

  async getHourlyMeasurements(sensorId: number, hours: number, to?: Date): Promise<HourlyMeasurementDTO[]> {
    return (await this.measurementsApi.getMeasurements({ sensorId, hours, to })).measurements ?? [];
  }
}

const data = () => container.resolve(AirQualityData);
export const getLocations: AirQualityData['getLocations'] = (...args) => data().getLocations(...args);
export const getSensors: AirQualityData['getSensors'] = (...args) => data().getSensors(...args);
export const getHourlyMeasurements: AirQualityData['getHourlyMeasurements'] = (...args) =>
  data().getHourlyMeasurements(...args);
