import { Context, Effect, Layer, Option } from 'effect';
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

export class HopperSave extends Context.Service<
  HopperSave,
  {
    readonly load: (slot: Slot) => Effect.Effect<GameState>;
    readonly save: (slot: Slot, state: GameState) => Effect.Effect<void>;
    readonly reset: (slot: Slot) => Effect.Effect<void>;
    readonly result: (slot: Slot) => Effect.Effect<Option.Option<{ status: Status; score: number }>>;
    readonly startRandom: (def: LevelDef) => Effect.Effect<void>;
    readonly resumableRandom: Effect.Effect<Option.Option<LevelDef>>;
  }
>()('@hopper/HopperSave') {
  static readonly layer = Layer.effect(
    HopperSave,
    Effect.gen(function* () {
      const kv = yield* KeyValueStore.KeyValueStore;
      const games = KeyValueStore.toSchemaStore(kv, GameState);
      const levels = KeyValueStore.toSchemaStore(kv, LevelDef);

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

      return HopperSave.of({ load, save, reset, result, startRandom, resumableRandom });
    })
  );

  static readonly testLayer = HopperSave.layer.pipe(Layer.provide(KeyValueStore.layerMemory));
}
