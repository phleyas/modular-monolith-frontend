import { Schema } from 'effect';
import { initialState } from './game';
import { isKicking, isPushing, waveOf } from '../../../../shared/data/rules';
import { applyGuest, applyWorld, claim, leads, merge, PeerMessage, poseOf, setPose } from './multiplayer';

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
  state.enemies[0].x += 40;
  state.coins[1].got = true;
  state.score = 10;
  state.player.x = 900;
  return state;
};

describe('merge', () => {
  it('copies the source in place, keeping the objects the drawing caches by', () => {
    const state = initialState(3);
    const enemy = state.enemies[0];
    const player = state.player;
    merge(state, world());
    expect(state).toEqual(world());
    expect(state.enemies[0]).toBe(enemy);
    expect(state.player).toBe(player);
  });

  it('drops keys the source no longer has', () => {
    const state = initialState(3);
    state.player.climb = { x0: 0, y0: 0, x: 1, y: 1, t: 0 };
    merge(state, initialState(3));
    expect('climb' in state.player).toBe(false);
  });
});

describe('applyWorld', () => {
  it('takes the host world but keeps the guest player, hearts, sword, points and own loss', () => {
    const state = initialState(3);
    state.player.x = 120;
    state.player.hearts = 1;
    state.cooldown = 7;
    state.score = 40;
    state.status = 'dead';
    applyWorld(state, { ...world(), status: 'win' });
    expect(state.player.x).toBe(120);
    expect(state.player.hearts).toBe(1);
    expect(state.cooldown).toBe(7);
    expect(state.score).toBe(40);
    expect(state.status).toBe('dead');
    expect(state.coins[1].got).toBe(true);
    expect(state.enemies[0].x).toBe(world().enemies[0].x);
  });

  it('keeps what the guest took before the host heard of it', () => {
    const state = initialState(3);
    state.coins[0].got = true;
    state.key.got = true;
    state.enemies[1].dead = true;
    applyWorld(state, world());
    expect(state.coins[0].got).toBe(true);
    expect(state.key.got).toBe(true);
    expect(state.enemies[1].dead).toBe(true);
  });

  it('neither wins nor dies along with the host', () => {
    const won = initialState(3);
    applyWorld(won, { ...world(), status: 'win' });
    expect(won.status).toBe('play');
    const alive = initialState(3);
    applyWorld(alive, { ...world(), status: 'dead' });
    expect(alive.status).toBe('play');
  });

  it('keeps the cubes the guest carries and never puts the host-held ones on its head', () => {
    const state = initialState(3);
    state.cubes[0].held = true;
    state.cubes[0].x = 77;
    const host = world();
    host.cubes[1].held = true;
    host.cubes[1].x = 900;
    applyWorld(state, host);
    expect(state.cubes[0]).toMatchObject({ held: true, x: 77 });
    expect(state.cubes[1]).toMatchObject({ held: false, x: 900 });
  });

  it('keeps a cube where the guest put it down until the host world shows it there', () => {
    const state = initialState(3);
    state.cubes[0].x = 300;
    const mine = new Map<number, number>();
    claim(mine, 0);
    const stale = world();
    stale.cubes[0].x = 120;
    applyWorld(state, stale, mine);
    expect(state.cubes[0].x).toBe(300);
    const heard = world();
    heard.cubes[0].x = 301;
    applyWorld(state, heard, mine);
    expect(mine.has(0)).toBe(false);
    applyWorld(state, stale, mine);
    expect(state.cubes[0].x).toBe(120);
  });

  it('gives up on its own copy after a while', () => {
    const state = initialState(3);
    state.cubes[0].x = 300;
    const mine = new Map<number, number>();
    claim(mine, 0);
    const stale = world();
    stale.cubes[0].x = 120;
    for (let i = 0; i < 25; i++) applyWorld(state, stale, mine);
    expect(state.cubes[0].x).toBe(120);
  });
});

describe('applyGuest', () => {
  const moves = {
    _tag: 'player' as const,
    level: 'a',
    played: 0,
    player: initialState(3).player,
    cooldown: 0,
    kick: false,
    push: false,
    cubes: [],
  };

  it('moves the cubes the guest carries or moved, but not one the host holds', () => {
    const state = initialState(3);
    state.cubes[1].held = true;
    const carried = { ...state.cubes[0], x: 500, held: true };
    applyGuest(state, {
      ...moves,
      got: [],
      killed: [],
      key: false,
      cubes: [
        { i: 0, cube: carried },
        { i: 1, cube: { ...state.cubes[1], x: 1 } },
        { i: 9, cube: carried },
      ],
    });
    expect(state.cubes[0]).toMatchObject({ x: 500, held: false });
    expect(state.cubes[1]).toMatchObject({ held: true, x: initialState(3).cubes[1].x });
  });

  it('takes what the guest took out of the host world, without giving the host its points', () => {
    const state = initialState(3);
    applyGuest(state, { ...moves, got: [0], killed: [0], key: true });
    expect(state.coins[0].got).toBe(true);
    expect(state.enemies[0].dead).toBe(true);
    expect(state.key.got).toBe(true);
    expect(state.score).toBe(0);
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

it('carries the kick, wave and push the game keeps outside the player', () => {
  const player = initialState(3).player;
  setPose(player, { kick: true, wave: 12, push: true });
  expect(poseOf(player)).toEqual({ kick: true, wave: 12, push: true });
  setPose(player, { kick: false, push: false });
  expect([isKicking(player), waveOf(player), isPushing(player)]).toEqual([false, undefined, false]);
});
