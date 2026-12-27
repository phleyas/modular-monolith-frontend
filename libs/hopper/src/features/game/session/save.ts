import { Effect } from 'effect';
import { LevelDef } from '../../../shared/level/types';
import { HopperSave, type Slot } from './hopper-save';
import type { GameState } from '../data/world';

export { HopperSave, draftSlot, levelSlot, randomSlot, type Slot } from './hopper-save';

export const startRandom = (def: LevelDef) => Effect.flatMap(HopperSave, save => save.startRandom(def));
export const resumableRandom = Effect.flatMap(HopperSave, save => save.resumableRandom);
export const resetGame = (slot: Slot) => Effect.flatMap(HopperSave, save => save.reset(slot));
export const loadGame = (slot: Slot) => Effect.flatMap(HopperSave, save => save.load(slot));
export const loadResult = (slot: Slot) => Effect.flatMap(HopperSave, save => save.result(slot));
export const saveGame = (slot: Slot, state: GameState) => Effect.flatMap(HopperSave, save => save.save(slot, state));
