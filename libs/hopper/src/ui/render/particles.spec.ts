import fc from 'fast-check';
import { burst, dust, type Particle, updateParticles } from './particles';

const spawn = fc.record({
  glow: fc.boolean(),
  x: fc.integer({ min: 0, max: 3000 }),
  y: fc.integer({ min: 0, max: 1100 }),
  count: fc.integer({ min: 0, max: 60 }),
});

describe('particles', () => {
  it('spawn exactly count fresh particles at the given spot', () => {
    fc.assert(
      fc.property(spawn, ({ glow, x, y, count }) => {
        const out: Particle[] = [];
        if (glow) burst(out, x, y, '#fff', count);
        else dust(out, x, y, count);
        expect(out).toHaveLength(count);
        for (const p of out) {
          expect(p.x).toBe(x);
          expect(p.y).toBe(glow ? y : y - 1);
          expect(p.life).toBe(p.max);
          expect(p.life).toBeGreaterThan(0);
          expect(p.glow).toBe(glow);
        }
      })
    );
  });

  it('never keeps more than 200, never keeps a dead one, and all die out in time', () => {
    fc.assert(
      fc.property(fc.array(fc.option(spawn, { nil: undefined }), { maxLength: 120 }), frames => {
        const particles: Particle[] = [];
        for (const s of frames) {
          if (s?.glow) burst(particles, s.x, s.y, '#fff', s.count);
          else if (s) dust(particles, s.x, s.y, s.count);
          updateParticles(particles);
          expect(particles.length).toBeLessThanOrEqual(200);
          for (const p of particles) expect(p.life).toBeGreaterThan(0);
        }
        for (let i = 0; i < 40; i++) updateParticles(particles);
        expect(particles).toHaveLength(0);
      })
    );
  });
});
