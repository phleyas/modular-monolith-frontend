import { WAVE_FRAMES, waveOf } from '../../../../../../../../../shared/data/rules';
import type { Player } from '../../../../../../../../../shared/data/types';
import fc from 'fast-check';
import { idle, input } from '../../../../../../../../../test-helpers';
import { updateWave } from './systems';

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

  it('for any inputs, a wave counts up by one from 0, stays under WAVE_FRAMES, and only runs while idle on the ground', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(input, fc.boolean()), { maxLength: 400 }), steps => {
        const player = standing();
        for (const [press, ground] of steps) {
          const before = waveOf(player);
          player.ground = ground;
          updateWave(player, press);
          const after = waveOf(player);
          if (after === undefined) continue;
          const busy = press.left || press.right || press.jump || press.attack || press.grab;
          expect(busy || !ground).toBe(false);
          expect(after).toBe(before === undefined ? 0 : before + 1);
          expect(after).toBeLessThan(WAVE_FRAMES);
        }
      })
    );
  });
});
