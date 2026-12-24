import { lerp, SWING } from '../../../../../../../shared/data/rules';

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (start: number, end: number, progress: number) => {
  const amount = clamp01((progress - start) / (end - start));
  return amount * amount * (3 - 2 * amount);
};

// front foot relative to the hip (x forward, y down): the knee comes up with the boot tucked under it,
// then the leg snaps out at hip height (HumanML3D front kicks, 18 clips) while the trunk leans back to balance
export const KICK = { chamber: [12, 14], extend: [29.5, -1], lean: -0.3 };

// same timing as the slash; the leg is out while the hit box is live (the first half of the cooldown)
export function kickPose(cooldown: number) {
  const progress = clamp01(1 - cooldown / (2 * SWING));
  const up = smooth(0, 0.12, progress) * (1 - smooth(0.6, 0.95, progress));
  const snap = smooth(0.1, 0.2, progress) * (1 - smooth(0.42, 0.6, progress));
  return {
    up,
    foot: { x: lerp(KICK.chamber[0], KICK.extend[0], snap), y: lerp(KICK.chamber[1], KICK.extend[1], snap) },
    lean: KICK.lean * up,
  };
}
export type KickPose = ReturnType<typeof kickPose>;
