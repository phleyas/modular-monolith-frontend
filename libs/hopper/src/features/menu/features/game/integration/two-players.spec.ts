import { initialState, step } from '../game';
import { idle } from '../../../../../test-helpers';

const level = () => {
  const state = initialState(3);
  const slime = state.enemies[0];
  state.enemies = [slime];
  Object.assign(slime, { mode: 'patrol', alert: 0, timer: 999, dir: 1 });
  // this player stands far away, out of the slime's sight
  Object.assign(state.player, { x: slime.x + 1500 });
  return { state, slime };
};

describe('two players', () => {
  it('slimes go for the other player when it is the nearer one', () => {
    const { state, slime } = level();
    const other = { ...state.player, x: slime.x - 60, y: slime.y + slime.h - state.player.h };
    for (let i = 0; i < 5; i++) step(state, idle, [{ player: other, cooldown: 0 }]);
    expect(slime.dir).toBe(-1);
    expect(slime.mode).not.toBe('patrol');
  });

  it('only hurt this player, never the other one', () => {
    const { state, slime } = level();
    const other = { ...state.player, x: slime.x, y: slime.y + slime.h - state.player.h };
    for (let i = 0; i < 120; i++) step(state, idle, [{ player: other, cooldown: 0 }]);
    expect(state.player.hearts).toBe(initialState(3).player.hearts);
  });

  it('ignore an other player with no hearts left', () => {
    const { state, slime } = level();
    const other = { ...state.player, x: slime.x - 60, y: slime.y + slime.h - state.player.h, hearts: 0 };
    for (let i = 0; i < 5; i++) step(state, idle, [{ player: other, cooldown: 0 }]);
    expect(slime.mode).toBe('patrol');
  });
});
