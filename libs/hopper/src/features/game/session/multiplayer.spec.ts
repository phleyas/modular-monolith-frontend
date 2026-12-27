import * as ecs from '../data/world';
import { Schema } from 'effect';
import { initialState } from '../sim/game';
import { applyGuest, applyWorld, claim, leads, merge, PeerMessage } from './multiplayer';

describe('leads', () => {
  it('the player who came to the level first leads; a retry or a newcomer follows', () => {
    expect(leads(100, undefined, false)).toBe(true);
    expect(leads(100, 200, false)).toBe(true);
    expect(leads(300, 200, true)).toBe(false);
    expect([leads(100, 100, true), leads(100, 100, false)]).toEqual([true, false]);
  });
});

const world = () => {
  const state = initialState(3);
  ecs.body(state, ecs.enemiesOf(state)[0]).x += 40;
  ecs.pickup(state, ecs.gemsOf(state)[1]).got = true;
  ecs.session(state).score = 10;
  ecs.body(state, ecs.playerOf(state)).x = 900;
  return state;
};

describe('merge', () => {
  it('copies the source in place, keeping the objects the drawing caches by', () => {
    const state = initialState(3);
    const enemy = ecs.enemiesOf(state)[0];
    const player = ecs.playerOf(state);
    merge(state, world());
    expect(state).toEqual(world());
    expect(ecs.enemiesOf(state)[0]).toBe(enemy);
    expect(ecs.playerOf(state)).toBe(player);
  });

  it('drops keys the source no longer has', () => {
    const state = initialState(3);
    state.components.climb[String(ecs.playerOf(state))] = { x0: 0, y0: 0, x: 1, y: 1, t: 0 };
    merge(state, initialState(3));
    expect(ecs.climb(state, ecs.playerOf(state))).toBeUndefined();
  });
});

describe('applyWorld', () => {
  it('takes the host world but keeps the guest player, hearts, sword, points and own loss', () => {
    const state = initialState(3);
    ecs.body(state, ecs.playerOf(state)).x = 120;
    ecs.health(state, ecs.playerOf(state)).hearts = 1;
    ecs.session(state).cooldown = 7;
    ecs.session(state).score = 40;
    ecs.session(state).status = 'dead';
    const host = world();
    ecs.session(host).status = 'win';
    applyWorld(state, host);
    expect(ecs.body(state, ecs.playerOf(state)).x).toBe(120);
    expect(ecs.health(state, ecs.playerOf(state)).hearts).toBe(1);
    expect(ecs.session(state).cooldown).toBe(7);
    expect(ecs.session(state).score).toBe(40);
    expect(ecs.session(state).status).toBe('dead');
    expect(ecs.pickup(state, ecs.gemsOf(state)[1]).got).toBe(true);
    expect(ecs.body(state, ecs.enemiesOf(state)[0]).x).toBe(ecs.body(world(), ecs.enemiesOf(world())[0]).x);
  });

  it('keeps what the guest took before the host heard of it', () => {
    const state = initialState(3);
    ecs.pickup(state, ecs.gemsOf(state)[0]).got = true;
    ecs.pickup(state, ecs.keyEntity(state)).got = true;
    state.components.dead[String(ecs.enemiesOf(state)[1])] = true;
    applyWorld(state, world());
    expect(ecs.pickup(state, ecs.gemsOf(state)[0]).got).toBe(true);
    expect(ecs.pickup(state, ecs.keyEntity(state)).got).toBe(true);
    expect(ecs.has(state, ecs.enemiesOf(state)[1], 'dead')).toBe(true);
  });

  it('neither wins nor dies along with the host', () => {
    const won = initialState(3);
    const winning = world();
    ecs.session(winning).status = 'win';
    applyWorld(won, winning);
    expect(ecs.session(won).status).toBe('play');
    const alive = initialState(3);
    const dying = world();
    ecs.session(dying).status = 'dead';
    applyWorld(alive, dying);
    expect(ecs.session(alive).status).toBe('play');
  });

  it('keeps the cubes the guest carries and never puts the host-held ones on its head', () => {
    const state = initialState(3);
    ecs.crate(state, ecs.cratesOf(state)[0]).held = true;
    ecs.body(state, ecs.cratesOf(state)[0]).x = 77;
    const host = world();
    ecs.crate(host, ecs.cratesOf(host)[1]).held = true;
    ecs.body(host, ecs.cratesOf(host)[1]).x = 900;
    applyWorld(state, host);
    expect(ecs.crate(state, ecs.cratesOf(state)[0]).held).toBe(true);
    expect(ecs.body(state, ecs.cratesOf(state)[0]).x).toBe(77);
    expect(ecs.crate(state, ecs.cratesOf(state)[1]).held).toBe(true);
    expect(ecs.crate(state, ecs.cratesOf(state)[1]).holder).toBe(ecs.REMOTE_HOLDER);
    expect(ecs.body(state, ecs.cratesOf(state)[1]).x).toBe(900);
  });

  it('keeps a cube where the guest put it down until the host world shows it there', () => {
    const state = initialState(3);
    ecs.body(state, ecs.cratesOf(state)[0]).x = 300;
    const mine = new Map<number, number>();
    claim(mine, 0);
    const stale = world();
    ecs.body(stale, ecs.cratesOf(stale)[0]).x = 120;
    applyWorld(state, stale, mine);
    expect(ecs.body(state, ecs.cratesOf(state)[0]).x).toBe(300);
    const heard = world();
    ecs.body(heard, ecs.cratesOf(heard)[0]).x = 301;
    applyWorld(state, heard, mine);
    expect(mine.has(0)).toBe(false);
    applyWorld(state, stale, mine);
    expect(ecs.body(state, ecs.cratesOf(state)[0]).x).toBe(120);
  });

  it('gives up on its own copy after a while', () => {
    const state = initialState(3);
    ecs.body(state, ecs.cratesOf(state)[0]).x = 300;
    const mine = new Map<number, number>();
    claim(mine, 0);
    const stale = world();
    ecs.body(stale, ecs.cratesOf(stale)[0]).x = 120;
    for (let i = 0; i < 25; i++) applyWorld(state, stale, mine);
    expect(ecs.body(state, ecs.cratesOf(state)[0]).x).toBe(120);
  });
});

describe('applyGuest', () => {
  const moves = {
    _tag: 'player' as const,
    level: 'a',
    played: 0,
    player: ecs.heroOf(initialState(3), ecs.playerOf(initialState(3))),
    cooldown: 0,
    cubes: [],
  };

  it('moves the cubes the guest carries or moved, but not one the host holds', () => {
    const state = initialState(3);
    ecs.crate(state, ecs.cratesOf(state)[1]).held = true;
    const carried = {
      body: { ...ecs.body(state, ecs.cratesOf(state)[0]), x: 500 },
      velocity: { ...ecs.velocity(state, ecs.cratesOf(state)[0]) },
      crate: { ...ecs.crate(state, ecs.cratesOf(state)[0]), held: true },
    };
    applyGuest(state, {
      ...moves,
      got: [],
      killed: [],
      key: false,
      cubes: [
        { i: 0, cube: carried },
        {
          i: 1,
          cube: {
            body: { ...ecs.body(state, ecs.cratesOf(state)[1]), x: 1 },
            velocity: { ...ecs.velocity(state, ecs.cratesOf(state)[1]) },
            crate: { ...ecs.crate(state, ecs.cratesOf(state)[1]) },
          },
        },
        { i: 9, cube: carried },
      ],
    });
    expect(ecs.body(state, ecs.cratesOf(state)[0]).x).toBe(500);
    expect(ecs.crate(state, ecs.cratesOf(state)[0]).held).toBe(true);
    expect(ecs.crate(state, ecs.cratesOf(state)[0]).holder).toBe(ecs.REMOTE_HOLDER);
    expect(ecs.crate(state, ecs.cratesOf(state)[1]).held).toBe(true);
    expect(ecs.body(state, ecs.cratesOf(state)[1]).x).toBe(
      ecs.body(initialState(3), ecs.cratesOf(initialState(3))[1]).x
    );
  });

  it('takes what the guest took out of the host world, without giving the host its points', () => {
    const state = initialState(3);
    applyGuest(state, { ...moves, got: [0], killed: [0], key: true });
    expect(ecs.pickup(state, ecs.gemsOf(state)[0]).got).toBe(true);
    expect(ecs.has(state, ecs.enemiesOf(state)[0], 'dead')).toBe(true);
    expect(ecs.pickup(state, ecs.keyEntity(state)).got).toBe(true);
    expect(ecs.session(state).score).toBe(0);
  });

  it('ignores indices past the level', () => {
    const state = initialState(3);
    applyGuest(state, { ...moves, got: [999], killed: [-1], key: false });
    expect(state).toEqual(initialState(3));
  });
});

it('round-trips world and level messages through JSON', () => {
  const decode = Schema.decodeSync(Schema.fromJsonString(PeerMessage));
  const message = { _tag: 'world' as const, level: 'a', state: world() };
  expect(decode(JSON.stringify(message))).toEqual(message);
  const level = {
    _tag: 'level' as const,
    opened: 5,
    def: { id: 'a', name: 'A', platforms: [], gems: [], slimeXs: [] },
  };
  expect(decode(JSON.stringify(level))).toEqual(level);
});
