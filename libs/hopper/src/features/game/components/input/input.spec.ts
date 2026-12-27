import { idle, seedState } from '../../../../test-helpers';
import * as ecs from '../../data/world';
import { idleInput } from './input';
import { clearKeys, inputSystem, keyChanged, pollInput } from './system';

describe('input system', () => {
  afterEach(() => clearKeys());

  it('polls held keys and touch into a single intent', () => {
    keyChanged('KeyD', true);
    keyChanged('Space', true);
    expect(pollInput({ grab: true })).toEqual({
      ...idleInput(),
      right: true,
      jump: true,
      grab: true,
    });
    keyChanged('KeyD', false);
    expect(pollInput().right).toBe(false);
  });

  it('writes the tick intent onto inputable entities', () => {
    const state = seedState({ player: { x: 50, y: 820, w: 24, h: 30 } });
    const player = ecs.playerOf(state);
    expect(ecs.intent(state, player)).toEqual(idleInput());
    inputSystem(ecs.simOf(state), { ...idle, right: true, jump: true });
    expect(ecs.intent(state, player)).toEqual({ ...idleInput(), right: true, jump: true });
    expect(ecs.session(state).input).toEqual({ ...idleInput(), right: true, jump: true });
  });

  it('leaves entities without input unchanged', () => {
    const state = seedState({
      player: { x: 50, y: 820, w: 24, h: 30 },
      enemies: [{ x: 200, y: 1026, w: 24, h: 24, vx: -0.5, vy: 0 }],
    });
    const enemy = ecs.enemiesOf(state)[0];
    inputSystem(ecs.simOf(state), { ...idle, left: true });
    expect(ecs.has(state, enemy, 'input')).toBe(false);
    expect(ecs.intent(state, ecs.playerOf(state)).left).toBe(true);
  });
});
