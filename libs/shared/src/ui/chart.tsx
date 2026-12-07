import type { ApexOptions } from 'apexcharts';
import { lazy, Suspense } from 'react';

// Split out so Effect and apexcharts stay out of the entry chunk until a chart renders.
const LazyChart = lazy(() => import('./chart-impl').then(m => ({ default: m.ChartImpl })));

export function Chart({ options }: Readonly<{ options: ApexOptions }>) {
  return (
    <Suspense fallback={null}>
      <LazyChart options={options} />
    </Suspense>
  );
}
