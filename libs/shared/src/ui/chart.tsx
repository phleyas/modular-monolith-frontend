import type ApexCharts from 'apexcharts';
import type { ApexOptions } from 'apexcharts';
import { Effect } from 'effect';
import { useEffect, useRef } from 'react';

export function Chart({ options }: Readonly<{ options: ApexOptions }>) {
  const host = useRef<HTMLDivElement>(null);
  const chart = useRef<ApexCharts>(undefined);
  const latest = useRef(options);

  useEffect(() => {
    latest.current = options;
    if (chart.current) {
      chart.current.updateOptions(options, false, true);
      return;
    }
    // Loaded on demand so apexcharts stays out of the initial bundle.
    const fiber = Effect.runFork(
      Effect.tryPromise(() => import('apexcharts')).pipe(
        Effect.tap(({ default: ApexChartsCtor }) =>
          Effect.sync(() => {
            if (chart.current || !host.current) return;
            chart.current = new ApexChartsCtor(host.current, latest.current);
            void chart.current.render();
          })
        ),
        Effect.tapError(error => Effect.logError('Failed to load apexcharts', error))
      )
    );
    return () => fiber.interruptUnsafe();
  }, [options]);

  useEffect(
    () => () => {
      chart.current?.destroy();
      chart.current = undefined;
    },
    []
  );

  return <div ref={host} />;
}
