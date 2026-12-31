import { Context, Effect, Layer, Option, Schema } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { initialState } from '../sim/game';
import { customLevel } from '../../../shared/level/level';
import { slotKey } from '../../../shared/storage/storage';
import { LevelDef } from '../../../shared/level/types';
import { GameState, session, type Status } from '../data/world';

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
export const randomSlot = (def: LevelDef): Slot => ({
  key: 'hopper:random:save',
  def,
  fresh: () => initialState(0, customLevel(def)),
});

const RANDOM = 'hopper:random';

// a random level left behind, to come back to as it was
const Place = Schema.Struct({ def: LevelDef, state: GameState });
export type Place = typeof Place.Type;
// all the levels left behind in the current run, so finishing it can drop them at once
const Places = Schema.Record(Schema.String, Place);
const PLACES = 'hopper:places';

export class HopperSave extends Context.Service<
  HopperSave,
  {
    readonly load: (slot: Slot) => Effect.Effect<GameState>;
    readonly save: (slot: Slot, state: GameState) => Effect.Effect<void>;
    readonly reset: (slot: Slot) => Effect.Effect<void>;
    readonly result: (slot: Slot) => Effect.Effect<Option.Option<{ status: Status; score: number }>>;
    readonly startRandom: (def: LevelDef) => Effect.Effect<void>;
    readonly resumableRandom: Effect.Effect<Option.Option<LevelDef>>;
    readonly stash: (key: string, place: Place) => Effect.Effect<void>;
    readonly recall: (key: string) => Effect.Effect<Option.Option<Place>>;
    readonly forgetPlaces: Effect.Effect<void>;
  }
>()('@hopper/HopperSave') {
  static readonly layer = Layer.effect(
    HopperSave,
    Effect.gen(function* () {
      const kv = yield* KeyValueStore.KeyValueStore;
      const games = KeyValueStore.toSchemaStore(kv, GameState);
      const levels = KeyValueStore.toSchemaStore(kv, LevelDef);
      const places = KeyValueStore.toSchemaStore(kv, Places);

      const load = Effect.fn('HopperSave.load')(
        function* (slot: Slot) {
          const saved = yield* games.get(slot.key);
          return Option.getOrElse(saved, slot.fresh);
        },
        (effect, slot) =>
          effect.pipe(
            Effect.withSpan('HopperSave.load'),
            Effect.tapError(error => Effect.logWarning(`Starting fresh: save ${slot.key} is unreadable`, error)),
            Effect.orElseSucceed(slot.fresh)
          )
      );

      const save = Effect.fn('HopperSave.save')(
        function* (slot: Slot, state: GameState) {
          yield* games.set(slot.key, state);
        },
        effect => effect.pipe(Effect.tapError(Effect.logError), Effect.ignore)
      );

      const reset = Effect.fn('HopperSave.reset')(
        function* (slot: Slot) {
          yield* games.remove(slot.key);
        },
        effect => effect.pipe(Effect.ignore)
      );

      const result = Effect.fn('HopperSave.result')(
        function* (slot: Slot) {
          const saved = yield* games.get(slot.key);
          return Option.map(saved, state => ({ status: session(state).status, score: session(state).score }));
        },
        effect => effect.pipe(Effect.orElseSucceed(() => Option.none()))
      );

      const startRandom = Effect.fn('HopperSave.startRandom')(
        function* (def: LevelDef) {
          yield* levels.set(RANDOM, def);
          yield* games.remove(`hopper:random:save`);
        },
        effect => effect.pipe(Effect.tapError(Effect.logError), Effect.ignore)
      );

      const resumableRandom = Effect.gen(function* () {
        const def = yield* levels.get(RANDOM);
        if (Option.isNone(def)) return def;
        const saved = yield* games.get('hopper:random:save');
        return Option.exists(saved, game => session(game).status === 'play') ? def : Option.none();
      }).pipe(
        Effect.withSpan('HopperSave.resumableRandom'),
        Effect.orElseSucceed(() => Option.none<LevelDef>())
      );

      const kept = places.get(PLACES).pipe(Effect.map(Option.getOrElse(() => ({}) as Record<string, Place>)));

      const stash = Effect.fn('HopperSave.stash')(
        function* (key: string, place: Place) {
          yield* places.set(PLACES, { ...(yield* kept), [key]: place });
        },
        effect => effect.pipe(Effect.tapError(Effect.logError), Effect.ignore)
      );

      const recall = Effect.fn('HopperSave.recall')(
        function* (key: string) {
          return Option.fromNullishOr((yield* kept)[key]);
        },
        effect => effect.pipe(Effect.orElseSucceed(() => Option.none<Place>()))
      );

      const forgetPlaces = places.remove(PLACES).pipe(Effect.ignore);

      return HopperSave.of({ load, save, reset, result, startRandom, resumableRandom, stash, recall, forgetPlaces });
    })
  );

  static readonly testLayer = HopperSave.layer.pipe(Layer.provide(KeyValueStore.layerMemory));
}
