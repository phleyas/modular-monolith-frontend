import fc from 'fast-check';
import { ARM_SWING, armPose, gait, LEG, REACH, solveLeg, strideLength } from './gait';

const SCALE = 1.15;
const side = fc.constantFrom(-1 as const, 1 as const);
const facing = fc.constantFrom(-1, 1);
const distance = fc.double({ min: 0, max: 3000, noNaN: true });

const footWorldX = (startX: number, frame: number, legSide: -1 | 1) =>
  startX + frame * SCALE * gait(startX * frame, legSide, SCALE).x;

describe('gait', () => {
  it('a foot in stance does not slide on the ground', () => {
    fc.assert(
      fc.property(
        distance,
        fc.double({ min: 0, max: strideLength(SCALE) / 4, noNaN: true }),
        facing,
        side,
        (startX, dx, facingDir, legSide) => {
          const endX = startX + facingDir * dx;
          const startPose = gait(startX * facingDir, legSide, SCALE);
          const endPose = gait(endX * facingDir, legSide, SCALE);
          fc.pre(startPose.stance && endPose.stance);
          expect(footWorldX(endX, facingDir, legSide)).toBeCloseTo(footWorldX(startX, facingDir, legSide), 6);
        }
      )
    );
  });

  it('never both feet planted, and stance feet touch the ground', () => {
    fc.assert(
      fc.property(distance, dist => {
        const leftLeg = gait(dist, -1, SCALE);
        const rightLeg = gait(dist, 1, SCALE);
        expect(leftLeg.stance && rightLeg.stance).toBe(false);
        for (const legPose of [leftLeg, rightLeg]) if (legPose.stance) expect(legPose.y).toBeCloseTo(legPose.hip, 9);
        for (const leg of [leftLeg, rightLeg]) expect(leg.y).toBeLessThanOrEqual(leg.hip + 1e-9);
      })
    );
  });

  it('every foot is within reach of the hip and the bones keep their length', () => {
    fc.assert(
      fc.property(distance, side, (dist, legSide) => {
        const legPose = gait(dist, legSide, SCALE);
        // runners push off further behind the hip than they land in front of it (HumanML3D)
        expect(legPose.x).toBeLessThanOrEqual(REACH + 1e-9);
        expect(legPose.x).toBeGreaterThanOrEqual(-1.5 * REACH);
        const { knee, foot } = solveLeg(legPose.x, legPose.y);
        expect(Math.hypot(knee.x, knee.y)).toBeCloseTo(LEG, 6);
        expect(Math.hypot(foot.x - knee.x, foot.y - knee.y)).toBeCloseTo(LEG, 6);
        expect(foot.x).toBeCloseTo(legPose.x, 6);
        expect(foot.y).toBeCloseTo(legPose.y, 6);
        expect(knee.x).toBeGreaterThanOrEqual(Math.min(0, foot.x) - 1e-9);
      })
    );
  });
});

describe('running cycle', () => {
  it('has a flight phase: some frames with neither foot on the ground, about 40% of the cycle', () => {
    const count = 1000;
    let air = 0;
    for (let i = 0; i < count; i++) {
      const dist = (i / count) * strideLength(SCALE);
      if (!gait(dist, -1, SCALE).stance && !gait(dist, 1, SCALE).stance) air++;
    }
    expect(air / count).toBeGreaterThan(0.35);
    expect(air / count).toBeLessThan(0.45);
  });

  it('lands under the body, and the swing foot is pulled up beneath the hip rather than kicked back', () => {
    fc.assert(
      fc.property(distance, dist => {
        const mid = strideLength(SCALE) * 0.15;
        const low = gait(mid, -1, SCALE).hip;
        expect(gait(dist, -1, SCALE).hip).toBeGreaterThanOrEqual(low - 1e-9);
      })
    );
    let kick = 0;
    for (let i = 0; i < 100; i++)
      kick = Math.max(
        kick,
        gait((i / 100) * strideLength(SCALE), -1, SCALE).hip - gait((i / 100) * strideLength(SCALE), -1, SCALE).y
      );
    expect(kick).toBeGreaterThan(LEG * 0.75);
    expect(kick).toBeLessThan(LEG * 1.0);
    const stride = strideLength(SCALE);
    const top = Array.from({ length: 200 }, (_, i) => gait((i / 200) * stride, -1, SCALE)).reduce((highest, next) =>
      next.y < highest.y ? next : highest
    );
    expect(Math.abs(top.x)).toBeLessThan(REACH * 0.5);
  });
});

describe('walking vs running', () => {
  const cyc = (run: number) => strideLength(SCALE, run);
  const samples = (run: number, measure: (dist: number) => number) =>
    Array.from({ length: 200 }, (_, i) => measure((i / 200) * cyc(run)));

  it('walking always has a foot planted and the body is highest at mid-stance', () => {
    for (const dist of samples(0, dist => dist)) {
      expect(gait(dist, -1, SCALE, 0).stance || gait(dist, 1, SCALE, 0).stance).toBe(true);
    }
    const mid = cyc(0) * 0.275;
    const hips = samples(0, dist => gait(dist, -1, SCALE, 0).hip);
    expect(gait(mid, -1, SCALE, 0).hip).toBeCloseTo(Math.max(...hips), 1);
  });

  it('running has a flight phase and the body is lowest at mid-stance, so the two motions differ', () => {
    const both = samples(1, dist => (!gait(dist, -1, SCALE).stance && !gait(dist, 1, SCALE).stance ? 1 : 0));
    expect(both.some(value => value === 1)).toBe(true);
    expect(gait(cyc(1) * 0.15, -1, SCALE).hip).toBeLessThan(gait(0, -1, SCALE).hip + 1e-9);
  });

  it('a planted foot is always reachable: legs never overstretch at any blend', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true }), distance, side, (run, dist, legSide) => {
        const legPose = gait(dist, legSide, SCALE, run);
        if (legPose.stance) expect(Math.hypot(legPose.x, legPose.y)).toBeLessThanOrEqual(2 * LEG);
      })
    );
  });

  it('walking swings the arms and lifts the feet less than running', () => {
    const peak = (measure: (dist: number) => number, run: number) =>
      Math.max(...samples(run, dist => Math.abs(measure(dist))));
    expect(peak(dist => armPose(dist, 1, SCALE, 0).upper, 0)).toBeLessThan(
      peak(dist => armPose(dist, 1, SCALE, 1).upper, 1) * 0.6
    );
    const lift = (run: number) =>
      Math.max(...samples(run, dist => gait(dist, -1, SCALE, run).hip - gait(dist, -1, SCALE, run).y));
    expect(lift(0)).toBeLessThan(lift(1) * 0.4);
  });
});

describe('foot roll', () => {
  it('lands toe-up, pushes off toe-down, and stays within a natural range', () => {
    fc.assert(
      fc.property(distance, side, (dist, legSide) => {
        const legPose = gait(dist, legSide, SCALE);
        expect(Math.abs(legPose.roll)).toBeLessThanOrEqual(0.5 + 1e-9);
        expect(gait(dist, legSide, SCALE).stance).toBe(legPose.stance);
      })
    );
    const stride = strideLength(SCALE);
    expect(gait(stride * 0.001, -1, SCALE, 0).roll).toBeGreaterThan(0.4);
    expect(gait(stride * 0.001, -1, SCALE).roll).toBeLessThan(0);
    expect(gait(stride * 0.35, -1, SCALE).roll).toBeLessThan(-0.4);
  });
});

describe('armPose', () => {
  const dist = fc.double({ min: 0, max: 3000, noNaN: true });

  it('swings opposite its same-side leg, within a small range, and bends the elbow forward', () => {
    fc.assert(
      fc.property(dist, side, (dist, legSide) => {
        const { upper, lower } = armPose(dist, legSide, SCALE);
        expect(Math.abs(upper)).toBeLessThanOrEqual(ARM_SWING + 1e-9);
        expect(lower).toBeGreaterThanOrEqual(upper);
        const leg = gait(dist, legSide, SCALE).x;
        if (Math.abs(leg) > REACH * 0.5) expect(Math.sign(upper)).toBe(-Math.sign(leg));
      })
    );
  });

  it('moves smoothly: the angle changes by at most 0.25 rad per 3.5px step', () => {
    fc.assert(
      fc.property(dist, side, (dist, legSide) => {
        const now = armPose(dist, legSide, SCALE);
        const later = armPose(dist + 3.5, legSide, SCALE);
        expect(Math.abs(later.upper - now.upper)).toBeLessThanOrEqual(0.25);
        expect(Math.abs(later.lower - now.lower)).toBeLessThanOrEqual(0.3);
      })
    );
  });
});
