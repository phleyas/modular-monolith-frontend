import { describe, expect, it } from 'vitest';
import { CLOAK, stepCloth, type Shape, type Vec } from './cloth';
import { lerp } from '../../../../../../../shared/data/rules';

const { cols: COLS, rows: ROWS } = CLOAK;

const hemOf = (points: Vec[]) => points[(ROWS - 1) * COLS];

describe('mass-spring cloak', () => {
  it('trails behind when the body runs, and settles back when it stops', () => {
    const owner = {};
    let x = 0;
    const pin = (local: Vec) => ({ x: x + local.x, y: local.y });
    let points = stepCloth(owner, CLOAK, pin, 0, 1);
    for (let t = 1; t <= 200; t++) points = stepCloth(owner, CLOAK, pin, t, 1);
    const settled = hemOf(points).x - x;
    for (let t = 201; t <= 260; t++) {
      x += 4;
      points = stepCloth(owner, CLOAK, pin, t, 1);
    }
    expect(hemOf(points).x - x).toBeLessThan(settled - 4);
    for (let t = 261; t <= 600; t++) points = stepCloth(owner, CLOAK, pin, t, 1);
    expect(Math.abs(hemOf(points).x - x - settled)).toBeLessThan(1);
  });

  it('never stretches far past its rest length, even under a violent shake', () => {
    const owner = {};
    let x = 0;
    const pin = (local: Vec) => ({ x: x + local.x, y: local.y });
    const rest = stepCloth(owner, CLOAK, pin, 0, 1);
    const restDrop = hemOf(rest).y - rest[0].y;
    for (let t = 1; t <= 120; t++) {
      x += t % 10 < 5 ? 30 : -30;
      const points = stepCloth(owner, CLOAK, pin, t, 1);
      expect(points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
      expect(Math.hypot(hemOf(points).x - points[0].x, hemOf(points).y - points[0].y)).toBeLessThan(restDrop * 1.6);
    }
  });

  it('is the same every run for the same ticks', () => {
    const run = () => {
      const owner = {};
      let points: Vec[] = [];
      for (let t = 0; t < 50; t++) points = stepCloth(owner, CLOAK, l => ({ x: l.x + t * 3, y: l.y - t }), t, 1);
      return points;
    };
    expect(run()).toEqual(run());
  });

  it('mirrors around the body on a turn instead of folding inside out', () => {
    const owner = {};
    let facing = 1;
    const pin = (local: Vec) => ({ x: 100 + facing * local.x, y: local.y });
    for (let t = 0; t <= 60; t++) stepCloth(owner, CLOAK, pin, t, facing);
    facing = -1;
    const points = stepCloth(owner, CLOAK, pin, 61, facing);
    for (let r = 0; r < ROWS; r++) expect(points[r * COLS].x).toBeGreaterThan(points[r * COLS + COLS - 1].x);
  });

  it('keeps a held shape open when its limb points up instead of folding flat', () => {
    const sleeve: Shape = {
      key: 'sleeve',
      cols: 4,
      rows: 3,
      rest: (c, r) => ({ x: c * 3, y: (r - 1) * lerp(2.6, 5, c / 3) }),
      pinned: (c, r) => c === 0 || (r === 1 && c <= 2),
      keep: { pull: 0.4, reach: 2.5 },
    };
    const owner = {};
    let y = 0;
    let vy = -10;
    const pin = (local: Vec) => ({ x: local.y, y: y - local.x });
    let points: Vec[] = [];
    for (let t = 0; t <= 40; t++) {
      vy += 0.5;
      y += vy;
      points = stepCloth(owner, sleeve, pin, t, 1);
    }
    const width = Math.abs(points[3].x - points[2 * 4 + 3].x);
    expect(width).toBeGreaterThan(5);
  });

  it('runs steadily at 120 Hz, where every other frame draws the body between two game steps', () => {
    const owner = {};
    const speed = 5;
    const offsets: number[] = [];
    for (let frame = 0; frame < 400; frame++) {
      const time = Math.floor(frame / 2);
      const x = speed * (time - 1 + (frame % 2) / 2);
      const pin = (local: Vec) => ({ x: x + local.x, y: local.y });
      const points = stepCloth(owner, CLOAK, pin, time, 1);
      if (frame > 200) offsets.push(hemOf(points).x - x);
    }
    const shake = Math.max(...offsets.slice(1).map((offset, i) => Math.abs(offset - offsets[i])));
    expect(shake).toBeLessThan(0.5);
  });
});
