import { expect, it } from '@effect/vitest';
import { Effect, Option } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { initialState, step } from '../data/game';
import { customLevel, generateLevel, toDef } from '../data/level';
import { draftSlot, levelSlot, loadGame, loadResult, saveGame } from './save';

const randomSlot = draftSlot({ id: 'draft', name: '', ...toDef(generateLevel(7)) });

it.effect('restores a running game exactly, and starts fresh when nothing is saved', () =>
  Effect.gen(function* () {
    const state = initialState(1);
    for (let i = 0; i < 30; i++) step(state, { left: false, right: true, jump: i === 5, attack: false, grab: false });
    state.player.climb = undefined;
    state.player.hearts = 2;
    const fresh = yield* loadGame(randomSlot);
    yield* saveGame(randomSlot, state);
    expect(fresh.player.x).toBe(50);
    const loaded = yield* loadGame(randomSlot);
    expect(loaded).toEqual(state);
    expect(loaded.player.hearts).toBe(2);
  }).pipe(Effect.provide(KeyValueStore.layerMemory))
);

it.effect('restores a dead game as dead', () =>
  Effect.gen(function* () {
    const state = { ...initialState(1), status: 'dead' as const };
    yield* saveGame(randomSlot, state);
    expect(yield* loadGame(randomSlot)).toEqual(state);
  }).pipe(Effect.provide(KeyValueStore.layerMemory))
);

it.effect('a hand-made level starts from its own platforms and has its own save slot', () =>
  Effect.gen(function* () {
    const slot = levelSlot({
      id: 'a',
      name: 'A',
      platforms: [{ x: 100, y: 900, w: 64, h: 16, kind: 'stone' }],
      gems: [],
      slimeXs: [],
    });
    const fresh = yield* loadGame(slot);
    expect(fresh.platforms).toHaveLength(2);
    yield* saveGame(slot, { ...fresh, score: 5 });
    expect((yield* loadGame(slot)).score).toBe(5);
    expect((yield* loadGame(randomSlot)).score).toBe(0);
  }).pipe(Effect.provide(KeyValueStore.layerMemory))
);

it.effect('the level list result is none until played, then the saved status and points', () =>
  Effect.gen(function* () {
    const def = { id: 'r', name: 'R', platforms: [], gems: [], slimeXs: [] };
    const slot = levelSlot(def);
    expect(Option.isNone(yield* loadResult(slot))).toBe(true);
    yield* saveGame(slot, { ...initialState(0, customLevel(def)), status: 'win', score: 7 });
    expect(yield* loadResult(slot)).toEqual(Option.some({ status: 'win', score: 7 }));
  }).pipe(Effect.provide(KeyValueStore.layerMemory))
);
