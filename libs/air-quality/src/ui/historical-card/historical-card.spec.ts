import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { MeasurementsDataService } from '../../data/measurements-data.service';
import { HistoricalCard } from './historical-card';

describe('HistoricalCard', () => {
  let component: HistoricalCard;
  let fixture: ComponentFixture<HistoricalCard>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HistoricalCard],
      providers: [{ provide: MeasurementsDataService, useValue: { getHourlyMeasurements: () => of([]) } }],
    }).compileComponents();

    fixture = TestBed.createComponent(HistoricalCard);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
