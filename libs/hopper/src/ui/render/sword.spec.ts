import fc from 'fast-check';
import { SWING } from '../../data/game';
import { BODY } from './body';
import { BLADE, bladeY, KOIGUCHI, SHOULDER, solveArm, swordPose } from './sword';

const TOTAL = 2 * SWING;
const poses = Array.from({ length: TOTAL + 1 }, (_, i) => swordPose(TOTAL - i));
const first = (f: (p: typeof poses[number]) => boolean) => poses.findIndex(f);

describe('swordPose (iaido draw-cut)', () => {
  it('starts and ends at the hip: hand on the hilt at the scabbard mouth, blade sheathed pointing back', () => {
    for (const p of [poses[0], poses[TOTAL]]) {
      expect(p.hand.x).toBeCloseTo(KOIGUCHI.x, 6);
      expect(p.hand.y).toBeCloseTo(KOIGUCHI.y, 6);
      expect(p.saya).toBeCloseTo(KOIGUCHI.x, 6);
      expect(p.d).toBeCloseTo(0, 6);
      expect(p.theta).toBeCloseTo(Math.PI, 6);
      expect(p.hip).toBeCloseTo(0, 6);
      expect(p.lean).toBeCloseTo(0, 6);
    }
  });

  it('draws forward while the scabbard is pulled back, exposing exactly the blade drawn so far', () => {
    for (const p of poses) {
      expect(p.hand.x - p.saya).toBeCloseTo(BLADE * p.d, 6);
      expect(p.saya).toBeLessThanOrEqual(KOIGUCHI.x + 1e-9);
    }
    expect(Math.max(...poses.map(p => p.d))).toBeCloseTo(1, 6);
  });

  it('the cut is a horizontal sweep: the blade only turns once fully drawn, and the hand stays near the hip', () => {
    for (const p of poses) if (p.theta < Math.PI - 1e-6 && p.cutting) expect(p.d).toBeGreaterThan(0.99);
    const cut = poses.filter(p => p.cutting);
    expect(cut.length).toBeGreaterThan(3);
    for (const p of cut) expect(Math.abs(p.hand.y - KOIGUCHI.y)).toBeLessThanOrEqual(3);
  });

  it('the blade sweeps from pointing back to pointing forward, fastest at the start, then returns', () => {
    const cutEnd = first(p => p.theta < 0.05);
    expect(cutEnd).toBeGreaterThan(0);
    const th = poses.map(p => p.theta);
    for (let i = 1; i <= cutEnd; i++) expect(th[i]).toBeLessThanOrEqual(th[i - 1] + 1e-9);
    const sweep = th.slice(first(p => p.theta < Math.PI - 1e-6) - 1, cutEnd + 1);
    const step = (i: number) => sweep[i - 1] - sweep[i];
    expect(step(1)).toBeGreaterThan(step(sweep.length - 1));
    const back = th.findIndex((t, i) => i > cutEnd && t > 0.2);
    for (let i = back + 1; i < th.length; i++) expect(th[i]).toBeGreaterThanOrEqual(th[i - 1] - 1e-9);
  });

  it('the motion starts in the hips: they move first, then the torso, then the hand draws', () => {
    const hipStart = first(p => p.hip > 0.5);
    const leanStart = first(p => p.lean > 0.02);
    const handStart = first(p => p.d > 0.05);
    expect(hipStart).toBeLessThanOrEqual(handStart);
    expect(hipStart).toBeLessThanOrEqual(leanStart);
    expect(Math.max(...poses.map(p => p.hip))).toBeGreaterThan(3);
  });

  it('the hand is always within reach of the shoulder, even with the hips driven forward', () => {
    for (const p of poses) {
      const dist = Math.hypot(p.hand.x - SHOULDER.x, p.hand.y - SHOULDER.y);
      expect(dist).toBeLessThan(BODY.upperArm + BODY.foreArm);
    }
  });

  it('stays in range for any cooldown, including out-of-range values', () => {
    fc.assert(
      fc.property(fc.double({ min: -50, max: 50, noNaN: true }), c => {
        const p = swordPose(c);
        expect(p.theta).toBeGreaterThanOrEqual(-1e-9);
        expect(p.theta).toBeLessThanOrEqual(Math.PI + 1e-9);
        expect(p.d).toBeGreaterThanOrEqual(-1e-9);
        expect(p.d).toBeLessThanOrEqual(1 + 1e-9);
        expect(Math.abs(p.hip)).toBeLessThanOrEqual(10 + 1e-9);
      })
    );
  });
});

describe('solveArm', () => {
  it('keeps the bone lengths and puts the hand on the target when it is in reach', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -15, max: 15, noNaN: true }),
        fc.double({ min: -15, max: 15, noNaN: true }),
        (dx, dy) => {
          const dist = Math.hypot(dx, dy);
          fc.pre(dist > 4 && dist < BODY.upperArm + BODY.foreArm - 0.5);
          const { upper, lower } = solveArm(0, 0, dx, dy, BODY.upperArm, BODY.foreArm);
          const ex = Math.sin(upper) * BODY.upperArm;
          const ey = Math.cos(upper) * BODY.upperArm;
          expect(ex + Math.sin(lower) * BODY.foreArm).toBeCloseTo(dx, 5);
          expect(ey + Math.cos(lower) * BODY.foreArm).toBeCloseTo(dy, 5);
        }
      )
    );
  });
});

describe('bladeY', () => {
  it('the tip traces a curve: it dips during the cut and finishes higher than the hand', () => {
    const ys = Array.from({ length: 41 }, (_, i) => bladeY(Math.PI * (1 - i / 40), BLADE));
    expect(Math.min(...ys)).toBeLessThan(ys[0] - 1);
    expect(Math.max(...ys)).toBeGreaterThan(ys[0] + 3);
    expect(ys[40]).toBeLessThan(ys[0] - 5);
    expect(bladeY(1, 0)).toBeCloseTo(0, 9);
  });
});
