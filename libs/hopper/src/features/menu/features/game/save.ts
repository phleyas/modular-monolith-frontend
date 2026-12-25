import { Effect, Option } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { initialState } from './game';
import { customLevel } from '../../../../shared/data/level';
import { GameState, LevelDef } from '../../../../shared/data/types';
import { slotKey } from '../../../../shared/data/storage';

export interface Slot {
  readonly key: string;
  readonly def: LevelDef;
  readonly fresh: () => GameState;
}
export const draftSlot = (def: LevelDef): Slot => ({
  key: 'hopper:save',
  def,
  fresh: () => initialState(0, customLevel(def)),
});
export const levelSlot = (def: LevelDef): Slot => ({
  key: slotKey(def.id),
  def,
  fresh: () => initialState(0, customLevel(def)),
});

const RANDOM = 'hopper:random';
export const randomSlot = (def: LevelDef): Slot => ({
  key: `${RANDOM}:save`,
  def,
  fresh: () => initialState(0, customLevel(def)),
});

const store = Effect.map(KeyValueStore.KeyValueStore, kvStore => KeyValueStore.toSchemaStore(kvStore, GameState));
const randomStore = Effect.map(KeyValueStore.KeyValueStore, kvStore => KeyValueStore.toSchemaStore(kvStore, LevelDef));

export const startRandom = (def: LevelDef) =>
  Effect.gen(function* () {
    yield* (yield* randomStore).set(RANDOM, def);
    yield* (yield* store).remove(randomSlot(def).key);
  });

export const resumableRandom = Effect.gen(function* () {
  const def = yield* (yield* randomStore).get(RANDOM);
  if (Option.isNone(def)) return def;
  const result = yield* loadResult(randomSlot(def.value));
  return Option.exists(result, saved => saved.status === 'play') ? def : Option.none();
}).pipe(Effect.orElseSucceed(() => Option.none<LevelDef>()));

export const resetGame = (slot: Slot) =>
  Effect.gen(function* () {
    yield* (yield* store).remove(slot.key);
  }).pipe(Effect.ignore);

export const loadGame = (slot: Slot) =>
  Effect.gen(function* () {
    const saved = yield* (yield* store).get(slot.key);
    return Option.getOrElse(saved, slot.fresh);
  }).pipe(
    Effect.withSpan('Hopper.loadGame'),
    Effect.tapError(error => Effect.logWarning(`Starting fresh: save ${slot.key} is unreadable`, error)),
    Effect.orElseSucceed(slot.fresh)
  );

export const loadResult = (slot: Slot) =>
  Effect.gen(function* () {
    const saved = yield* (yield* store).get(slot.key);
    return Option.map(saved, state => ({ status: state.status, score: state.score }));
  }).pipe(Effect.orElseSucceed(() => Option.none()));

export const saveGame = Effect.fn('Hopper.saveGame')(
  function* (slot: Slot, state: GameState) {
    const schemaStore = yield* store;
    yield* schemaStore.set(slot.key, state);
  },
  effect => effect.pipe(Effect.tapError(Effect.logError), Effect.ignore)
);
