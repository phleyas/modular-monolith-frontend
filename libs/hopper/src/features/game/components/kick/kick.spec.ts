import { GROUND } from '../../../../shared/level/constants';
import { SWING } from '../../../../shared/level/rules';
import fc from 'fast-check';
import { isKicking } from '../../data/state';
import * as ecs from '../../data/world';
import { place, seedState } from '../../../../test-helpers';
import { attackOf, KICK_SPEED, combatSystem } from './system';

const world = (gap: number, facing = 1) => {
  const state = seedState({
    player: { x: 400, y: GROUND - 40, w: 24, h: 40, facing, ground: true, vx: 0 },
    enemies: [{ x: facing > 0 ? 424 + gap : 400 - gap - 24, y: GROUND - 24, w: 24, h: 24 }],
    cubes: [],
    cooldown: 0,
    score: 0,
  });
  ecs.simOf(state);
  return { state, enemy: ecs.enemiesOf(state)[0] };
};

describe('combat rules', () => {
  it('an attack kills a slime within reach in front and scores 50', () => {
    const { state } = world(10);
    combatSystem(ecs.simOf(state), true);
    expect(ecs.has(state, ecs.enemiesOf(state)[0], 'dead')).toBe(true);
    expect(ecs.session(state).score).toBe(50);
    expect(ecs.session(state).cooldown).toBeGreaterThan(SWING);
  });

  it('works to the left as well', () => {
    const { state } = world(10, -1);
    combatSystem(ecs.simOf(state), true);
    expect(ecs.has(state, ecs.enemiesOf(state)[0], 'dead')).toBe(true);
  });

  it('misses a slime out of reach', () => {
    const { state, enemy } = world(80);
    combatSystem(ecs.simOf(state), true);
    expect(ecs.has(state, enemy, 'dead')).toBeFalsy();
  });

  it('does nothing without an attack, and cannot swing again during cooldown', () => {
    const { state, enemy } = world(10);
    combatSystem(ecs.simOf(state), false);
    expect(ecs.has(state, enemy, 'dead')).toBeFalsy();
    ecs.session(state).cooldown = SWING * 2;
    combatSystem(ecs.simOf(state), true);
    expect(ecs.session(state).cooldown).toBe(SWING * 2 - 1);
  });

  it('does not score a slime twice', () => {
    const { state } = world(10);
    combatSystem(ecs.simOf(state), true);
    combatSystem(ecs.simOf(state), false);
    expect(ecs.session(state).score).toBe(50);
  });

  it('kicks when standing or walking, slashes when running or in the air', () => {
    const { state } = world(10);
    combatSystem(ecs.simOf(state), true);
    expect(isKicking(state, ecs.playerOf(state))).toBe(true);
    for (const over of [{ vx: 3.5 }, { ground: false }]) {
      const { state: other } = world(10);
      place(other, over);
      combatSystem(ecs.simOf(other), true);
      expect(isKicking(other, ecs.playerOf(other))).toBe(false);
    }
  });

  it('the kick is shorter than the slash', () => {
    const kick = world(30);
    combatSystem(ecs.simOf(kick.state), true);
    expect(ecs.has(kick.state, kick.enemy, 'dead')).toBeFalsy();
    const slash = world(30);
    ecs.simOf(slash.state);
    ecs.velocity(slash.state, ecs.playerOf(slash.state)).vx = 3.5;
    combatSystem(ecs.simOf(slash.state), true);
    expect(ecs.has(slash.state, slash.enemy, 'dead')).toBe(true);
  });

  it('attackOf names the attack a press would start', () => {
    const { state } = world(10);
    ecs.simOf(state);
    expect(attackOf(state, ecs.playerOf(state))).toBe('kick');
    ecs.velocity(state, ecs.playerOf(state)).vx = 3.5;
    expect(attackOf(state, ecs.playerOf(state))).toBe('slash');
  });

  it('kicks exactly when on the ground and slower than KICK_SPEED, either way', () => {
    fc.assert(
      fc.property(fc.double({ min: -10, max: 10, noNaN: true }), fc.boolean(), (vx, ground) => {
        const { state } = world(10);
        place(state, { vx, ground });
        expect(attackOf(state, ecs.playerOf(state))).toBe(ground && Math.abs(vx) < KICK_SPEED ? 'kick' : 'slash');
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
            expect(ecs.session(state).cooldown).toBeLessThanOrEqual(SWING * 2);
          }
          expect(ecs.session(state).score).toBe(ecs.has(state, enemy, 'dead') ? 50 : 0);
          if (!presses.includes(true)) expect(ecs.has(state, enemy, 'dead')).toBeFalsy();
        }
      )
    );
  });
});
