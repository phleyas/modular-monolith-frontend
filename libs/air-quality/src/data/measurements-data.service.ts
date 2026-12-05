import { inject, Injectable } from '@angular/core';
import { HourlyMeasurementDTO, MeasurementsService } from '@frontend/open-api';
import { map, Observable } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class MeasurementsDataService {
  private readonly measurementsService = inject(MeasurementsService);

  getHourlyMeasurements(sensorId: number, hours: number, to?: string): Observable<HourlyMeasurementDTO[]> {
    return this.measurementsService
      .getMeasurements(sensorId, hours, to)
      .pipe(map(response => response.measurements ?? []));
  }
}
