import * as ecs from '../data/world';
import { initialState, tick } from '../sim/game';
import { customLevel, SLIME_H } from '../../../shared/level/level';
import { GROUND } from '../../../shared/level/constants';
import { place, placeEnemy } from '../../../test-helpers';

const idle = { left: false, right: false, jump: false, attack: false, grab: false, wave: false };
const platform = { x: 200, y: 900, w: 100, h: 16, kind: 'stone' as const };

describe('slimes on platforms', () => {
  it('a slime stands on its platform and falls to the ground when it walks off the edge', () => {
    const state = initialState(
      0,
      customLevel({ platforms: [platform], gems: [], slimeXs: [{ x: 250, y: platform.y - SLIME_H }] })
    );
    const enemy = ecs.enemiesOf(state)[0];
    place(state, { x: 2000, y: GROUND - ecs.body(state, ecs.playerOf(state)).h, ground: true });
    for (let i = 0; i < 20; i++) tick(state, idle);
    expect(ecs.body(state, enemy).y + ecs.body(state, enemy).h).toBe(platform.y);
    placeEnemy(state, enemy, { x: platform.x + platform.w - 4, vx: 0 });
    for (let i = 0; i < 200; i++) {
      placeEnemy(state, enemy, { mode: 'patrol', alert: 0, dir: 1, timer: 500 });
      tick(state, idle);
    }
    expect(ecs.body(state, enemy).y + ecs.body(state, enemy).h).toBe(GROUND);
  });

  it('old levels that stored only an x still put the slime on the ground', () => {
    const state = initialState(0, customLevel({ platforms: [], gems: [], slimeXs: [500] }));
    expect(ecs.body(state, ecs.enemiesOf(state)[0]).y + ecs.body(state, ecs.enemiesOf(state)[0]).h).toBe(GROUND);
  });
});
