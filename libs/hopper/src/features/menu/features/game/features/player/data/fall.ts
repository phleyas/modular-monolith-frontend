import { solveLeg } from './gait';
import { lerp } from '../../../../../../../shared/data/rules';
import type { limbsOf } from './pose';

// CMU mocap 90_18 "RugPullFall" (mocap.cs.cmu.edu, free for all uses), side-on and scaled to the player's body, every 5th frame of 120 fps.
// hipX, hipY, torso lean, then left foot (x, y below hip), right foot, left arm (upper, lower), right arm (upper, lower)
const KEYS = [
  [0.0, 30.9, -0.01, 11.6, 22.3, 11.7, 22.6, -0.03, 0.44, -0.15, 0.41],
  [0.1, 29.9, -0.07, 14.2, 20.7, 14.4, 20.9, -0.14, 0.56, -0.2, 0.44],
  [0.5, 28.5, -0.19, 16.2, 19.0, 16.7, 19.0, -0.29, 0.61, -0.31, 0.46],
  [1.0, 26.8, -0.33, 18.1, 17.3, 18.9, 16.9, -0.39, 0.59, -0.39, 0.4],
  [1.4, 24.7, -0.46, 19.9, 15.3, 20.9, 14.4, -0.46, 0.53, -0.44, 0.31],
  [1.9, 22.2, -0.57, 21.5, 12.9, 22.7, 11.5, -0.51, 0.46, -0.48, 0.24],
  [2.1, 19.1, -0.66, 22.9, 10.3, 24.0, 8.2, -0.51, 0.39, -0.5, 0.17],
  [2.4, 15.5, -0.72, 24.2, 6.9, 24.9, 4.5, -0.47, 0.31, -0.52, 0.12],
  [2.7, 11.3, -0.76, 24.9, 2.9, 25.2, 0.3, -0.39, 0.27, -0.53, 0.12],
  [2.9, 7.0, -0.83, 25.0, -1.4, 24.8, -3.8, -0.43, 0.45, -0.72, 0.63],
  [3.2, 4.6, -1.03, 24.6, -4.3, 24.4, -5.0, -0.44, 0.84, -0.61, 0.78],
  [3.1, 4.8, -1.24, 24.4, -5.2, 24.6, -3.4, -0.03, 0.64, -0.27, 0.62],
  [3.0, 5.8, -1.35, 24.2, -5.1, 24.3, -1.5, 0.0, 0.81, -0.18, 0.66],
  [2.4, 6.7, -1.37, 24.4, -4.7, 24.4, -1.3, 0.0, 1.05, -0.22, 0.73],
  [1.7, 7.3, -1.4, 24.5, -4.1, 24.5, -1.3, 0.03, 1.22, -0.23, 0.83],
];
const GAME_FRAMES_PER_KEY = 3.5;
const BLEND_FRAMES = 10;
const ANKLE = 8.6;
const BOOT = 1.5;
const STAND_FOOT_X = KEYS[0][3];

export const FALL_FRAMES = Math.round((KEYS.length - 1) * GAME_FRAMES_PER_KEY);

const smooth = (t: number) => t * t * (3 - 2 * t);

// Catmull-Rom through the keys, so speed changes gradually instead of kinking at every key
const keyAt = (frame: number, column: number) => {
  const at = Math.min(KEYS.length - 1, Math.max(0, frame / GAME_FRAMES_PER_KEY));
  const i = Math.min(KEYS.length - 2, Math.floor(at));
  const t = at - i;
  const p0 = KEYS[Math.max(0, i - 1)][column];
  const p1 = KEYS[i][column];
  const p2 = KEYS[i + 1][column];
  const p3 = KEYS[Math.min(KEYS.length - 1, i + 2)][column];
  return (
    0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
  );
};

export function fallPose(standing: ReturnType<typeof limbsOf>, frame: number) {
  const blend = smooth(Math.min(1, frame / BLEND_FRAMES));
  const hipY = lerp(standing.hipY, -keyAt(frame, 1), blend);
  const legs = standing.legs.map(leg => {
    const column = leg.side === -1 ? 3 : 5;
    const footX = lerp(leg.foot.x, keyAt(frame, column) - STAND_FOOT_X, blend);
    // boots stay on the floor, which is -hipY below the hip
    const footY = Math.min(-hipY - BOOT, lerp(leg.foot.y, keyAt(frame, column + 1) + ANKLE, blend));
    return { ...solveLeg(footX, footY), side: leg.side, roll: lerp(leg.roll, 0, blend) };
  });
  return {
    legs,
    armAngles: (side: -1 | 1) => {
      const now = standing.armAngles(side);
      const column = side === -1 ? 7 : 9;
      return {
        upper: lerp(now.upper, keyAt(frame, column), blend),
        lower: lerp(now.lower, keyAt(frame, column + 1), blend),
      };
    },
    hipY,
    hunch: keyAt(frame, 2),
    blend,
  };
}
