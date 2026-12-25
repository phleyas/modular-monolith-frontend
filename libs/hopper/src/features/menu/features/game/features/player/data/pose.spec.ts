import { describe, expect, it } from 'vitest';
import { limbsOf, soleLift } from './pose';
import { SOLE } from './body';
import type { Player } from '../../../../../../../shared/data/types';

const player = (over: Partial<Player>) => ({ ground: true, vy: 0, hang: 0, ...over }) as Player;

describe('pose transitions', () => {
  it('eases the legs from the ground pose to the jump pose instead of snapping', () => {
    const p = player({});
    const before = limbsOf(p, 0, 0, 1, 1, null).legs[0].foot.x;
    Object.assign(p, { ground: false, vy: -11 });
    const first = limbsOf(p, 0, 0, 1, 1, null).legs[0].foot.x;
    let settled = first;
    for (let i = 0; i < 10; i++) settled = limbsOf(p, 0, 0, 1, 1, null).legs[0].foot.x;
    expect(Math.abs(first - before)).toBeLessThan(Math.abs(settled - before));
    expect(settled).not.toBeCloseTo(before, 0);
  });

  it('turns the arms smoothly from hanging into the climb instead of snapping', () => {
    const p = player({ ground: false, hang: 6, facing: 1, x: 0, y: 0 } as Partial<Player>);
    for (let i = 0; i < 12; i++) limbsOf(p, 0, 0, 0, 0, null);
    let last = limbsOf(p, 0, 0, 0, 0, null);
    p.climb = { t: 1, x0: 0, y0: 0, x: 10, y: -30 } as Player['climb'];
    for (let i = 0; i < 12; i++) {
      const next = limbsOf(p, 0, 0, 0, 0, null);
      for (const side of [-1, 1] as const) {
        const turn = next.armAngles(side).lower - last.armAngles(side).lower;
        expect(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))).toBeLessThan(0.6);
      }
      last = next;
    }
  });
});

describe('mocap poses', () => {
  const settle = (p: Player, squash = 0) => {
    let limbs = limbsOf(p, 0, 0, 1, 1, null, { squash });
    for (let i = 0; i < 12; i++) limbs = limbsOf(p, 0, 0, 1, 1, null, { squash });
    return limbs;
  };

  it('lands in a stride: the front foot reaches ahead of the hip and the back foot trails behind it', () => {
    const [back, front] = settle(player({ ground: false, vy: 8 })).legs;
    expect(front.foot.x).toBeGreaterThan(5);
    expect(back.foot.x).toBeLessThan(0);
  });

  it('sinks the hip into a landing while the feet stay on the floor', () => {
    const p = player({ walk: 0 } as Partial<Player>);
    const stand = settle(p);
    const squashed = settle(p, 1);
    expect(squashed.hipY).toBeGreaterThan(stand.hipY);
    squashed.legs.forEach((leg, i) =>
      expect(squashed.hipY + leg.foot.y).toBeCloseTo(stand.hipY + stand.legs[i].foot.y, 6)
    );
  });
});

describe('boot roll', () => {
  const lowest = (roll: number) =>
    Math.max(...[SOLE.heel, SOLE.ball].map(x => SOLE.y * Math.cos(roll) - x * Math.sin(roll))) - soleLift(roll);

  it('keeps the heel or the ball on the floor at any roll instead of sinking the sole', () => {
    for (const roll of [-0.9, -0.4, 0, 0.3, 0.6]) expect(lowest(roll)).toBeCloseTo(SOLE.y, 6);
  });
});
