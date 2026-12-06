import ApexCharts, { ApexOptions } from 'apexcharts';
import { useEffect, useRef } from 'react';

export function Chart({ options }: Readonly<{ options: ApexOptions }>) {
  const host = useRef<HTMLDivElement>(null);
  const chart = useRef<ApexCharts>(undefined);

  useEffect(() => {
    if (chart.current) {
      chart.current.updateOptions(options, false, true);
    } else if (host.current) {
      chart.current = new ApexCharts(host.current, options);
      chart.current.render();
    }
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
