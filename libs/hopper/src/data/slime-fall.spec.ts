import { landingSpot } from './editor';
import { initialState, step } from './game';
import { customLevel, GROUND, SLIME_H } from './level';

const idle = { left: false, right: false, jump: false, attack: false, grab: false };
const platform = { x: 200, y: 900, w: 100, h: 16, kind: 'stone' as const };

describe('slimes on platforms', () => {
  it('a dropped slime lands on the platform under it, else on the ground', () => {
    expect(landingSpot(230, 850, 24, SLIME_H, [platform])).toEqual({ x: 232, y: platform.y - SLIME_H });
    expect(landingSpot(230, 915, 24, SLIME_H, [platform])).toEqual({ x: 232, y: platform.y - SLIME_H });
    expect(landingSpot(230, 950, 24, SLIME_H, [platform])).toEqual({ x: 232, y: GROUND - SLIME_H });
    expect(landingSpot(600, 850, 24, SLIME_H, [platform])).toEqual({ x: 600, y: GROUND - SLIME_H });
  });

  it('a slime stands on its platform and falls to the ground when it walks off the edge', () => {
    const state = initialState(
      0,
      customLevel({ platforms: [platform], gems: [], slimeXs: [{ x: 250, y: platform.y - SLIME_H }] })
    );
    const enemy = state.enemies[0];
    Object.assign(state.player, { x: 2000, y: GROUND - state.player.h, ground: true });
    for (let i = 0; i < 20; i++) step(state, idle);
    expect(enemy.y + enemy.h).toBe(platform.y);
    Object.assign(enemy, { x: platform.x + platform.w - 4, vx: 0 });
    for (let i = 0; i < 200; i++) {
      Object.assign(enemy, { mode: 'patrol', alert: 0, dir: 1, timer: 500 });
      step(state, idle);
    }
    expect(enemy.y + enemy.h).toBe(GROUND);
  });

  it('old levels that stored only an x still put the slime on the ground', () => {
    const state = initialState(0, customLevel({ platforms: [], gems: [], slimeXs: [500] }));
    expect(state.enemies[0].y + state.enemies[0].h).toBe(GROUND);
  });
});
