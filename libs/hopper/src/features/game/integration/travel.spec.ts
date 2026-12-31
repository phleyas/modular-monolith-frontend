import * as ecs from '../data/world';
import { initialState, tick } from '../sim/game';
import { groundPieces } from '../../../shared/level/level';
import { GROUND } from '../../../shared/level/constants';
import { idle, place, setPlatforms } from '../../../test-helpers';
import { spawnPit } from '../data/spawn';
import type { Realm } from '../../../shared/level/types';

const withPit = (realm: Realm | undefined, kind: 'void' | 'water') => {
  const state = initialState(0);
  ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy') || ecs.has(state, entity, 'pit'));
  ecs.setHoles(state, []);
  setPlatforms(state, groundPieces([{ x: 600, w: 120 }]));
  spawnPit(state, { x: 600, w: 120, kind });
  ecs.session(state).realm = realm;
  place(state, { x: 500, y: GROUND - 30, vx: 0, vy: 0, ground: true });
  for (let frame = 0; frame < 300 && ecs.session(state).status === 'play'; frame++)
    tick(state, { ...idle, right: true });
  return state;
};

describe('travel between random levels', () => {
  it('falling into a void pit in the open leads down into a cave, under the pit', () => {
    const state = withPit('open', 'void');
    expect(ecs.session(state).status).toBe('travel');
    expect(ecs.session(state).travel?.realm).toBe('cave');
    expect(ecs.session(state).travel?.x).toBeGreaterThanOrEqual(600 - 24);
    expect(ecs.session(state).travel?.x).toBeLessThanOrEqual(720);
  });

  it('water still drowns in a random level, and a void pit still kills outside random levels', () => {
    expect(ecs.session(withPit('open', 'water')).status).toBe('dead');
    expect(ecs.session(withPit(undefined, 'void')).status).toBe('dead');
  });

  it('climbing out of the top of a cave leads up into the open, at the same x', () => {
    const state = initialState(0);
    Object.assign(ecs.session(state), { realm: 'cave', top: -1000 });
    place(state, { x: 900, y: -1000 - 31, vx: 0, vy: 0, ground: true });
    tick(state, idle);
    expect(ecs.session(state).status).toBe('travel');
    expect(ecs.session(state).travel).toEqual({ realm: 'open', x: 900 });
  });

  it('freezes the level once the hero has left it', () => {
    const state = withPit('open', 'void');
    const y = ecs.body(state, ecs.playerOf(state)).y;
    for (let frame = 0; frame < 20; frame++) tick(state, idle);
    expect(ecs.session(state).status).toBe('travel');
    expect(ecs.body(state, ecs.playerOf(state)).y).toBe(y);
  });
});
