import * as ecs from '../data/world';
import { initialState } from '../sim/game';
import { customLevel, toDef } from '../../../shared/level/level';
import { levelOf, openReturn } from '../../../shared/level/generate';
import { arrive, letGo, placeKey } from './places';

describe('coming back to a level', () => {
  it('keeps what was done there and puts the hero back where a fresh arrival would', () => {
    const level = openReturn(5, levelOf('open', 5).pits?.find(pit => pit.kind === 'void')?.x ?? 0);
    const def = { id: 'a', name: '', ...toDef(level) };
    const kept = initialState(0, customLevel(def));
    const gem = ecs.gemsOf(kept)[0];
    ecs.pickup(kept, gem).got = true;
    ecs.removeWhere(kept, entity => entity === ecs.enemiesOf(kept)[0]);
    Object.assign(ecs.session(kept), { status: 'travel', travel: { realm: 'cave', x: 1 }, score: 7 });
    ecs.body(kept, ecs.playerOf(kept)).x = 3000;
    const enemies = ecs.enemiesOf(kept).length;

    const back = arrive(kept, initialState(0, customLevel(def)));

    expect(ecs.pickup(back, ecs.gemsOf(back)[0]).got).toBe(true);
    expect(ecs.enemiesOf(back)).toHaveLength(enemies);
    expect(ecs.session(back)).toMatchObject({ status: 'play', score: 7, travel: undefined });
    expect(ecs.body(back, ecs.playerOf(back)).x).toBe(def.spawnX);
  });

  it('keys a level by its kind and seed, so a pit and a shaft meet the same place', () => {
    expect(placeKey({ realm: 'cave', seed: 4 })).toBe(placeKey({ realm: 'cave', seed: 4 }));
    expect(placeKey({ realm: 'cave', seed: 4 })).not.toBe(placeKey({ realm: 'open', seed: 4 }));
  });

  it('lets go of the cubes the hero carries when they leave', () => {
    const state = initialState(0, customLevel(toDef(levelOf('open', 5))));
    const [cube] = ecs.cratesOf(state);
    Object.assign(ecs.crate(state, cube), { held: true, holder: ecs.playerOf(state) });
    letGo(state);
    expect(ecs.crate(state, cube)).toMatchObject({ held: false });
    expect(ecs.crate(state, cube).holder).toBeUndefined();
  });
});
