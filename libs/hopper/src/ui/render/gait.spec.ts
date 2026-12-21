import fc from 'fast-check';
import { ARM_SWING, armPose, gait, LEG, REACH, solveLeg, strideLength } from './gait';

const SCALE = 1.15;
const side = fc.constantFrom(-1 as const, 1 as const);
const facing = fc.constantFrom(-1, 1);
const x0 = fc.double({ min: 0, max: 3000, noNaN: true });

// The hip is at px (mirrored by facing); a foot's world x is px + facing * scale * local x.
const footWorldX = (px: number, f: number, sd: -1 | 1) => px + f * SCALE * gait(px * f, sd, SCALE).x;

describe('gait', () => {
  it('a foot in stance does not slide on the ground', () => {
    fc.assert(
      fc.property(
        x0,
        fc.double({ min: 0, max: strideLength(SCALE) / 4, noNaN: true }),
        facing,
        side,
        (px, dx, f, sd) => {
          const x1 = px + f * dx;
          const a = gait(px * f, sd, SCALE);
          const b = gait(x1 * f, sd, SCALE);
          fc.pre(a.stance && b.stance);
          expect(footWorldX(x1, f, sd)).toBeCloseTo(footWorldX(px, f, sd), 6);
        }
      )
    );
  });

  it('never both feet planted, and stance feet touch the ground', () => {
    fc.assert(
      fc.property(x0, d => {
        const l = gait(d, -1, SCALE);
        const r = gait(d, 1, SCALE);
        expect(l.stance && r.stance).toBe(false);
        for (const g of [l, r]) if (g.stance) expect(g.y).toBeCloseTo(g.hip, 9);
        for (const g of [l, r]) expect(g.y).toBeLessThanOrEqual(g.hip + 1e-9);
      })
    );
  });

  it('every foot is within reach of the hip and the bones keep their length', () => {
    fc.assert(
      fc.property(x0, side, (d, sd) => {
        const g = gait(d, sd, SCALE);
        expect(Math.abs(g.x)).toBeLessThanOrEqual(REACH + 1e-9);
        const { knee, foot } = solveLeg(g.x, g.y);
        expect(Math.hypot(knee.x, knee.y)).toBeCloseTo(LEG, 6);
        expect(Math.hypot(foot.x - knee.x, foot.y - knee.y)).toBeCloseTo(LEG, 6);
        expect(foot.x).toBeCloseTo(g.x, 6);
        expect(foot.y).toBeCloseTo(g.y, 6);
        expect(knee.x).toBeGreaterThanOrEqual(Math.min(0, foot.x) - 1e-9);
      })
    );
  });
});

describe('running cycle', () => {
  it('has a flight phase: some frames with neither foot on the ground, about 40% of the cycle', () => {
    const n = 1000;
    let air = 0;
    for (let i = 0; i < n; i++) {
      const d = (i / n) * strideLength(SCALE);
      if (!gait(d, -1, SCALE).stance && !gait(d, 1, SCALE).stance) air++;
    }
    expect(air / n).toBeGreaterThan(0.35);
    expect(air / n).toBeLessThan(0.45);
  });

  it('lands under the body, and the swing foot is pulled up beneath the hip rather than kicked back', () => {
    fc.assert(
      fc.property(x0, d => {
        const mid = strideLength(SCALE) * 0.15;
        const low = gait(mid, -1, SCALE).hip;
        expect(gait(d, -1, SCALE).hip).toBeGreaterThanOrEqual(low - 1e-9);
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
    // at the top of the pull the foot is close to the hip, not behind or ahead of it
    const s = strideLength(SCALE);
    const top = Array.from({ length: 200 }, (_, i) => gait((i / 200) * s, -1, SCALE)).reduce((a, b) =>
      b.y < a.y ? b : a
    );
    expect(Math.abs(top.x)).toBeLessThan(REACH * 0.5);
  });
});

describe('walking vs running', () => {
  const cyc = (run: number) => strideLength(SCALE, run);
  const samples = (run: number, f: (d: number) => number) =>
    Array.from({ length: 200 }, (_, i) => f((i / 200) * cyc(run)));

  it('walking always has a foot planted and the body is highest at mid-stance', () => {
    for (const d of samples(0, d => d)) {
      expect(gait(d, -1, SCALE, 0).stance || gait(d, 1, SCALE, 0).stance).toBe(true);
    }
    const mid = cyc(0) * 0.3;
    const hips = samples(0, d => gait(d, -1, SCALE, 0).hip);
    expect(gait(mid, -1, SCALE, 0).hip).toBeCloseTo(Math.max(...hips), 1);
  });

  it('running has a flight phase and the body is lowest at mid-stance, so the two motions differ', () => {
    const both = samples(1, d => (!gait(d, -1, SCALE).stance && !gait(d, 1, SCALE).stance ? 1 : 0));
    expect(both.some(v => v === 1)).toBe(true);
    expect(gait(cyc(1) * 0.15, -1, SCALE).hip).toBeLessThan(gait(0, -1, SCALE).hip + 1e-9);
  });

  it('a planted foot is always reachable: legs never overstretch at any blend', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true }), x0, side, (run, d, sd) => {
        const g = gait(d, sd, SCALE, run);
        if (g.stance) expect(Math.hypot(g.x, g.y)).toBeLessThanOrEqual(2 * LEG);
      })
    );
  });

  it('walking swings the arms and lifts the feet less than running', () => {
    const peak = (f: (d: number) => number, run: number) => Math.max(...samples(run, d => Math.abs(f(d))));
    expect(peak(d => armPose(d, 1, SCALE, 0).upper, 0)).toBeLessThan(peak(d => armPose(d, 1, SCALE, 1).upper, 1) * 0.6);
    const lift = (run: number) =>
      Math.max(...samples(run, d => gait(d, -1, SCALE, run).hip - gait(d, -1, SCALE, run).y));
    expect(lift(0)).toBeLessThan(lift(1) * 0.4);
  });
});

describe('foot roll', () => {
  it('lands toe-up, pushes off toe-down, and stays within a natural range', () => {
    fc.assert(
      fc.property(x0, side, (d, sd) => {
        const g = gait(d, sd, SCALE);
        expect(Math.abs(g.roll)).toBeLessThanOrEqual(0.5 + 1e-9);
        expect(gait(d, sd, SCALE).stance).toBe(g.stance);
      })
    );
    const s = strideLength(SCALE);
    expect(gait(s * 0.001, -1, SCALE, 0).roll).toBeGreaterThan(0.4); // walking lands on the heel
    expect(gait(s * 0.001, -1, SCALE).roll).toBeLessThan(0); // running lands on the forefoot
    expect(gait(s * 0.35, -1, SCALE).roll).toBeLessThan(-0.4);
  });
});

describe('armPose', () => {
  const dist = fc.double({ min: 0, max: 3000, noNaN: true });

  it('swings opposite its same-side leg, within a small range, and bends the elbow forward', () => {
    fc.assert(
      fc.property(dist, side, (d, sd) => {
        const { upper, lower } = armPose(d, sd, SCALE);
        expect(Math.abs(upper)).toBeLessThanOrEqual(ARM_SWING + 1e-9);
        expect(lower).toBeGreaterThanOrEqual(upper);
        const leg = gait(d, sd, SCALE).x;
        if (Math.abs(leg) > REACH * 0.5) expect(Math.sign(upper)).toBe(-Math.sign(leg));
      })
    );
  });

  it('moves smoothly: the angle changes by at most 0.25 rad per 3.5px step', () => {
    fc.assert(
      fc.property(dist, side, (d, sd) => {
        const a = armPose(d, sd, SCALE);
        const b = armPose(d + 3.5, sd, SCALE);
        expect(Math.abs(b.upper - a.upper)).toBeLessThanOrEqual(0.25);
        expect(Math.abs(b.lower - a.lower)).toBeLessThanOrEqual(0.3);
      })
    );
  });
});
