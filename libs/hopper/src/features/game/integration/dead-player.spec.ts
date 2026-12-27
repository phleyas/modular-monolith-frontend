import * as ecs from '../data/world';
import { initialState, tick } from '../sim/game';
import { groundPieces } from '../../../shared/level/level';
import { GROUND } from '../../../shared/level/constants';
import { idle, place, placeCrate, setPlatforms } from '../../../test-helpers';

describe('dead player', () => {
  it('is knocked clear of the slime and stays put', () => {
    const state = initialState(1);
    setPlatforms(state, groundPieces());
    ecs.setHoles(state, []);
    place(state, { x: 400, y: GROUND - ecs.body(state, ecs.playerOf(state)).h, ground: true, hearts: 1, hurt: 0 });
    const slime = ecs.enemiesOf(state)[0];
    ecs.body(state, slime).x = 400;
    ecs.body(state, slime).y = GROUND - ecs.body(state, slime).h;
    ecs.velocity(state, slime).vx = 0;
    delete state.components.dead[String(slime)];
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy') && entity !== slime);
    for (let i = 0; i < 5 && ecs.session(state).status === 'play'; i++) tick(state, idle);
    expect(ecs.session(state).status).toBe('dead');
    const heartsAtDeath = ecs.health(state, ecs.playerOf(state)).hearts;
    for (let i = 0; i < 60; i++) tick(state, idle);
    expect(ecs.health(state, ecs.playerOf(state)).hearts).toBe(heartsAtDeath);
    expect(
      ecs
        .enemiesOf(state)
        .every(enemy => ecs.brain(state, enemy).mode === 'patrol' && ecs.velocity(state, enemy).vx === 0)
    ).toBe(true);
    expect(Math.abs(ecs.body(state, ecs.playerOf(state)).x - 400)).toBeGreaterThan(
      ecs.body(state, ecs.enemiesOf(state)[0]).w
    );
  });

  it('lets held cubes loose so they fall', () => {
    const state = initialState(1);
    setPlatforms(state, groundPieces());
    ecs.setHoles(state, []);
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
    const player = ecs.playerOf(state);
    const cube = ecs.cratesOf(state)[0];
    place(state, { x: 400, y: GROUND - ecs.body(state, player).h, ground: true, hearts: 0, hurt: 0 });
    placeCrate(state, cube, {
      x: 400,
      y: ecs.body(state, player).y - ecs.body(state, cube).h - 2,
      held: true,
    });
    ecs.session(state).status = 'dead';
    expect(ecs.crate(state, cube).held).toBe(true);
    tick(state, idle);
    expect(ecs.crate(state, cube).held).toBe(false);
    const floated = ecs.body(state, cube).y;
    for (let i = 0; i < 20; i++) tick(state, idle);
    expect(ecs.body(state, cube).y).toBeGreaterThan(floated);
  });
});
