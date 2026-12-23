// bounding-box height/width of a person falling over (kubapok/human-motion-classification, falling.tsv, second fall), one sample per video frame
const RATIO = [
  2.39, 2.09, 1.87, 1.68, 1.51, 1.36, 1.24, 1.13, 1.08, 0.98, 0.89, 0.8, 0.73, 0.67, 0.6, 0.53, 0.47, 0.43, 0.39, 0.35,
  0.32,
];
const FRAMES_PER_SAMPLE = 2;

const tilt = (ratio: number) => Math.atan2(1, ratio);
const first = tilt(RATIO[0]);
const last = tilt(RATIO[RATIO.length - 1]);

// 0 = upright, PI / 2 = flat on the ground; follows how the box flattens in the recording
export function fallAngle(frame: number) {
  const at = Math.min(RATIO.length - 1, Math.max(0, frame / FRAMES_PER_SAMPLE));
  const i = Math.min(RATIO.length - 2, Math.floor(at));
  const ratio = RATIO[i] + (RATIO[i + 1] - RATIO[i]) * (at - i);
  return ((tilt(ratio) - first) / (last - first)) * (Math.PI / 2);
}
