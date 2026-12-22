import { expect, it } from '@effect/vitest';
import { Effect } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { initialState, step } from '../data/game';
import { loadGame, saveGame } from './save';

it.effect('restores a running game exactly, and starts fresh when nothing is saved', () =>
  Effect.gen(function* () {
    const s = initialState(1);
    for (let i = 0; i < 30; i++) step(s, { left: false, right: true, jump: i === 5, attack: false, grab: false });
    s.player.climb = undefined; // the game sets this explicitly after a mantle or a hit
    s.player.hearts = 2;
    const fresh = yield* loadGame;
    yield* saveGame(s);
    expect(fresh.player.x).toBe(50);
    const loaded = yield* loadGame;
    expect(loaded).toEqual(s);
    expect(loaded.player.hearts).toBe(2);
  }).pipe(Effect.provide(KeyValueStore.layerMemory))
);

it.effect('restores a dead game as dead', () =>
  Effect.gen(function* () {
    const s = { ...initialState(1), status: 'dead' as const };
    yield* saveGame(s);
    expect(yield* loadGame).toEqual(s);
  }).pipe(Effect.provide(KeyValueStore.layerMemory))
);
