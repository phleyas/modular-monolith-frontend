import { WAVE_FRAMES } from '../../../../../shared/level/rules';

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (start: number, end: number, at: number) => {
  const amount = clamp01((at - start) / (end - start));
  return amount * amount * (3 - 2 * amount);
};

// HumanML3D one-hand waves (102 clips), relative to the shoulder (out to the waving side, down, toward the camera):
// the elbow ~6.7 out, 4 below and 5.4 forward, the hand ~5 out, 4.4 above and 10 forward; the arm is up in ~0.7 s,
// and the hand swings ~7 side to side at ~1.1 Hz
export const WAVE = {
  elbow: [6.7, 4.1, 5.4] as const,
  hand: [5.1, -4.4, 10] as const,
  rise: 40,
  sway: 0.55,
  hz: 1.1,
};

// the first 90° of Quaternius UAL Turn180_R (CC0, via kinemiq.app) at 60 game frames per second: [frame, share of the turn].
// The near foot steps out first, the body (head and hood with it) follows, and the far foot closes last; each foot lifts ~1.6.
type Keys = readonly (readonly [number, number])[];
const TURN = {
  near: [
    [0, 0],
    [20, 0.62],
    [40, 0.62],
    [52, 1],
  ],
  body: [
    [0, 0],
    [50, 1],
  ],
  far: [
    [0, 0],
    [26, 0],
    [46, 1],
  ],
} as const satisfies Record<string, Keys>;
const STEPS = { near: [4, 20], far: [26, 46] } as const;
const TURN_BACK = 52;
const STEP_LIFT = 1.6;

const ease = (keys: Keys, at: number) => {
  for (let i = 0; i < keys.length - 1; i++) {
    const [[f0, v0], [f1, v1]] = [keys[i], keys[i + 1]];
    if (at <= f1) return v0 + (v1 - v0) * smooth(f0, f1, at);
  }
  return keys[keys.length - 1][1];
};

export function wavePose(frames: number) {
  const back = WAVE_FRAMES - TURN_BACK;
  const toward = (keys: Keys) => ease(keys, frames) * (1 - ease(keys, frames - back));
  const yawOf = (progress: number) => (Math.PI / 2) * (1 - progress);
  const lift = ([start, end]: readonly [number, number]) =>
    STEP_LIFT *
    (Math.sin(Math.PI * smooth(start, end, frames)) + Math.sin(Math.PI * smooth(back + start, back + end, frames)));
  const turn = toward(TURN.body);
  const raise = smooth(20, WAVE.rise + 8, frames) * (1 - smooth(back - 22, back + 4, frames));
  const phase = (2 * Math.PI * WAVE.hz * (frames - WAVE.rise)) / 60;
  const sway = Math.sin(phase) * WAVE.sway * raise;
  const steps = [lift(STEPS.near), lift(STEPS.far)] as const;
  return {
    turn,
    raise,
    sway,
    elbowSway: Math.sin(phase - 0.8) * 0.12 * raise,
    yaw: yawOf(turn),
    feet: [yawOf(toward(TURN.near)), yawOf(toward(TURN.far))] as const,
    steps,
    dip: 0.35 * (steps[0] + steps[1]),
    shift: 1.4 * raise + 0.3 * Math.sin(phase * 0.5) * raise,
  };
}
export type WavePose = ReturnType<typeof wavePose>;

const DEPTH = 0.3;
export const sideWidth = (yaw: number) => Math.min(1, Math.sin(yaw) + DEPTH * Math.cos(yaw));
export const frontShare = (turn: number) => smooth(0.05, 0.3, turn);
