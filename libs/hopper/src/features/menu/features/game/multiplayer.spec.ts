import { Schema } from 'effect';
import { initialState } from './game';
import { isKicking, isPushing, waveOf } from '../../../../shared/data/rules';
import { applyGuest, applyWorld, merge, PeerMessage, poseOf, setPose } from './multiplayer';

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

  it('wins along with the host, but never dies of the host dying', () => {
    const won = initialState(3);
    applyWorld(won, { ...world(), status: 'win' });
    expect(won.status).toBe('win');
    const alive = initialState(3);
    applyWorld(alive, { ...world(), status: 'dead' });
    expect(alive.status).toBe('play');
  });
});

describe('applyGuest', () => {
  const moves = { _tag: 'player' as const, player: initialState(3).player, cooldown: 0, kick: false, push: false };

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

it('round-trips a world message through JSON', () => {
  const message = { _tag: 'world' as const, state: world() };
  const decoded = Schema.decodeSync(Schema.fromJsonString(PeerMessage))(JSON.stringify(message));
  expect(decoded).toEqual(message);
});

it('carries the kick, wave and push the game keeps outside the player', () => {
  const player = initialState(3).player;
  setPose(player, { kick: true, wave: 12, push: true });
  expect(poseOf(player)).toEqual({ kick: true, wave: 12, push: true });
  setPose(player, { kick: false, push: false });
  expect([isKicking(player), waveOf(player), isPushing(player)]).toEqual([false, undefined, false]);
});
