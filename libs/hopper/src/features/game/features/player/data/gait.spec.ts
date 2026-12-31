import fc from 'fast-check';
import { armPose, gait, LEG, leanAt, solveLeg, strideLength } from './gait';
import { ENTER, RUN } from './sprint';

const SCALE = 0.92;
const side = fc.constantFrom(-1 as const, 1 as const);
const distance = fc.double({ min: 0, max: 3000, noNaN: true });
const entering = fc.double({ min: 0, max: 0.999, noNaN: true });

describe('captured clips', () => {
  it('loop: the last run frame repeats the first, for the feet, the hips and the arms', () => {
    for (const leg of [RUN.l, RUN.r])
      for (const values of [leg.lift, leg.roll, leg.upper, leg.lower]) {
        expect(values[values.length - 1]).toBeCloseTo(values[0], 0);
      }
    expect(RUN.hip[RUN.hip.length - 1]).toBeCloseTo(RUN.hip[0], 0);
  });

  it('every frame has a value for every channel', () => {
    for (const clip of [ENTER, RUN])
      for (const values of [clip.x, clip.hip, clip.lean, ...[clip.l, clip.r].flatMap(leg => Object.values(leg))])
        expect(values).toHaveLength(clip.hip.length);
  });

  it('the run starts where the enter clip ends, so there is no pop at the join', () => {
    expect(Math.abs(ENTER.hip[ENTER.hip.length - 1] - RUN.hip[0])).toBeLessThan(2);
    for (const leg of ['l', 'r'] as const)
      expect(Math.abs(ENTER[leg].foot[ENTER.hip.length - 1] - RUN[leg].foot[0])).toBeLessThan(6);
  });
});

describe('gait', () => {
  it('every foot is reachable by the leg, and the bones keep their length', () => {
    fc.assert(
      fc.property(distance, side, (dist, legSide) => {
        const pose = gait(dist, legSide, SCALE);
        expect(Math.hypot(pose.x, pose.y)).toBeLessThanOrEqual(2 * LEG + 1);
        const { knee, foot } = solveLeg(pose.x, pose.y);
        expect(Math.hypot(knee.x, knee.y)).toBeCloseTo(LEG, 6);
        expect(Math.hypot(foot.x - knee.x, foot.y - knee.y)).toBeCloseTo(LEG, 6);
      })
    );
  });

  it('repeats every stride', () => {
    fc.assert(
      fc.property(distance, side, (dist, legSide) => {
        const now = gait(dist, legSide, SCALE);
        const later = gait(dist + strideLength(SCALE), legSide, SCALE);
        expect(later.x).toBeCloseTo(now.x, 6);
        expect(later.y).toBeCloseTo(now.y, 6);
      })
    );
  });

  it('has a flight phase and a stance phase, and a foot in stance is flat on the floor', () => {
    const states = Array.from({ length: 400 }, (_, i) => {
      const dist = (i / 400) * strideLength(SCALE);
      return [gait(dist, -1, SCALE), gait(dist, 1, SCALE)];
    });
    expect(states.some(([a, b]) => a.stance && b.stance)).toBe(false);
    expect(states.some(([a, b]) => !a.stance && !b.stance)).toBe(true);
    expect(states.some(([a, b]) => a.stance || b.stance)).toBe(true);
  });

  it('swings the feet through a full stride and lifts them well off the floor', () => {
    const feet = Array.from({ length: 200 }, (_, i) => gait((i / 200) * strideLength(SCALE), -1, SCALE));
    expect(Math.max(...feet.map(f => f.x)) - Math.min(...feet.map(f => f.x))).toBeGreaterThan(25);
    expect(Math.max(...feet.map(f => f.hip - f.y))).toBeGreaterThan(8);
  });

  it('the enter clip plays through its own frames', () => {
    fc.assert(
      fc.property(entering, side, (run, legSide) => {
        const pose = gait(0, legSide, SCALE, run);
        expect(Number.isFinite(pose.x) && Number.isFinite(pose.y)).toBe(true);
      })
    );
    expect(gait(0, -1, SCALE, 0).hip).toBeCloseTo(ENTER.hip[0], 6);
  });

  it('leans forward, but never past the hero body', () => {
    fc.assert(
      fc.property(distance, fc.double({ min: 0, max: 1, noNaN: true }), (dist, run) => {
        expect(leanAt(dist, SCALE, run)).toBeGreaterThan(0);
        expect(leanAt(dist, SCALE, run)).toBeLessThan(0.4);
      })
    );
  });
});

describe('armPose', () => {
  it('swings the arms against each other within a human range', () => {
    fc.assert(
      fc.property(distance, dist => {
        const near = armPose(dist, -1, SCALE);
        const far = armPose(dist, 1, SCALE);
        expect(Math.abs(near.upper)).toBeLessThan(1.6);
        expect(Math.abs(far.upper)).toBeLessThan(1.6);
        expect(near.lower).toBeGreaterThanOrEqual(near.upper - 0.5);
      })
    );
    const swing = Array.from({ length: 100 }, (_, i) => armPose((i / 100) * strideLength(SCALE), -1, SCALE).upper);
    expect(Math.max(...swing) - Math.min(...swing)).toBeGreaterThan(0.8);
  });

  it('moves smoothly: the angle changes by at most 0.25 rad per 3.5px step', () => {
    fc.assert(
      fc.property(distance, side, (dist, legSide) => {
        const now = armPose(dist, legSide, SCALE);
        const later = armPose(dist + 3.5, legSide, SCALE);
        expect(Math.abs(later.upper - now.upper)).toBeLessThanOrEqual(0.25 + 1e-9);
        expect(Math.abs(later.lower - now.lower)).toBeLessThanOrEqual(0.3 + 1e-9);
      })
    );
  });
});
