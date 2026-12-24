import { describe, expect, it } from 'vitest';
import { limbsOf } from './pose';
import type { Player } from '../../../../../../../shared/data/types';

const player = (over: Partial<Player>) => ({ ground: true, vy: 0, hang: 0, ...over }) as Player;

describe('pose transitions', () => {
  it('eases the legs from the ground pose to the jump pose instead of snapping', () => {
    const p = player({});
    const before = limbsOf(p, 0, 0, 1, 1, null).legs[0].foot.y;
    Object.assign(p, { ground: false, vy: -11 });
    const first = limbsOf(p, 0, 0, 1, 1, null).legs[0].foot.y;
    let settled = first;
    for (let i = 0; i < 10; i++) settled = limbsOf(p, 0, 0, 1, 1, null).legs[0].foot.y;
    expect(Math.abs(first - before)).toBeLessThan(Math.abs(settled - before));
    expect(settled).not.toBeCloseTo(before, 0);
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
