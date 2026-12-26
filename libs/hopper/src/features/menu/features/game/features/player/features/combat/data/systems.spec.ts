import { GROUND } from '../../../../../../../../../shared/data/constants';
import { isKicking, SWING } from '../../../../../../../../../shared/data/rules';
import type { GameState } from '../../../../../../../../../shared/data/types';
import fc from 'fast-check';
import * as ecs from '../../../../../../../../../shared/ecs/world';
import { attackOf, KICK_SPEED, combatSystem } from './systems';

const world = (gap: number, facing = 1) => {
  const player = { x: 400, y: GROUND - 40, w: 24, h: 40, facing, ground: true, vx: 0 };
  const enemy = { x: facing > 0 ? 424 + gap : 400 - gap - 24, y: GROUND - 24, w: 24, h: 24, dead: false };
  return { state: { player, enemies: [enemy], cubes: [], cooldown: 0, score: 0 } as unknown as GameState, enemy };
};

describe('combat rules', () => {
  it('an attack kills a slime within reach in front and scores 50', () => {
    const { state, enemy } = world(10);
    combatSystem(ecs.simOf(state), true);
    expect(enemy.dead).toBe(true);
    expect(state.score).toBe(50);
    expect(state.cooldown).toBeGreaterThan(SWING);
  });

  it('works to the left as well', () => {
    const { state, enemy } = world(10, -1);
    combatSystem(ecs.simOf(state), true);
    expect(enemy.dead).toBe(true);
  });

  it('misses a slime out of reach', () => {
    const { state, enemy } = world(80);
    combatSystem(ecs.simOf(state), true);
    expect(enemy.dead).toBe(false);
  });

  it('does nothing without an attack, and cannot swing again during cooldown', () => {
    const { state, enemy } = world(10);
    combatSystem(ecs.simOf(state), false);
    expect(enemy.dead).toBe(false);
    state.cooldown = SWING * 2;
    combatSystem(ecs.simOf(state), true);
    expect(state.cooldown).toBe(SWING * 2 - 1);
  });

  it('does not score a slime twice', () => {
    const { state } = world(10);
    combatSystem(ecs.simOf(state), true);
    combatSystem(ecs.simOf(state), false);
    expect(state.score).toBe(50);
  });

  it('kicks when standing or walking, slashes when running or in the air', () => {
    const { state } = world(10);
    combatSystem(ecs.simOf(state), true);
    expect(isKicking(state.player)).toBe(true);
    for (const over of [{ vx: 3.5 }, { ground: false }]) {
      const { state: other } = world(10);
      Object.assign(other.player, over);
      combatSystem(ecs.simOf(other), true);
      expect(isKicking(other.player)).toBe(false);
    }
  });

  it('the kick is shorter than the slash', () => {
    const kick = world(30);
    combatSystem(ecs.simOf(kick.state), true);
    expect(kick.enemy.dead).toBe(false);
    const slash = world(30);
    slash.state.player.vx = 3.5;
    combatSystem(ecs.simOf(slash.state), true);
    expect(slash.enemy.dead).toBe(true);
  });

  it('attackOf names the attack a press would start', () => {
    const { state } = world(10);
    expect(attackOf(state.player)).toBe('kick');
    state.player.vx = 3.5;
    expect(attackOf(state.player)).toBe('slash');
  });

  it('kicks exactly when on the ground and slower than KICK_SPEED, either way', () => {
    fc.assert(
      fc.property(fc.double({ min: -10, max: 10, noNaN: true }), fc.boolean(), (vx, ground) => {
        const { state } = world(10);
        Object.assign(state.player, { vx, ground });
        expect(attackOf(state.player)).toBe(ground && Math.abs(vx) < KICK_SPEED ? 'kick' : 'slash');
      })
    );
  });

  it('for any presses, the cooldown never passes SWING * 2, a slime dies at most once, and score is 50 per kill', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 120 }),
        fc.constantFrom(1, -1),
        fc.array(fc.boolean(), { maxLength: 100 }),
        (gap, facing, presses) => {
          const { state, enemy } = world(gap, facing);
          for (const press of presses) {
            combatSystem(ecs.simOf(state), press);
            expect(state.cooldown).toBeLessThanOrEqual(SWING * 2);
          }
          expect(state.score).toBe(enemy.dead ? 50 : 0);
          if (!presses.includes(true)) expect(enemy.dead).toBe(false);
        }
      )
    );
  });
});
