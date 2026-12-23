import { SWING } from '../../../../../../../shared/data/rules';
import { climbHands, REST_OPEN, swordHands } from './hands';

const TOTAL = 2 * SWING;

describe('sword hands', () => {
  it('rest open, close on the hilt and scabbard during the swing, then open again', () => {
    for (const cooldown of [TOTAL, 0]) {
      expect(swordHands(cooldown).front.open).toBeCloseTo(REST_OPEN, 6);
      expect(swordHands(cooldown).back.open).toBeCloseTo(REST_OPEN, 6);
    }
    const mid = swordHands(TOTAL / 2);
    expect(mid.front).toMatchObject({ open: 0, fist: 1 });
    expect(mid.back).toMatchObject({ open: 0, fist: 1 });
    expect(swordHands(TOTAL).front.fist).toBeCloseTo(0, 6);
  });

  it('rolls the sword wrist as the blade sweeps forward', () => {
    const turns = Array.from({ length: TOTAL + 1 }, (_, i) => swordHands(TOTAL - i).front.turn ?? 0);
    expect(Math.min(...turns)).toBeLessThan(-0.9);
    expect(turns[0]).toBeCloseTo(0, 6);
    expect(turns[TOTAL]).toBeCloseTo(0, 6);
  });
});

describe('climb hands', () => {
  it('hook the fingers and hold still while hanging, then go from a fist to a flat palm on top', () => {
    expect(climbHands(undefined)).toEqual({ open: 0.1, fist: 0.7 });
    expect(climbHands(0)).toEqual({ open: 0, fist: 1, flat: 0 });
    expect(climbHands(1)).toEqual({ open: 1, fist: 0, flat: 1 });
  });
});
