import { computeAqi, subIndex } from './aqi-card';

describe('aqi', () => {
  it('matches the worked PM2.5 example (40 µg/m³ ≈ 112)', () => {
    expect(subIndex('pm25', 40)).toBe(112);
  });

  it('uses the highest sub-index and ignores unsupported pollutants', () => {
    const s = (name: string, value: number) => ({ parameter: { name, displayName: name }, latest: { value } });
    expect(computeAqi([s('pm25', 5), s('pm10', 100), s('no2', 999)] as never)?.name).toBe('pm10');
    expect(computeAqi([s('no2', 5)] as never)).toBeUndefined();
  });
});
