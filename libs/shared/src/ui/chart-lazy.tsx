import { lazy, Suspense } from 'react';
import type { ChartConfig } from './chart-math';

export type { ChartConfig };

// Split out so three.js stays out of the entry chunk until a chart renders.
const Inner = lazy(() => import('./chart').then(m => ({ default: m.Chart })));

export function ChartLazy({ config }: Readonly<{ config: ChartConfig }>) {
  return (
    <Suspense fallback={null}>
      <Inner config={config} />
    </Suspense>
  );
}
