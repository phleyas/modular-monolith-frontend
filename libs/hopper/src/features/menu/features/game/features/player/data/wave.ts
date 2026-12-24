import { WAVE_FRAMES } from '../../../../../../../shared/data/rules';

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
  sway: 0.4,
  hz: 1.1,
};

// a pivot in two steps, both ways: the head looks first, the near foot steps round, the body follows, the far foot
// closes; [start, end] frames from the start of each turn
const TURN = { head: [0, 22], near: [4, 22], body: [6, 34], far: [18, 38] } as const;
const TURN_BACK = 40;
const STEP_LIFT = 2.6;

export function wavePose(frames: number) {
  const back = WAVE_FRAMES - TURN_BACK;
  const toward = ([start, end]: readonly [number, number]) =>
    smooth(start, end, frames) * (1 - smooth(back + start, back + end, frames));
  const yawOf = (progress: number) => (Math.PI / 2) * (1 - progress);
  // a foot leaves the floor halfway through its step, both on the way round and back
  const lift = ([start, end]: readonly [number, number]) =>
    STEP_LIFT *
    (Math.sin(Math.PI * smooth(start, end, frames)) + Math.sin(Math.PI * smooth(back + start, back + end, frames)));
  const turn = toward(TURN.body);
  const raise = smooth(20, WAVE.rise + 8, frames) * (1 - smooth(back - 22, back + 4, frames));
  const phase = (2 * Math.PI * WAVE.hz * (frames - WAVE.rise)) / 60;
  const sway = Math.sin(phase) * WAVE.sway * raise;
  const steps = [lift(TURN.near), lift(TURN.far)] as const;
  return {
    turn,
    raise,
    sway,
    // the elbow swings a little with the hand, a beat behind it
    elbowSway: Math.sin(phase - 0.8) * 0.12 * raise,
    yaw: yawOf(turn),
    head: yawOf(toward(TURN.head)),
    feet: [yawOf(toward(TURN.near)), yawOf(toward(TURN.far))] as const,
    steps,
    // the body dips onto each landing foot, then settles its weight on the far hip while waving
    dip: 0.35 * (steps[0] + steps[1]),
    shift: 1.4 * raise + 0.3 * Math.sin(phase * 0.5) * raise,
  };
}
export type WavePose = ReturnType<typeof wavePose>;

// yaw: 0 faces the camera, PI/2 is the profile. a robed body is about 0.3 as deep as it is wide, so the
// profile does not thin to a sliver; it hands over to the 3D front model early in the turn
const DEPTH = 0.3;
export const sideWidth = (yaw: number) => Math.min(1, Math.sin(yaw) + DEPTH * Math.cos(yaw));
// each view is blended whole (see drawPlayer), so a short fade early in the turn keeps the two hoods from doubling
export const frontShare = (turn: number) => smooth(0.05, 0.3, turn);
