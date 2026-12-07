import type { ApexOptions } from 'apexcharts';
import { lazy, Suspense } from 'react';

// Split out so Effect and apexcharts stay out of the entry chunk until a chart renders.
const Inner = lazy(() => import('./chart').then(m => ({ default: m.Chart })));

export function ChartLazy({ options }: Readonly<{ options: ApexOptions }>) {
  return (
    <Suspense fallback={null}>
      <Inner options={options} />
    </Suspense>
  );
}
