import { Component, Head, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import type { HourlyMeasurementDTO, LocationDTO, SensorDTO } from '@frontend/open-api';
import { Button, Chart, Dropdown, Input, Spinner, Table, td, type Column } from '@frontend/shared';
import type { ApexOptions } from 'apexcharts';
import { Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { ChartBuilder } from './chart-builder';
import { GetLocations, GetMeasurements, GetSensors } from './queries';

export const Page = Schema.Literals(['dashboard', 'sensors', 'locations']);
export type Page = typeof Page.Type;

const Message = UiSchema.TaggedEnum({
  SetCity: { city: Schema.String },
  SetCountry: { country: Schema.String },
  Search: {},
  ChoseLocation: { id: Schema.Number },
  ChoseSensor: { id: Schema.Number },
});
type Msg = typeof Message.Type;

const PATTERN = /^[A-Za-zÄÖÜäöüß ]+$/;
const HOURS = 8;
const STALE_AFTER_MS = 2 * 60 * 60 * 1000;
const HEALTHY_RANGES: Record<string, string> = {
  no2: '0-40 µg/m³',
  pm10: '0-35 µg/m³',
  pm25: '0-20 µg/m³',
  o3: '0-120 µg/m³',
  relativehumidity: '40-60 %',
};

const num = (v: number | null | undefined, max: number) =>
  v == null ? '' : v.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: max });
const when = (d: Date | null | undefined, opts: Intl.DateTimeFormatOptions) =>
  d ? new Date(d).toLocaleString(undefined, opts) : '';
const SHORT: Intl.DateTimeFormatOptions = { dateStyle: 'short', timeStyle: 'short' };

const Model = Schema.Struct({
  city: Schema.String,
  country: Schema.String,
  searched: Schema.Struct({ city: Schema.String, country: Schema.String }),
  chosenLocation: Schema.NullOr(Schema.Number),
  chosenSensor: Schema.NullOr(Schema.Number),
});

type Locations = ReadonlyArray<LocationDTO>;
type Sensors = ReadonlyArray<SensorDTO>;

// The chosen location is derived: the user's pick if it is still listed, else the first one.
const locationId = (locations: Locations, chosen: number | null) =>
  (locations.find(l => l.id === chosen) ?? locations[0])?.id ?? null;
const sensorFor = (sensors: Sensors, chosen: number | null) => sensors.find(s => s.id === chosen) ?? sensors[0];

const successOr = <A>(r: AsyncResult.AsyncResult<ReadonlyArray<A>, unknown>): ReadonlyArray<A> =>
  AsyncResult.isSuccess(r) ? r.value : [];

const locationOptions = (locations: Locations) =>
  locations
    .filter(l => l.id)
    .map(l => ({
      id: l.id as number,
      label: `${[l.name, l.locality, l.country?.name].filter(Boolean).join(', ')} [${l.sensors?.length ?? 0}]`,
    }));

export const AirQualityNoDeps = Html.component({
  name: 'AirQuality',
  props: Schema.Struct({ page: Page }),
  model: Model,
  message: Message,
  queries: {
    locations: {
      query: GetLocations,
      // Disabled while the typed text differs from the searched text, which clears the lists like a reset would.
      args: ({ model }) =>
        model.city === model.searched.city && model.country === model.searched.country && model.city.trim() && model.country.trim()
          ? model.searched
          : undefined,
    },
    sensors: {
      query: GetSensors,
      args: ({ props, model, queries }) => {
        if (props.page === 'locations') return undefined;
        const id = locationId(successOr(queries.locations), model.chosenLocation);
        return id === null ? undefined : { locationId: id };
      },
    },
    measurements: {
      query: GetMeasurements,
      args: ({ props, model, queries }) => {
        if (props.page !== 'dashboard') return undefined;
        const sensor = sensorFor(successOr(queries.sensors), model.chosenSensor);
        if (sensor?.id == null) return undefined;
        const last = sensor.datetimeLast?.utc;
        return { sensorId: sensor.id, hours: HOURS, to: last ? new Date(last).getTime() : null };
      },
    },
  },
}).make({
  init: () => ({
    city: 'Cologne',
    country: 'Germany',
    searched: { city: 'Cologne', country: 'Germany' },
    chosenLocation: null,
    chosenSensor: null,
  }),
  update: ($, message) =>
    Message.match(message, {
      SetCity: ({ city }) => $.evolve({ city, chosenLocation: null }),
      SetCountry: ({ country }) => $.evolve({ country, city: '', chosenLocation: null }),
      Search: () => $.evolve({ searched: { city: $.model.city, country: $.model.country } }),
      ChoseLocation: ({ id }) => $.evolve({ chosenLocation: id, chosenSensor: null }),
      ChoseSensor: ({ id }) => $.evolve({ chosenSensor: id }),
    }),
  head: ({ props }) => [
    Head.title(
      { dashboard: 'Köstner - Air quality - Dashboard', sensors: 'Köstner - Air quality - Sensors', locations: 'Köstner - Air quality - Locations' }[
        props.page
      ]
    ),
  ],
  view: (h, model) => {
    const page = h.props.page;
    const locationsResult = h.queries.locations;
    const locations = successOr(locationsResult);
    const sensors = successOr(h.queries.sensors);
    const loadingLocations = AsyncResult.isInitial(locationsResult)
      ? model.city === model.searched.city && model.country === model.searched.country && !!model.city.trim() && !!model.country.trim()
      : AsyncResult.isWaiting(locationsResult);
    const loadingSensors = page !== 'locations' && (AsyncResult.isWaiting(h.queries.sensors) || (AsyncResult.isInitial(h.queries.sensors) && locations.length > 0));
    const loading = loadingLocations || loadingSensors;
    const spinner = loading && Spinner(h);

    const countryInput = Input(h, { value: model.country, placeholder: 'Country', pattern: PATTERN, onInput: country => Message.SetCountry({ country }) });
    const cityInput = (commit: 'blur' | 'enter') =>
      Input(h, {
        value: model.city,
        placeholder: 'City',
        pattern: PATTERN,
        onInput: city => Message.SetCity({ city }),
        onEnter: Message.Search(),
        ...(commit === 'blur' ? { onBlur: Message.Search() } : {}),
      });

    const options = locationOptions(locations);
    const chosenId = locationId(locations, model.chosenLocation);
    const picker = h.div.class('grid grid-cols-1 md:grid-cols-2 gap-4 pb-4').children(
      h.div.class('grid grid-cols-1 md:grid-cols-2 gap-4').children(countryInput, cityInput('blur')),
      h.div.children(
        Dropdown(h, {
          id: 'locations-menu',
          label: options.find(o => o.id === chosenId)?.label ?? 'Select location',
          disabled: loading || !model.city.trim() || !model.country.trim() || locations.length === 0,
          items: options.map(o => ({ key: String(o.id), label: o.label, msg: Message.ChoseLocation({ id: o.id }) })),
        })
      )
    );

    if (page === 'locations') {
      const columns: ReadonlyArray<Column<LocationDTO, Msg>> = [
        { header: 'Name', cell: (h, r) => h.td.class(td).children(r.name ?? '') },
        { header: 'Locality', cell: (h, r) => h.td.class(td).children(r.locality ?? '') },
        { header: 'Country', cell: (h, r) => h.td.class(td).children(r.country?.name ?? '') },
        { header: 'Latitude', cell: (h, r) => h.td.class(td).children(String(r.coordinates?.latitude ?? '')) },
        { header: 'Longitude', cell: (h, r) => h.td.class(td).children(String(r.coordinates?.longitude ?? '')) },
        { header: 'Last measurement', cell: (h, r) => h.td.class(td).children(String(r.datetimeLast?.local ?? '')) },
        { header: 'Sensors', cell: (h, r) => h.td.class(td).children(String(r.sensors?.length ?? '')) },
      ];
      return h.div(
        h.div.class('flex flex-col md:flex-row gap-4 pb-2').children(
          countryInput,
          cityInput('enter'),
          Button(h, 'Search', Message.Search(), loadingLocations || !model.city.trim() || !model.country.trim())
        ),
        Table(h, columns, locations),
        spinner
      );
    }

    if (page === 'sensors') {
      const columns: ReadonlyArray<Column<SensorDTO, Msg>> = [
        { header: 'Name', cell: (h, r) => h.td.class(td).children(r.name ?? '') },
        { header: 'First Datetime', cell: (h, r) => h.td.class(td).children(when(r.datetimeFirst?.local, SHORT)) },
        { header: 'Last Datetime', cell: (h, r) => h.td.class(td).children(when(r.datetimeLast?.local, SHORT)) },
        { header: 'Latest', cell: (h, r) => h.td.class(td).children(num(r.latest?.value, 3)) },
        { header: 'Description', cell: (h, r) => h.td.class(td).children(r.parameter?.description ?? '') },
        { header: 'Parameter', cell: (h, r) => h.td.class(td).children(r.parameter?.displayName ?? '') },
      ];
      return h.div(picker, Table(h, columns, sensors), spinner);
    }

    const card = 'w-full h-full p-2 bg-white border border-gray-200 rounded-lg shadow-sm dark:bg-gray-800 dark:border-gray-700';
    const radial: ApexOptions = new ChartBuilder()
      .setChartType('radialBar')
      .setSeries(sensors.map(s => s.latest?.value).filter((v): v is number => typeof v === 'number' && Number.isFinite(v)))
      .setPlotOptions(sensors.map(s => s.parameter?.units || ''))
      .setResponsive()
      .setTheme()
      .setLabels(sensors.map(s => s.parameter?.name ?? 'n/a'))
      .build();

    const sensorsCard = h.div.class(card).children(
      h.dl.class('max-w-md mx-auto text-gray-900 dark:text-white').children(
        sensors.map(s =>
          h.div
            .key(String(s.id))
            .class('grid grid-cols-3 gap-y-2 md:gap-x-8 py-3 border-b border-gray-200 dark:border-gray-700 last:border-b-0')
            .children(
              h.div.class('flex flex-col').children(h.dt.class('mb-1 text-gray-500 dark:text-gray-400').children('Name'), h.dd.class('text-md font-semibold whitespace-nowrap').children(s.parameter?.displayName ?? '')),
              h.div.class('flex flex-col').children(h.dt.class('mb-1 text-gray-500 dark:text-gray-400').children('Latest'), h.dd.class('text-md font-semibold').children(num(s.latest?.value, 2))),
              h.div.class('flex flex-col').children(h.dt.class('mb-1 text-gray-500 dark:text-gray-400 whitespace-nowrap').children('Healthy range'), h.dd.class('text-md font-semibold').children(HEALTHY_RANGES[s.parameter?.name?.toLowerCase() ?? ''] ?? 'n/a'))
            )
        )
      )
    );

    return h.div(
      picker,
      h.div.class('grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch').children(
        sensors.length > 0 && h.div.class(card).children(Chart(h, radial)),
        sensors.length > 0 && sensorsCard,
        sensors.length > 0 && h.div.class('md:col-span-2').children(historical(h, h.queries.measurements, sensors, model.chosenSensor, card))
      ),
      spinner
    );
  },
});

type Measurements = AsyncResult.AsyncResult<ReadonlyArray<HourlyMeasurementDTO>, unknown>;

const historical = (h: Html.H<Msg>, result: Measurements, sensors: Sensors, chosen: number | null, card: string) => {
  const sensor = sensorFor(sensors, chosen);
  const last = sensor?.datetimeLast?.utc ?? undefined;
  const stale = !!last && Date.now() - new Date(last).getTime() > STALE_AFTER_MS;
  const measurements = successOr(result);
  const points = measurements
    .filter(m => typeof m.value === 'number' && m.period?.datetimeTo?.utc)
    .map(m => ({ x: new Date(m.period?.datetimeTo?.utc as Date).getTime(), y: m.value as number }));
  const units = sensor?.parameter?.units ?? '';
  const base = new ChartBuilder()
    .setChartType('area')
    .setSeries([{ name: sensor?.parameter?.displayName ?? sensor?.parameter?.name ?? '', data: points }])
    .setTheme()
    .build();
  const options: ApexOptions = {
    ...base,
    chart: { ...base.chart, toolbar: { show: false }, zoom: { enabled: false } },
    stroke: { curve: 'smooth', width: 2 },
    dataLabels: { enabled: false },
    xaxis: { type: 'datetime', labels: { datetimeUTC: false } },
    yaxis: { labels: { formatter: (v: number) => v.toFixed(1) }, title: { text: units } },
    tooltip: { x: { format: 'HH:mm' } },
  };
  const note = 'p-6 text-center text-gray-500 dark:text-gray-400';
  const message = (text: string, cls = note) => h.p.class(cls).children(text);
  let body;
  if (AsyncResult.isFailure(result)) body = message('Could not load historical data.', 'p-6 text-center text-red-600');
  else if (!AsyncResult.isSuccess(result) || AsyncResult.isWaiting(result)) body = message('Loading…');
  else if (measurements.length === 0) body = message(`No readings in this ${HOURS} hour window.`);
  else body = Chart(h, options);
  return h.div.class(card).children(
    h.div.class('flex items-center justify-between gap-2 px-2 pt-1').children(
      h.div.children(
        h.h3.class('text-md font-semibold text-gray-900 dark:text-white').children(`Last ${HOURS} hours`),
        stale && h.p.class('text-xs text-amber-600 dark:text-amber-400').children(`Last reading ${when(last ? new Date(last) : undefined, { dateStyle: 'medium', timeStyle: 'medium' })}`)
      ),
      h.select
        .attr('aria-label', 'Sensor')
        .class('bg-gray-50 border border-gray-300 text-gray-900 text-sm rounded-lg p-1.5 dark:bg-gray-700 dark:border-gray-600 dark:text-white')
        .value(String(sensor?.id ?? ''))
        .on('change', ({ value }) => Message.ChoseSensor({ id: Number(value) }))
        .children(sensors.map(s => h.option.key(String(s.id)).attr('value', String(s.id)).children(s.parameter?.displayName ?? s.parameter?.name ?? '')))
    ),
    body
  );
};

export const AirQuality = AirQualityNoDeps.pipe(Component.provide([GetLocations.layer, GetSensors.layer, GetMeasurements.layer]));
