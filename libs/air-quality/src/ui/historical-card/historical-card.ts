import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Chart } from '@frontend/shared';
import { HourlyMeasurementDTO, SensorDTO } from '@frontend/open-api';
import { ApexOptions } from 'apexcharts';
import { catchError, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';
import { MeasurementsDataService } from '../../data/measurements-data.service';
import { ChartBuilder } from '../dashboard/chart-builder';

interface HistoryState {
  loading: boolean;
  error: boolean;
  measurements: HourlyMeasurementDTO[];
}

const HOURS = 8;
const STALE_AFTER_MS = 2 * 60 * 60 * 1000;

@Component({
  selector: 'historical-card',
  imports: [Chart, DatePipe],
  templateUrl: './historical-card.html',
  styleUrl: './historical-card.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HistoricalCard {
  private readonly measurementsDataService = inject(MeasurementsDataService);

  public readonly sensors = input<SensorDTO[]>([]);
  public readonly hours = HOURS;

  private readonly pickedSensorId = signal<number | undefined>(undefined);

  public readonly selectedSensorId = computed(() => {
    const sensors = this.sensors();
    const picked = this.pickedSensorId();
    return sensors.some(s => s.id === picked) ? picked : sensors[0]?.id;
  });

  public readonly selectedSensor = computed(() => this.sensors().find(s => s.id === this.selectedSensorId()));

  // Sensors can stop reporting, so the window ends at the last reading instead of "now".
  public readonly lastReading = computed(() => this.selectedSensor()?.datetimeLast?.utc ?? undefined);

  public readonly isStale = computed(() => {
    const last = this.lastReading();
    return !!last && Date.now() - new Date(last).getTime() > STALE_AFTER_MS;
  });

  private readonly request = computed(() => ({ sensorId: this.selectedSensorId(), to: this.lastReading() }));

  private readonly state = toSignal(
    toObservable(this.request).pipe(
      distinctUntilChanged((a, b) => a.sensorId === b.sensorId && a.to === b.to),
      switchMap(({ sensorId, to }) =>
        sensorId == null
          ? of<HistoryState>({ loading: false, error: false, measurements: [] })
          : this.measurementsDataService.getHourlyMeasurements(sensorId, HOURS, to).pipe(
              map<HourlyMeasurementDTO[], HistoryState>(measurements => ({
                loading: false,
                error: false,
                measurements,
              })),
              catchError(() => of<HistoryState>({ loading: false, error: true, measurements: [] })),
              startWith<HistoryState>({ loading: true, error: false, measurements: [] })
            )
      )
    ),
    { initialValue: { loading: false, error: false, measurements: [] } as HistoryState }
  );

  public readonly loading = computed(() => this.state().loading);
  public readonly error = computed(() => this.state().error);
  public readonly measurements = computed(() => this.state().measurements);

  public readonly chartOptions = computed<ApexOptions>(() => {
    const sensor = this.selectedSensor();
    const points = this.measurements()
      .filter(m => typeof m.value === 'number' && m.period?.datetimeTo?.utc)
      .map(m => ({ x: new Date(m.period?.datetimeTo?.utc as string).getTime(), y: m.value as number }));
    const units = sensor?.parameter?.units ?? '';

    const options = new ChartBuilder()
      .setChartType('area')
      .setSeries([{ name: sensor?.parameter?.displayName ?? sensor?.parameter?.name ?? '', data: points }])
      .setTheme()
      .build();

    return {
      ...options,
      chart: { ...options.chart, toolbar: { show: false }, zoom: { enabled: false } },
      stroke: { curve: 'smooth', width: 2 },
      dataLabels: { enabled: false },
      xaxis: { type: 'datetime', labels: { datetimeUTC: false } },
      yaxis: { labels: { formatter: (v: number) => v.toFixed(1) }, title: { text: units } },
      tooltip: { x: { format: 'HH:mm' } },
    };
  });

  onSensorChange(event: Event) {
    this.pickedSensorId.set(Number((event.target as HTMLSelectElement).value));
  }
}
