import * as ecs from '../data/world';
import { expect, it } from '@effect/vitest';
import { runs } from '../../../test-runs';
import { Effect, Option } from 'effect';
import fc from 'fast-check';
import { HopperSave } from './hopper-save';
import { initialState, tick } from '../sim/game';
import { customLevel, toDef } from '../../../shared/level/level';
import { generateLevel } from '../../../shared/level/generate';
import {
  draftSlot,
  levelSlot,
  loadGame,
  loadResult,
  randomSlot as randomLevelSlot,
  resumableRandom,
  saveGame,
  startRandom,
  stashPlace,
  recallPlace,
  forgetPlaces,
} from './save';

const randomSlot = draftSlot({ id: 'draft', name: '', ...toDef(generateLevel(7)) });

it.effect('restores a running game exactly, and starts fresh when nothing is saved', () =>
  Effect.gen(function* () {
    const state = initialState(1);
    for (let i = 0; i < 30; i++)
      tick(state, { left: false, right: true, jump: i === 5, attack: false, grab: false, wave: false });
    delete state.components.climb[String(ecs.playerOf(state))];
    ecs.health(state, ecs.playerOf(state)).hearts = 2;
    const fresh = yield* loadGame(randomSlot);
    yield* saveGame(randomSlot, state);
    expect(ecs.body(fresh, ecs.playerOf(fresh)).x).toBe(50);
    const loaded = yield* loadGame(randomSlot);
    expect(loaded).toEqual(state);
    expect(ecs.health(loaded, ecs.playerOf(loaded)).hearts).toBe(2);
  }).pipe(Effect.provide(HopperSave.testLayer))
);

const anyInput = fc.record({
  left: fc.boolean(),
  right: fc.boolean(),
  jump: fc.boolean(),
  attack: fc.boolean(),
  grab: fc.boolean(),
  wave: fc.boolean(),
});

it('any played game round-trips through a save exactly', () =>
  fc.assert(
    fc.asyncProperty(fc.integer({ min: 0, max: 2 ** 32 - 1 }), fc.array(anyInput, { maxLength: 200 }), (seed, inputs) =>
      Effect.gen(function* () {
        const state = initialState(seed);
        for (const input of inputs) tick(state, input);
        yield* saveGame(randomSlot, state);
        expect(yield* loadGame(randomSlot)).toEqual(state);
      }).pipe(Effect.provide(HopperSave.testLayer), Effect.runPromise)
    ),
    { numRuns: runs(30) }
  ));

it.effect('restores a dead game as dead', () =>
  Effect.gen(function* () {
    const state = initialState(1);
    ecs.session(state).status = 'dead';
    yield* saveGame(randomSlot, state);
    expect(yield* loadGame(randomSlot)).toEqual(state);
  }).pipe(Effect.provide(HopperSave.testLayer))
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
    expect(ecs.platformsOf(fresh)).toHaveLength(2);
    ecs.session(fresh).score = 5;
    yield* saveGame(slot, fresh);
    expect(ecs.session(yield* loadGame(slot)).score).toBe(5);
    expect(ecs.session(yield* loadGame(randomSlot)).score).toBe(0);
  }).pipe(Effect.provide(HopperSave.testLayer))
);

it.effect('the level list result is none until played, then the saved status and points', () =>
  Effect.gen(function* () {
    const def = { id: 'r', name: 'R', platforms: [], gems: [], slimeXs: [] };
    const slot = levelSlot(def);
    expect(Option.isNone(yield* loadResult(slot))).toBe(true);
    const won = initialState(0, customLevel(def));
    ecs.session(won).status = 'win';
    ecs.session(won).score = 7;
    yield* saveGame(slot, won);
    expect(yield* loadResult(slot)).toEqual(Option.some({ status: 'win', score: 7 }));
  }).pipe(Effect.provide(HopperSave.testLayer))
);

it.effect('a random level is resumable while in progress, and a new one replaces it', () =>
  Effect.gen(function* () {
    const first = { id: 'r1', name: '', ...toDef(generateLevel(3)) };
    const second = { id: 'r2', name: '', ...toDef(generateLevel(4)) };
    expect(Option.isNone(yield* resumableRandom)).toBe(true);
    yield* startRandom(first);
    expect(Option.isNone(yield* resumableRandom)).toBe(true);
    const state = yield* loadGame(randomLevelSlot(first));
    ecs.session(state).score = 9;
    yield* saveGame(randomLevelSlot(first), state);
    expect(yield* resumableRandom).toEqual(Option.some(first));
    expect(ecs.session(yield* loadGame(randomLevelSlot(first))).score).toBe(9);
    yield* startRandom(second);
    expect(Option.isNone(yield* resumableRandom)).toBe(true);
    expect(ecs.session(yield* loadGame(randomLevelSlot(second))).score).toBe(0);
    ecs.session(state).status = 'win';
    yield* saveGame(randomLevelSlot(second), state);
    expect(Option.isNone(yield* resumableRandom)).toBe(true);
  }).pipe(Effect.provide(HopperSave.testLayer))
);

it.effect('forgetPlaces drops every stashed level', () =>
  Effect.gen(function* () {
    const state = yield* loadGame(randomSlot);
    const def = { id: 'p', name: '', ...toDef(generateLevel(2)) };
    yield* stashPlace('a', { def, state });
    yield* stashPlace('b', { def, state });
    expect(Option.isSome(yield* recallPlace('a'))).toBe(true);
    yield* forgetPlaces;
    expect(Option.isNone(yield* recallPlace('a'))).toBe(true);
    expect(Option.isNone(yield* recallPlace('b'))).toBe(true);
  }).pipe(Effect.provide(HopperSave.testLayer))
);
