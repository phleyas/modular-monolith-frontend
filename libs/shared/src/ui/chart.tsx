import type ApexCharts from 'apexcharts';
import type { ApexOptions } from 'apexcharts';
import { Effect } from 'effect';
import { createEffect, onSettled } from 'solid-js';

export function Chart(props: Readonly<{ options: ApexOptions }>) {
  let host!: HTMLDivElement;
  let chart: ApexCharts | undefined;
  let latest: ApexOptions | undefined;

  onSettled(() => {
    // Loaded on demand so apexcharts stays out of the initial bundle.
    // Interrupting the fiber on unmount releases the scope, which destroys the chart.
    const fiber = Effect.runFork(
      Effect.scoped(
        Effect.gen(function* () {
          const { default: ApexChartsCtor } = yield* Effect.tryPromise(() => import('apexcharts'));
          const created = yield* Effect.acquireRelease(
            Effect.sync(() => new ApexChartsCtor(host, latest ?? props.options)),
            instance =>
              Effect.sync(() => {
                instance.destroy();
                chart = undefined;
              })
          );
          chart = created;
          void created.render();
          return yield* Effect.never;
        })
      ).pipe(
        Effect.withSpan('Chart.mount'),
        Effect.tapError(error => Effect.logError('Failed to load apexcharts', error))
      )
    );
    return () => fiber.interruptUnsafe();
  });

  createEffect(
    () => props.options,
    options => {
      latest = options;
      chart?.updateOptions(options, false, true);
    }
  );

  return <div ref={host} />;
}
