import type ApexCharts from 'apexcharts';
import type { ApexOptions } from 'apexcharts';
import { Effect } from 'effect';
import { useEffect, useRef } from 'react';

export function Chart({ options }: Readonly<{ options: ApexOptions }>) {
  const host = useRef<HTMLDivElement>(null);
  const chart = useRef<ApexCharts>(undefined);
  const latest = useRef(options);

  useEffect(() => {
    // Loaded on demand so apexcharts stays out of the initial bundle.
    // Interrupting the fiber on unmount releases the scope, which destroys the chart.
    const fiber = Effect.runFork(
      Effect.scoped(
        Effect.gen(function* () {
          const { default: ApexChartsCtor } = yield* Effect.tryPromise(() => import('apexcharts'));
          const created = yield* Effect.acquireRelease(
            Effect.sync(() => new ApexChartsCtor(host.current as HTMLDivElement, latest.current)),
            instance =>
              Effect.sync(() => {
                instance.destroy();
                chart.current = undefined;
              })
          );
          chart.current = created;
          void created.render();
          return yield* Effect.never;
        })
      ).pipe(
        Effect.withSpan('Chart.mount'),
        Effect.tapError(error => Effect.logError('Failed to load apexcharts', error))
      )
    );
    return () => fiber.interruptUnsafe();
  }, []);

  useEffect(() => {
    latest.current = options;
    chart.current?.updateOptions(options, false, true);
  }, [options]);

  return <div ref={host} />;
}
