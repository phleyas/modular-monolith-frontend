import type ApexCharts from 'apexcharts';
import type { ApexOptions } from 'apexcharts';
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
    let cancelled = false;
    // Loaded on demand so apexcharts stays out of the initial bundle.
    void import('apexcharts').then(({ default: ApexChartsCtor }) => {
      if (cancelled || chart.current || !host.current) return;
      chart.current = new ApexChartsCtor(host.current, latest.current);
      chart.current.render();
    });
    return () => {
      cancelled = true;
    };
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
