import fc from 'fast-check';
import { ChartBuilder, ChartType } from './chart-builder';

const types: ChartType[] = ['line', 'area', 'bar', 'pie', 'donut', 'radialBar', 'radar', 'treemap'];

describe('ChartBuilder (properties)', () => {
  it('setChartType keeps the type and falls back to a default height', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...types),
        fc.option(fc.integer({ min: 1, max: 2000 }), { nil: undefined }),
        (type, h) => {
          const { chart } = new ChartBuilder().setChartType(type, h).build();
          expect(chart?.type).toBe(type);
          expect(chart?.height).toBe(h ?? 320);
        }
      )
    );
  });

  it('setTheme picks the mode and grid colour from the dark flag', () => {
    fc.assert(
      fc.property(fc.boolean(), dark => {
        const o = new ChartBuilder().setTheme(dark).build();
        expect(o.theme?.mode).toBe(dark ? 'dark' : 'light');
        expect(o.grid?.borderColor).toBe(dark ? '#374151' : '#e5e7eb');
      })
    );
  });

  it('setTheme keeps radialBar options set earlier', () => {
    fc.assert(
      fc.property(fc.array(fc.string()), fc.boolean(), (units, dark) => {
        const o = new ChartBuilder().setPlotOptions(units).setTheme(dark).build();
        expect(o.plotOptions?.radialBar?.startAngle).toBe(0);
        expect(o.plotOptions?.radialBar?.track?.background).toBe(dark ? '#374151' : '#f2f2f2');
      })
    );
  });

  it('radialBar labels show the series value with its unit, or none when the unit is missing', () => {
    fc.assert(
      fc.property(fc.array(fc.string(), { minLength: 1 }), fc.integer({ min: 0, max: 99 }), (units, idx) => {
        const i = idx % units.length;
        const format = new ChartBuilder().setPlotOptions(units).build().plotOptions?.radialBar?.barLabels?.formatter;
        const out = format?.('NO2', { seriesIndex: i, w: { globals: { series: units.map((_, n) => n * 10) } } });
        expect(out).toBe(`NO2:  ${i * 10} ${units[i]}`);
      })
    );
  });

  it('build returns a copy, so later changes do not leak into earlier results', () => {
    fc.assert(
      fc.property(fc.array(fc.string()), labels => {
        const b = new ChartBuilder().setLabels(labels);
        const first = b.build();
        b.setLabels(['other']);
        expect(first.labels).toEqual(labels);
      })
    );
  });
});
