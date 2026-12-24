import { SWING } from '../../../../../../../shared/data/rules';
import { KICK, kickPose } from './kick';

const TOTAL = 2 * SWING;
const poses = Array.from({ length: TOTAL + 1 }, (_, i) => kickPose(TOTAL - i));

describe('kickPose (front kick)', () => {
  it('starts and ends with the foot down and the trunk upright', () => {
    for (const pose of [poses[0], poses[TOTAL]]) {
      expect(pose.up).toBeCloseTo(0, 6);
      expect(pose.lean).toBeCloseTo(0, 6);
    }
  });

  it('chambers the knee first, then is fully extended at hip height while the hit box is live', () => {
    expect(poses[1].foot.x).toBeLessThan(KICK.extend[0] - 5);
    const live = poses.slice(1, SWING);
    const peak = live.reduce((best, pose) => (pose.foot.x > best.foot.x ? pose : best));
    expect(peak.foot.x).toBeCloseTo(KICK.extend[0], 1);
    expect(peak.up).toBeCloseTo(1, 6);
    expect(peak.lean).toBeLessThan(0);
  });
});
