import * as ecs from '../data/world';
import { initialState, tick } from '../sim/game';
import { idle, place, placeCrate } from '../../../test-helpers';
import { applyWorld } from './multiplayer';
import type { GameState } from '../data/world';

const movingIndex = (state: GameState, kind?: 'moss' | 'ledge') =>
  ecs.platformsOf(state).findIndex(platform => {
    const surface = ecs.surface(state, platform).kind;
    return kind ? surface === kind : surface === 'moss' || surface === 'ledge';
  });

describe('multiplayer moving platforms and cubes', () => {
  it('keeps collision ledges on the live platform bodies after a world snapshot', () => {
    const host = initialState(3);
    const guest = initialState(3);
    for (let frame = 0; frame < 30; frame++) {
      tick(host, idle);
      tick(guest, idle);
    }
    applyWorld(guest, structuredClone(host));
    const live = ecs.platformsOf(guest).map(platform => ecs.body(guest, platform));
    live.forEach((body, i) => {
      expect(ecs.ledgeBodies(ecs.simOf(guest))[i]).toBe(body);
    });
  });

  it('keeps carrying a guest rider on a bobbing ledge after a world snapshot', () => {
    const host = initialState(3);
    const guest = initialState(3);
    const index = movingIndex(host, 'ledge');
    expect(index).toBeGreaterThanOrEqual(0);
    const hostLedge = ecs.platformsOf(host)[index];
    const guestLedge = ecs.platformsOf(guest)[index];
    const stand = (state: GameState, platform: number) => {
      const body = ecs.body(state, platform);
      place(state, {
        x: body.x + 8,
        y: body.y - ecs.body(state, ecs.playerOf(state)).h,
        vx: 0,
        vy: 0,
        ground: true,
      });
    };
    stand(host, hostLedge);
    stand(guest, guestLedge);
    for (let frame = 0; frame < 10; frame++) {
      tick(host, idle);
      tick(guest, idle);
    }
    applyWorld(guest, structuredClone(host));
    for (let frame = 0; frame < 80; frame++) {
      tick(guest, idle);
      const rider = ecs.body(guest, ecs.playerOf(guest));
      const ledge = ecs.body(guest, guestLedge);
      expect(rider.y + rider.h).toBe(ledge.y);
    }
  });

  it('keeps a cube riding a bobbing ledge after a world snapshot', () => {
    const host = initialState(3);
    const guest = initialState(3);
    const index = movingIndex(host, 'ledge');
    expect(index).toBeGreaterThanOrEqual(0);
    const hostLedge = ecs.platformsOf(host)[index];
    const guestLedge = ecs.platformsOf(guest)[index];
    const hostCube = ecs.cratesOf(host)[0];
    const guestCube = ecs.cratesOf(guest)[0];
    const sit = (state: GameState, cube: number, platform: number) => {
      const body = ecs.body(state, platform);
      placeCrate(state, cube, { x: body.x + 4, y: body.y - ecs.body(state, cube).h });
    };
    sit(host, hostCube, hostLedge);
    sit(guest, guestCube, guestLedge);
    for (let frame = 0; frame < 10; frame++) {
      tick(host, idle);
      tick(guest, idle);
    }
    expect(ecs.body(host, hostCube).y + ecs.body(host, hostCube).h).toBe(ecs.body(host, hostLedge).y);
    applyWorld(guest, structuredClone(host));
    for (let frame = 0; frame < 80; frame++) {
      tick(host, idle);
      tick(guest, idle);
      expect(ecs.body(guest, guestCube).y + ecs.body(guest, guestCube).h).toBe(ecs.body(guest, guestLedge).y);
      expect(ecs.body(guest, guestCube).y).toBe(ecs.body(host, hostCube).y);
    }
  });
});
