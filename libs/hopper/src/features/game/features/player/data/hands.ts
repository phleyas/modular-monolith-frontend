import { SWING } from '../../../../../shared/level/rules';
import { swordPose } from './sword';

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (start: number, end: number, progress: number) => {
  const amount = clamp01((progress - start) / (end - start));
  return amount * amount * (3 - 2 * amount);
};

export const REST_OPEN = 0.3;

// twist turns the palm about the fingers, so a raised hand can show its palm to the camera
export type HandPose = { open: number; fist?: number; turn?: number; flat?: number; twist?: number };

export function swordHands(cooldown: number): { front: HandPose; back: HandPose } {
  const progress = clamp01(1 - cooldown / (2 * SWING));
  const pose = swordPose(cooldown);
  const grip = smooth(0, 0.06, progress) * (1 - smooth(0.9, 1, progress));
  const hold = smooth(0, 0.08, progress) * (1 - smooth(0.85, 1, progress));
  const swept = 1 - pose.theta / Math.PI;
  return {
    front: { open: REST_OPEN * (1 - grip), fist: grip, turn: -1.1 * swept * pose.d },
    back: { open: REST_OPEN * (1 - hold), fist: hold },
  };
}

export function climbHands(climb: number | undefined): HandPose {
  if (climb === undefined) return { open: 0.1, fist: 0.7 };
  const press = smooth(0.45, 0.7, climb);
  return { open: press, fist: 1 - press, flat: press };
}
