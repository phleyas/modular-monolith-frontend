import type { ApexOptions } from 'apexcharts';
import { lazy, Loading } from 'solid-js';

// Split out so Effect and apexcharts stay out of the entry chunk until a chart renders.
const Inner = lazy(() => import('./chart'), { export: 'Chart' });

export function ChartLazy(props: Readonly<{ options: ApexOptions }>) {
  return (
    <Loading fallback={null}>
      <Inner options={props.options} />
    </Loading>
  );
}
