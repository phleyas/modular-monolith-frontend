import * as ecs from '../data/world';
import { initialState, tick } from '../sim/game';
import { idle, place } from '../../../test-helpers';

const level = () => {
  const state = initialState(3);
  const slime = ecs.enemiesOf(state)[0];
  ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy') && entity !== slime);
  ecs.brain(state, slime).mode = 'patrol';
  ecs.brain(state, slime).alert = 0;
  ecs.brain(state, slime).timer = 999;
  ecs.brain(state, slime).dir = 1;
  place(state, { x: ecs.body(state, slime).x + 1500 });
  return { state, slime };
};

const otherAt = (state: ReturnType<typeof initialState>, x: number, y: number, hearts = 3) => {
  const other = structuredClone(ecs.heroOf(state, ecs.playerOf(state)));
  return {
    ...other,
    body: { ...ecs.body(state, ecs.playerOf(state)), x, y },
    health: { ...ecs.health(state, ecs.playerOf(state)), hearts },
  };
};

describe('two players', () => {
  it('slimes go for the other player when it is the nearer one', () => {
    const { state, slime } = level();
    const other = otherAt(
      state,
      ecs.body(state, slime).x - 60,
      ecs.body(state, slime).y + ecs.body(state, slime).h - ecs.body(state, ecs.playerOf(state)).h
    );
    for (let i = 0; i < 5; i++) tick(state, idle, [{ player: other, cooldown: 0 }]);
    expect(ecs.brain(state, slime).dir).toBe(-1);
    expect(ecs.brain(state, slime).mode).not.toBe('patrol');
  });

  it('only hurt this player, never the other one', () => {
    const { state, slime } = level();
    const other = otherAt(
      state,
      ecs.body(state, slime).x,
      ecs.body(state, slime).y + ecs.body(state, slime).h - ecs.body(state, ecs.playerOf(state)).h
    );
    for (let i = 0; i < 120; i++) tick(state, idle, [{ player: other, cooldown: 0 }]);
    const fresh = initialState(3);
    expect(ecs.health(state, ecs.playerOf(state)).hearts).toBe(ecs.health(fresh, ecs.playerOf(fresh)).hearts);
  });

  it('ignore an other player with no hearts left', () => {
    const { state, slime } = level();
    const other = otherAt(
      state,
      ecs.body(state, slime).x - 60,
      ecs.body(state, slime).y + ecs.body(state, slime).h - ecs.body(state, ecs.playerOf(state)).h,
      0
    );
    for (let i = 0; i < 5; i++) tick(state, idle, [{ player: other, cooldown: 0 }]);
    expect(ecs.brain(state, slime).mode).toBe('patrol');
  });
});
