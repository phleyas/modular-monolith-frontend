import { Mount } from '@effect/ui';
import ApexCharts, { type ApexOptions } from 'apexcharts';
import { Effect, Schema, Stream } from 'effect';

export const NearEnd = Mount.makeStream(
  'NearEnd',
  { args: { threshold: Schema.Number } },
  (node: HTMLElement, { threshold }) =>
    Stream.fromEventListener<Event>(node, 'scroll', { passive: true }).pipe(
      Stream.filter(() => node.scrollHeight - node.scrollTop - node.clientHeight < threshold)
    )
);

const apply = (node: HTMLElement, chart: ApexCharts | undefined, options: ApexOptions) => {
  if (chart) {
    chart.updateOptions(options, false, true).catch(() => undefined);
    return chart;
  }
  const created = new ApexCharts(node, options);
  created.render().catch(() => undefined);
  return created;
};

export const DrawChart = Mount.makeStream('DrawChart', { args: { options: Schema.Any } }, (node: HTMLElement, _args, changes) =>
  Stream.callback<never>(
    Effect.fnUntraced(function* () {
      let chart: ApexCharts | undefined;
      yield* Effect.addFinalizer(() => Effect.sync(() => chart?.destroy()));
      yield* Stream.runForEach(changes, ({ options }) => Effect.sync(() => (chart = apply(node, chart, options as ApexOptions)))).pipe(
        Effect.forkScoped
      );
    })
  )
);
