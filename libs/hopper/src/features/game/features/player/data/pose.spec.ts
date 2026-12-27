import { describe, expect, it } from 'vitest';
import { limbsOf, soleLift } from './pose';
import { SOLE } from './body';
import { heroOf, seedState } from '../../../../../test-helpers';
import type { Hero } from '../../../data/world';
import * as ecs from '../../../data/world';

const player = (
  over: Partial<{ ground: boolean; vy: number; hang: number; facing: number; x: number; y: number; walk: number }>
) => {
  const state = seedState({
    player: {
      x: over.x ?? 0,
      y: over.y ?? 0,
      w: 24,
      h: 30,
      facing: over.facing ?? 1,
      ground: over.ground ?? true,
      vy: over.vy ?? 0,
      hang: over.hang ?? 0,
      walk: over.walk ?? 0,
    },
    platforms: [],
  });
  return { state, hero: heroOf(state) };
};

describe('pose transitions', () => {
  it('eases the legs from the ground pose to the jump pose instead of snapping', () => {
    const { state, hero } = player({});
    const before = limbsOf(hero, 0, 0, 1, 1, null).legs[0].foot.x;
    ecs.grounded(state, ecs.playerOf(state)).on = false;
    ecs.velocity(state, ecs.playerOf(state)).vy = -11;
    const first = limbsOf(hero, 0, 0, 1, 1, null).legs[0].foot.x;
    let settled = first;
    for (let i = 0; i < 10; i++) settled = limbsOf(hero, 0, 0, 1, 1, null).legs[0].foot.x;
    expect(Math.abs(first - before)).toBeLessThan(Math.abs(settled - before));
    expect(settled).not.toBeCloseTo(before, 0);
  });

  it('leaves the wall pose once cling frames drop to zero', () => {
    const clinging = player({ ground: false });
    clinging.state.components.cling[String(ecs.playerOf(clinging.state))] = { frames: 4 };
    const wall = limbsOf(clinging.hero, 0, 0, 0, 0, null);
    const released = player({ ground: true });
    released.state.components.cling[String(ecs.playerOf(released.state))] = { frames: 0 };
    const stand = limbsOf(released.hero, 0, 0, 0, 0, null);
    expect(wall.hipY).toBe(-27);
    expect(stand.hipY).not.toBe(wall.hipY);
    expect(stand.legs[0].foot.x).not.toBe(wall.legs[0].foot.x);
  });

  it('turns the arms smoothly from hanging into the climb instead of snapping', () => {
    const { state, hero } = player({ ground: false, hang: 6, facing: 1, x: 0, y: 0 });
    for (let i = 0; i < 12; i++) limbsOf(hero, 0, 0, 0, 0, null);
    let last = limbsOf(hero, 0, 0, 0, 0, null);
    state.components.climb[String(ecs.playerOf(state))] = { t: 1, x0: 0, y0: 0, x: 10, y: -30 };
    for (let i = 0; i < 12; i++) {
      const next = limbsOf(hero, 0, 0, 0, 0, null);
      for (const side of [-1, 1] as const) {
        const turn = next.armAngles(side).lower - last.armAngles(side).lower;
        expect(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))).toBeLessThan(0.6);
      }
      last = next;
    }
  });
});

describe('mocap poses', () => {
  const settle = (hero: Hero, squash = 0) => {
    let limbs = limbsOf(hero, 0, 0, 1, 1, null, { squash });
    for (let i = 0; i < 12; i++) limbs = limbsOf(hero, 0, 0, 1, 1, null, { squash });
    return limbs;
  };

  it('lands in a stride: the front foot reaches ahead of the hip and the back foot trails behind it', () => {
    const [back, front] = settle(player({ ground: false, vy: 8 }).hero).legs;
    expect(front.foot.x).toBeGreaterThan(5);
    expect(back.foot.x).toBeLessThan(0);
  });

  it('sinks the hip into a landing while the feet stay on the floor', () => {
    const { hero } = player({ walk: 0 });
    const stand = settle(hero);
    const squashed = settle(hero, 1);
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
