import { goalOf, refreshRate, stepsDue } from './run-game';

const run = (frameMs: number, frames: number) => {
  let behind = 0;
  let steps = 0;
  for (let i = 0; i < frames; i++) {
    const due = stepsDue(behind, frameMs);
    behind = due.behind;
    steps += due.steps;
  }
  return steps;
};

describe('stepsDue', () => {
  it('runs the game at 60 steps a second whatever the screen refresh rate', () => {
    for (const hz of [30, 60, 75, 120, 144, 240])
      expect(Math.abs(run(1000 / hz, hz * 10) - 600)).toBeLessThanOrEqual(1);
  });

  it('runs one step per frame on a slightly jittery 60 Hz screen', () => {
    let behind = 0;
    for (const frameMs of [16.5, 16.9, 16.6, 16.8, 16.4, 16.7]) {
      const due = stepsDue(behind, frameMs);
      behind = due.behind;
      expect(due.steps).toBe(1);
    }
  });

  it('never skips or doubles a step on a screen a hair off 60 Hz', () => {
    for (const frameMs of [1000 / 59.94, 1000 / 60.05]) {
      let behind = 0;
      for (let i = 0; i < 3600; i++) {
        const due = stepsDue(behind, frameMs + (i % 2 ? 0.2 : -0.2));
        behind = due.behind;
        expect(due.steps).toBe(1);
      }
    }
  });

  it('catches up at most five steps after a long pause', () => {
    expect(stepsDue(0, 5000)).toEqual({ steps: 5, behind: 0 });
  });
});

describe('refreshRate', () => {
  it('reads the screen rate from frame gaps, ignoring the odd slow frame', () => {
    expect(refreshRate([6.9, 7, 6.9, 40, 6.95, 7, 6.9])).toBe(144);
    expect(refreshRate([16.6, 16.7, 33.4, 16.7, 16.6])).toBe(60);
  });
});

describe('goalOf', () => {
  const key = (got: boolean) => ({ x: 1000, y: 0, w: 16, h: 16, got });
  const plates = [
    { x: 200, y: 0, w: 40, h: 8 },
    { x: 3000, y: 0, w: 40, h: 8 },
  ];
  type State = Parameters<typeof goalOf>[0];
  const cube = (x: number, held = false) => ({ x, y: 0, w: 24, h: 24, held }) as State['cubes'][number];
  const at = (x: number, open: boolean, got: boolean, cubes: State['cubes'] = [], status: State['status'] = 'play') =>
    goalOf({ open, key: key(got), plates, cubes, player: { x, y: 0 } as State['player'], status });
  it('counts goals done in any order and names the nearest still to do', () => {
    expect(at(0, false, false)).toEqual({ goal: 0, done: 0, total: 4 });
    expect(at(900, false, false)).toEqual({ goal: 1, done: 0, total: 4 });
    expect(at(2900, false, false)).toEqual({ goal: 0, done: 0, total: 4 });
    expect(at(0, true, false)).toEqual({ goal: 1, done: 2, total: 4 });
    expect(at(900, false, true)).toEqual({ goal: 0, done: 1, total: 4 });
    expect(at(0, true, true)).toEqual({ goal: 2, done: 3, total: 4 });
    expect(at(0, true, true, [], 'win')).toEqual({ goal: 2, done: 4, total: 4 });
  });
  it('counts each plate with a cube resting on it', () => {
    expect(at(0, false, false, [cube(210)])).toEqual({ goal: 1, done: 1, total: 4 });
    expect(at(0, false, false, [cube(210, true)])).toEqual({ goal: 0, done: 0, total: 4 });
    expect(at(0, false, true, [cube(210)])).toEqual({ goal: 0, done: 2, total: 4 });
  });
});
