import { lazy, Suspense } from 'react';
import type { ChartSpec } from './chart-math';

export type { ChartSpec };

// Split out so three.js stays out of the entry chunk until a chart renders.
const Inner = lazy(() => import('./chart').then(m => ({ default: m.Chart })));

export function ChartLazy({ spec }: Readonly<{ spec: ChartSpec }>) {
  return (
    <Suspense fallback={null}>
      <Inner spec={spec} />
    </Suspense>
  );
}
