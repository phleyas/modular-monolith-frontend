import { WAVE_FRAMES, waveOf } from '../../../../../../../../../shared/data/rules';
import type { Player } from '../../../../../../../../../shared/data/types';
import { idle } from '../../../../../../../../../test-helpers';
import { updateWave } from './rules';

const standing = (): Player => ({
  ...{ x: 100, y: 1020, w: 24, h: 30, vx: 0, vy: 0, ground: true, facing: 1 },
  ...{ walk: 0, run: 0, hearts: 3, hurt: 0, hang: 0 },
});

describe('updateWave', () => {
  it('a press while standing waves for WAVE_FRAMES, then stops', () => {
    const player = standing();
    updateWave(player, { ...idle, wave: true });
    expect(waveOf(player)).toBe(0);
    for (let i = 1; i < WAVE_FRAMES; i++) updateWave(player, idle);
    expect(waveOf(player)).toBe(WAVE_FRAMES - 1);
    updateWave(player, idle);
    expect(waveOf(player)).toBeUndefined();
  });

  it('moving, jumping, attacking or grabbing cancels the wave, and none starts in the air', () => {
    for (const key of ['left', 'right', 'jump', 'attack', 'grab'] as const) {
      const player = standing();
      updateWave(player, { ...idle, wave: true });
      updateWave(player, { ...idle, [key]: true });
      expect(waveOf(player)).toBeUndefined();
    }
    const flying = { ...standing(), ground: false };
    updateWave(flying, { ...idle, wave: true });
    expect(waveOf(flying)).toBeUndefined();
  });
});
