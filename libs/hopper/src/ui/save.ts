import { Effect, Option } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { initialState } from '../data/game';
import { customLevel } from '../data/level';
import { GameState, type LevelDef } from '../data/types';
import { layerIndexedDb } from './indexed-db';

export const storage = layerIndexedDb('hopper');

export interface Slot {
  readonly key: string;
  readonly fresh: () => GameState;
}
export const draftSlot = (def: LevelDef): Slot => ({
  key: 'hopper:save',
  fresh: () => initialState(0, customLevel(def)),
});
export const slotKey = (levelId: string) => `hopper:save:${levelId}`;
export const levelSlot = (def: LevelDef): Slot => ({
  key: slotKey(def.id),
  fresh: () => initialState(0, customLevel(def)),
});

const store = Effect.map(KeyValueStore.KeyValueStore, kvStore => KeyValueStore.toSchemaStore(kvStore, GameState));

export const resetGame = (slot: Slot) =>
  Effect.gen(function* () {
    yield* (yield* store).remove(slot.key);
  }).pipe(Effect.ignore, Effect.provide(storage));

export const loadGame = (slot: Slot) =>
  Effect.gen(function* () {
    const saved = yield* (yield* store).get(slot.key);
    return Option.getOrElse(saved, slot.fresh);
  }).pipe(
    Effect.withSpan('Hopper.loadGame'),
    Effect.catch(() => Effect.succeed(slot.fresh()))
  );

export const loadResult = (slot: Slot) =>
  Effect.gen(function* () {
    const saved = yield* (yield* store).get(slot.key);
    return Option.map(saved, state => ({ status: state.status, score: state.score }));
  }).pipe(Effect.catch(() => Effect.succeed(Option.none())));

export const saveGame = Effect.fn('Hopper.saveGame')(
  function* (slot: Slot, state: GameState) {
    const schemaStore = yield* store;
    yield* schemaStore.set(slot.key, state);
  },
  effect => effect.pipe(Effect.tapError(Effect.logError), Effect.ignore)
);
