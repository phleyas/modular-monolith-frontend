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
