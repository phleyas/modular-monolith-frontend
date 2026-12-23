import { GROUND } from '../../../../../../../../../shared/data/constants';
import { SWING } from '../../../../../../../../../shared/data/rules';
import type { GameState } from '../../../../../../../../../shared/data/types';
import { swingSword } from './rules';

const world = (gap: number, facing = 1) => {
  const player = { x: 400, y: GROUND - 40, w: 24, h: 40, facing };
  const enemy = { x: facing > 0 ? 424 + gap : 400 - gap - 24, y: GROUND - 24, w: 24, h: 24, dead: false };
  return { state: { player, enemies: [enemy], cooldown: 0, score: 0 } as unknown as GameState, enemy };
};

describe('combat rules', () => {
  it('an attack kills a slime within reach in front and scores 50', () => {
    const { state, enemy } = world(10);
    swingSword(state, true);
    expect(enemy.dead).toBe(true);
    expect(state.score).toBe(50);
    expect(state.cooldown).toBeGreaterThan(SWING);
  });

  it('works to the left as well', () => {
    const { state, enemy } = world(10, -1);
    swingSword(state, true);
    expect(enemy.dead).toBe(true);
  });

  it('misses a slime out of reach', () => {
    const { state, enemy } = world(80);
    swingSword(state, true);
    expect(enemy.dead).toBe(false);
  });

  it('does nothing without an attack, and cannot swing again during cooldown', () => {
    const { state, enemy } = world(10);
    swingSword(state, false);
    expect(enemy.dead).toBe(false);
    state.cooldown = SWING * 2;
    swingSword(state, true);
    expect(state.cooldown).toBe(SWING * 2 - 1);
  });

  it('does not score a slime twice', () => {
    const { state } = world(10);
    swingSword(state, true);
    swingSword(state, false);
    expect(state.score).toBe(50);
  });
});
