import * as ecs from '../data/world';
import { initialState, tick } from '../sim/game';
import { idle, place, placeCrate } from '../../../test-helpers';
import { applyGuest, applyWorld } from './multiplayer';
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

  it('does not collide with a cube the other player is carrying', () => {
    const host = initialState(3);
    const guest = initialState(3);
    const hostCube = ecs.cratesOf(host)[0];
    const guestCube = ecs.cratesOf(guest)[0];
    const hostPlayer = ecs.body(host, ecs.playerOf(host));
    placeCrate(host, hostCube, {
      x: hostPlayer.x + hostPlayer.w / 2 - ecs.body(host, hostCube).w / 2,
      y: hostPlayer.y - ecs.body(host, hostCube).h - 2,
      held: true,
    });
    applyGuest(guest, {
      _tag: 'player',
      level: 'a',
      played: 0,
      player: ecs.heroOf(host, ecs.playerOf(host)),
      cooldown: 0,
      got: [],
      killed: [],
      key: false,
      cubes: [
        {
          i: 0,
          cube: {
            body: { ...ecs.body(host, hostCube) },
            velocity: { ...ecs.velocity(host, hostCube) },
            crate: { ...ecs.crate(host, hostCube) },
          },
        },
      ],
    });
    const cube = ecs.body(guest, guestCube);
    place(guest, {
      x: cube.x - ecs.body(guest, ecs.playerOf(guest)).w + 4,
      y: cube.y + cube.h - ecs.body(guest, ecs.playerOf(guest)).h,
      vx: 0,
      vy: 0,
      ground: true,
    });
    const start = ecs.body(guest, ecs.playerOf(guest)).x;
    const other = { player: ecs.heroOf(host, ecs.playerOf(host)), cooldown: 0 };
    for (let frame = 0; frame < 12; frame++) tick(guest, { ...idle, right: true }, [other]);
    expect(ecs.body(guest, ecs.playerOf(guest)).x).toBeGreaterThan(start + 12);
    expect(ecs.crate(guest, guestCube).held).toBe(true);
    expect(ecs.crate(guest, guestCube).holder).not.toBe(ecs.playerOf(guest));
    applyGuest(guest, {
      _tag: 'player',
      level: 'a',
      played: 1,
      player: ecs.heroOf(host, ecs.playerOf(host)),
      cooldown: 0,
      got: [],
      killed: [],
      key: false,
      cubes: [
        {
          i: 0,
          cube: {
            body: { ...ecs.body(host, hostCube), x: ecs.body(host, hostCube).x + 40 },
            velocity: { ...ecs.velocity(host, hostCube) },
            crate: { ...ecs.crate(host, hostCube) },
          },
        },
      ],
    });
    expect(ecs.body(guest, guestCube).x).toBe(ecs.body(host, hostCube).x + 40);
  });

  it('lets a cube the other player dropped fall instead of hanging in the air', () => {
    const host = initialState(3);
    const guest = initialState(3);
    const hostCube = ecs.cratesOf(host)[0];
    const guestCube = ecs.cratesOf(guest)[0];
    const hostPlayer = ecs.body(host, ecs.playerOf(host));
    placeCrate(host, hostCube, {
      x: hostPlayer.x + hostPlayer.w / 2 - ecs.body(host, hostCube).w / 2,
      y: hostPlayer.y - ecs.body(host, hostCube).h - 2,
      held: true,
    });
    applyWorld(guest, structuredClone(host));
    expect(ecs.crate(guest, guestCube).held).toBe(true);
    expect(ecs.crate(guest, guestCube).holder).toBe(ecs.REMOTE_HOLDER);
    ecs.body(host, hostCube).x += 40;
    applyWorld(guest, structuredClone(host));
    expect(ecs.body(guest, guestCube).x).toBe(ecs.body(host, hostCube).x);
    placeCrate(host, hostCube, { held: false });
    applyWorld(guest, structuredClone(host));
    expect(ecs.crate(guest, guestCube).held).toBe(false);
    const floated = ecs.body(guest, guestCube).y;
    for (let frame = 0; frame < 20; frame++) tick(guest, idle);
    expect(ecs.body(guest, guestCube).y).toBeGreaterThan(floated);
  });

  it('lets a cube the guest dropped fall on the host', () => {
    const host = initialState(3);
    const cube = ecs.cratesOf(host)[0];
    const player = ecs.body(host, ecs.playerOf(host));
    const carried = {
      body: {
        ...ecs.body(host, cube),
        x: player.x + player.w / 2 - ecs.body(host, cube).w / 2,
        y: player.y - ecs.body(host, cube).h - 2,
      },
      velocity: { ...ecs.velocity(host, cube), vy: 0 },
      crate: { ...ecs.crate(host, cube), held: true },
    };
    const message = {
      _tag: 'player' as const,
      level: 'a',
      played: 0,
      player: ecs.heroOf(host, ecs.playerOf(host)),
      cooldown: 0,
      got: [] as number[],
      killed: [] as number[],
      key: false,
    };
    applyGuest(host, { ...message, cubes: [{ i: 0, cube: carried }] });
    expect(ecs.crate(host, cube).held).toBe(true);
    applyGuest(host, {
      ...message,
      played: 1,
      cubes: [{ i: 0, cube: { ...carried, crate: { ...carried.crate, held: false } } }],
    });
    expect(ecs.crate(host, cube).held).toBe(false);
    const floated = ecs.body(host, cube).y;
    for (let frame = 0; frame < 20; frame++) tick(host, idle);
    expect(ecs.body(host, cube).y).toBeGreaterThan(floated);
  });

  it('drops a cube the guest is no longer holding', () => {
    const host = initialState(3);
    const cube = ecs.cratesOf(host)[0];
    const player = ecs.body(host, ecs.playerOf(host));
    applyGuest(host, {
      _tag: 'player',
      level: 'a',
      played: 0,
      player: ecs.heroOf(host, ecs.playerOf(host)),
      cooldown: 0,
      got: [],
      killed: [],
      key: false,
      cubes: [
        {
          i: 0,
          cube: {
            body: {
              ...ecs.body(host, cube),
              x: player.x,
              y: player.y - ecs.body(host, cube).h - 2,
            },
            velocity: { ...ecs.velocity(host, cube), vy: 0 },
            crate: { ...ecs.crate(host, cube), held: true },
          },
        },
      ],
    });
    expect(ecs.crate(host, cube).held).toBe(true);
    applyGuest(host, {
      _tag: 'player',
      level: 'a',
      played: 1,
      player: ecs.heroOf(host, ecs.playerOf(host)),
      cooldown: 0,
      got: [],
      killed: [],
      key: false,
      cubes: [],
    });
    expect(ecs.crate(host, cube).held).toBe(false);
    const floated = ecs.body(host, cube).y;
    for (let frame = 0; frame < 20; frame++)
      tick(host, idle, [{ player: ecs.heroOf(host, ecs.playerOf(host)), cooldown: 0 }]);
    expect(ecs.body(host, cube).y).toBeGreaterThan(floated);
  });
});
