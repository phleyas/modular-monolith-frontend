import fc from 'fast-check';
import { seedState } from '../../../../test-helpers';
import * as ecs from '../../data/world';
import { burst, dust, scenerySystem } from './system';

const spawn = fc.record({
  glow: fc.boolean(),
  x: fc.integer({ min: 0, max: 3000 }),
  y: fc.integer({ min: 0, max: 1100 }),
  count: fc.integer({ min: 0, max: 60 }),
});

const particlesOf = (state: ecs.GameState) =>
  ecs.all(state, ['scenery']).filter(entity => ecs.scenery(state, entity).kind === 'particle');

describe('scenery', () => {
  it('spawns sky, stars, clouds, hills, moon and vignette with the level', () => {
    const state = seedState({ player: { x: 50, y: 820, w: 24, h: 30 } });
    const kinds = ecs.all(state, ['scenery']).map(entity => ecs.scenery(state, entity).kind);
    expect(kinds.filter(kind => kind === 'star')).toHaveLength(60);
    expect(kinds.filter(kind => kind === 'cloud')).toHaveLength(20);
    expect(kinds).toEqual(expect.arrayContaining(['sky', 'moon', 'vignette', 'hill']));
    for (const entity of ecs.all(state, ['scenery'])) expect(ecs.has(state, entity, 'render')).toBe(true);
  });
});

describe('particles', () => {
  it('spawn exactly count fresh particles at the given spot', () => {
    fc.assert(
      fc.property(spawn, ({ glow, x, y, count }) => {
        const state = seedState({ player: { x: 50, y: 820, w: 24, h: 30 } });
        if (glow) burst(state, x, y, '#fff', count);
        else dust(state, x, y, count);
        const particles = particlesOf(state);
        expect(particles).toHaveLength(count);
        for (const entity of particles) {
          const item = ecs.scenery(state, entity);
          const body = ecs.body(state, entity);
          expect(body.x).toBe(x);
          expect(body.y).toBe(glow ? y : y - 1);
          expect(item.life).toBe(item.max);
          expect(item.life).toBeGreaterThan(0);
          expect(item.glow).toBe(glow);
        }
      })
    );
  });

  it('keeps querying live particles after the cap drops old ones and new ones refill the same count', () => {
    const state = seedState({ player: { x: 50, y: 820, w: 24, h: 30 } });
    for (const count of [40, 23, 50, 29, 26, 60, 28]) {
      dust(state, 0, 0, count);
      scenerySystem(ecs.simOf(state));
      expect(particlesOf(state).length).toBeLessThanOrEqual(200);
    }
  });

  it('never keeps more than 200, never keeps a dead one, and all die out in time', () => {
    fc.assert(
      fc.property(fc.array(fc.option(spawn, { nil: undefined }), { maxLength: 120 }), frames => {
        const state = seedState({ player: { x: 50, y: 820, w: 24, h: 30 } });
        for (const s of frames) {
          if (s?.glow) burst(state, s.x, s.y, '#fff', s.count);
          else if (s) dust(state, s.x, s.y, s.count);
          scenerySystem(ecs.simOf(state));
          const particles = particlesOf(state);
          expect(particles.length).toBeLessThanOrEqual(200);
          for (const entity of particles) expect(ecs.scenery(state, entity).life).toBeGreaterThan(0);
        }
        for (let i = 0; i < 40; i++) scenerySystem(ecs.simOf(state));
        expect(particlesOf(state)).toHaveLength(0);
      })
    );
  });
});
