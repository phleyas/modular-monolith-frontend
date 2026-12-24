import fc from 'fast-check';
import { SWING } from '../../../../../../../shared/data/rules';
import { BODY } from './body';
import { BLADE, bladeY, KOIGUCHI, SHOULDER, solveArm, swordPose } from './sword';

const TOTAL = 2 * SWING;
const poses = Array.from({ length: TOTAL + 1 }, (_, i) => swordPose(TOTAL - i));
const first = (matches: (pose: (typeof poses)[number]) => boolean) => poses.findIndex(matches);

describe('swordPose (iaido draw-cut)', () => {
  it('starts and ends at the hip: hand on the hilt at the scabbard mouth, blade sheathed pointing back', () => {
    for (const pose of [poses[0], poses[TOTAL]]) {
      expect(pose.hand.x).toBeCloseTo(KOIGUCHI.x, 6);
      expect(pose.hand.y).toBeCloseTo(KOIGUCHI.y, 6);
      expect(pose.saya).toBeCloseTo(KOIGUCHI.x, 6);
      expect(pose.d).toBeCloseTo(0, 6);
      expect(pose.theta).toBeCloseTo(Math.PI, 6);
      expect(pose.hip).toBeCloseTo(0, 6);
      expect(pose.lean).toBeCloseTo(0, 6);
    }
  });

  it('draws forward while the scabbard is pulled back, exposing exactly the blade drawn so far', () => {
    for (const pose of poses.filter(pose => pose.theta > Math.PI - 1e-6 && pose.d < 1 - 1e-6 && pose.hand.y > -6)) {
      expect(pose.hand.x - pose.saya).toBeCloseTo(BLADE * pose.d, 6);
      expect(pose.saya).toBeLessThanOrEqual(KOIGUCHI.x + 1e-9);
    }
    expect(Math.max(...poses.map(pose => pose.d))).toBeCloseTo(1, 6);
  });

  it('the blade only turns once fully drawn, and the hand sweeps up to shoulder height and out in front', () => {
    for (const pose of poses) if (pose.theta < Math.PI - 1e-6 && pose.cutting) expect(pose.d).toBeGreaterThan(0.99);
    const cut = poses.filter(pose => pose.cutting);
    expect(cut.length).toBeGreaterThan(3);
    expect(Math.min(...cut.map(pose => pose.hand.y))).toBeLessThan(SHOULDER.y + 3);
    expect(Math.max(...cut.map(pose => pose.hand.x - SHOULDER.x))).toBeGreaterThan(10);
  });

  it('the blade sweeps from pointing back to pointing forward, fastest at the start, then returns', () => {
    const cutEnd = first(pose => pose.theta < 0.05);
    expect(cutEnd).toBeGreaterThan(0);
    const thetas = poses.map(pose => pose.theta);
    for (let i = 1; i <= cutEnd; i++) expect(thetas[i]).toBeLessThanOrEqual(thetas[i - 1] + 1e-9);
    const sweep = thetas.slice(first(pose => pose.theta < Math.PI - 1e-6) - 1, cutEnd + 1);
    const step = (i: number) => sweep[i - 1] - sweep[i];
    expect(step(1)).toBeGreaterThan(step(sweep.length - 1));
    const back = thetas.findIndex((time, i) => i > cutEnd && time > 0.2);
    for (let i = back + 1; i < thetas.length; i++) expect(thetas[i]).toBeGreaterThanOrEqual(thetas[i - 1] - 1e-9);
  });

  it('the motion starts in the hips: they move first, then the torso, then the hand draws', () => {
    const hipStart = first(pose => pose.hip > 0.5);
    const leanStart = first(pose => pose.lean > 0.02);
    const handStart = first(pose => pose.d > 0.05);
    expect(hipStart).toBeLessThanOrEqual(handStart);
    expect(hipStart).toBeLessThanOrEqual(leanStart);
    expect(Math.max(...poses.map(pose => pose.hip))).toBeGreaterThan(3);
  });

  it('the hand is always within reach of the shoulder, even with the hips driven forward', () => {
    for (const pose of poses) {
      const dist = Math.hypot(pose.hand.x - SHOULDER.x, pose.hand.y - SHOULDER.y);
      expect(dist).toBeLessThan(BODY.upperArm + BODY.foreArm);
    }
  });

  it('stays in range for any cooldown, including out-of-range values', () => {
    fc.assert(
      fc.property(fc.double({ min: -50, max: 50, noNaN: true }), cooldown => {
        const pose = swordPose(cooldown);
        expect(pose.theta).toBeGreaterThanOrEqual(-1e-9);
        expect(pose.theta).toBeLessThanOrEqual(Math.PI + 1e-9);
        expect(pose.d).toBeGreaterThanOrEqual(-1e-9);
        expect(pose.d).toBeLessThanOrEqual(1 + 1e-9);
        expect(Math.abs(pose.hip)).toBeLessThanOrEqual(6 + 1e-9);
        expect(pose.lean).toBeGreaterThanOrEqual(-1e-9);
        expect(pose.lean).toBeLessThanOrEqual(1 + 1e-9);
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
          const elbowX = Math.sin(upper) * BODY.upperArm;
          const elbowY = Math.cos(upper) * BODY.upperArm;
          expect(elbowX + Math.sin(lower) * BODY.foreArm).toBeCloseTo(dx, 5);
          expect(elbowY + Math.cos(lower) * BODY.foreArm).toBeCloseTo(dy, 5);
        }
      )
    );
  });
});

describe('bladeY', () => {
  it('the tip traces a curve: it dips during the cut and finishes higher than the hand', () => {
    const bladeYs = Array.from({ length: 41 }, (_, i) => bladeY(Math.PI * (1 - i / 40), BLADE));
    expect(Math.min(...bladeYs)).toBeLessThan(bladeYs[0] - 1);
    expect(Math.max(...bladeYs)).toBeGreaterThan(bladeYs[0] + 3);
    expect(bladeYs[40]).toBeLessThan(bladeYs[0] - 5);
    expect(bladeY(1, 0)).toBeCloseTo(0, 9);
  });
});
