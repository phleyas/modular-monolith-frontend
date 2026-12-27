import { WAVE_FRAMES } from '../../../../shared/level/rules';
import fc from 'fast-check';
import { idle, input, seedState } from '../../../../test-helpers';
import * as ecs from '../../data/world';
import { updateWave } from './system';

const standing = (ground = true) =>
  seedState({
    player: {
      x: 100,
      y: 1020,
      w: 24,
      h: 30,
      vx: 0,
      vy: 0,
      ground,
      facing: 1,
      walk: 0,
      run: 0,
      hearts: 3,
      hurt: 0,
      hang: 0,
    },
    platforms: [],
    cubes: [],
    enemies: [],
  });

const heroOf = (state = standing()) => {
  const sim = ecs.spawnWorld(state);
  return { sim, hero: ecs.playerEntity(sim) };
};

describe('updateWave', () => {
  it('a press while standing waves for WAVE_FRAMES, then stops', () => {
    const { sim, hero } = heroOf();
    updateWave(sim, hero, { ...idle, wave: true });
    expect(ecs.wave(sim.state, hero)?.frames).toBe(0);
    for (let i = 1; i < WAVE_FRAMES; i++) updateWave(sim, hero, idle);
    expect(ecs.wave(sim.state, hero)?.frames).toBe(WAVE_FRAMES - 1);
    updateWave(sim, hero, idle);
    expect(ecs.wave(sim.state, hero)).toBeUndefined();
  });

  it('moving, jumping, attacking or grabbing cancels the wave, and none starts in the air', () => {
    for (const key of ['left', 'right', 'jump', 'attack', 'grab'] as const) {
      const { sim, hero } = heroOf();
      updateWave(sim, hero, { ...idle, wave: true });
      updateWave(sim, hero, { ...idle, [key]: true });
      expect(ecs.wave(sim.state, hero)).toBeUndefined();
    }
    const { sim, hero } = heroOf(standing(false));
    updateWave(sim, hero, { ...idle, wave: true });
    expect(ecs.wave(sim.state, hero)).toBeUndefined();
  });

  it('for any inputs, a wave counts up by one from 0, stays under WAVE_FRAMES, and only runs while idle on the ground', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(input, fc.boolean()), { maxLength: 400 }), steps => {
        const { sim, hero } = heroOf();
        for (const [press, ground] of steps) {
          const before = ecs.wave(sim.state, hero)?.frames;
          ecs.grounded(sim.state, hero).on = ground;
          updateWave(sim, hero, press);
          const after = ecs.wave(sim.state, hero)?.frames;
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
