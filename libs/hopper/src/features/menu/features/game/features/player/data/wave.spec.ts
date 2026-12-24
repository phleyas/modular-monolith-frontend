import { WAVE_FRAMES } from '../../../../../../../shared/data/rules';
import { frontShare, sideWidth, wavePose } from './wave';

describe('wavePose', () => {
  it('turns to the camera and raises the arm, waves, then lowers it and turns back', () => {
    expect(wavePose(0)).toMatchObject({ turn: 0, raise: 0 });
    const mid = wavePose(WAVE_FRAMES / 2);
    expect(mid.turn).toBe(1);
    expect(mid.raise).toBe(1);
    const swings = Array.from({ length: 60 }, (_, i) => wavePose(60 + i).sway);
    expect(Math.max(...swings)).toBeGreaterThan(0.35);
    expect(Math.min(...swings)).toBeLessThan(-0.35);
    expect(wavePose(WAVE_FRAMES)).toMatchObject({ turn: 0, raise: 0 });
  });

  it('pivots in steps: the head leads, the near foot steps, the body follows, the far foot closes', () => {
    const at = wavePose(14);
    expect(at.head).toBeLessThan(at.feet[0]);
    expect(at.feet[0]).toBeLessThan(at.yaw);
    expect(at.yaw).toBeLessThan(at.feet[1]);
    expect(wavePose(13).steps[0]).toBeGreaterThan(1);
    expect(wavePose(28).steps[1]).toBeGreaterThan(1);
    const still = wavePose(60);
    for (const value of [...still.steps, still.dip]) expect(value).toBeCloseTo(0);
  });

  it('hands the profile over to the front model early in the turn, the profile never thinning to a sliver', () => {
    expect(sideWidth(Math.PI / 2)).toBe(1);
    expect(sideWidth(Math.PI / 4)).toBeGreaterThan(0.85);
    expect(frontShare(0)).toBe(0);
    expect(frontShare(0.3)).toBe(1);
  });
});
