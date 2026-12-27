import { Effect } from 'effect';
import { LevelDef } from '../level/types';
import { LevelCatalog } from './level-catalog';

export { LevelCatalog, readSeeded } from './level-catalog';

export const listLevels = Effect.fn('Hopper.listLevels')(function* () {
  const catalog = yield* LevelCatalog;
  return yield* catalog.list;
});

export const saveLevel = Effect.fn('Hopper.saveLevel')(function* (def: LevelDef) {
  const catalog = yield* LevelCatalog;
  yield* catalog.save(def);
});

export const deleteLevel = Effect.fn('Hopper.deleteLevel')(function* (id: string) {
  const catalog = yield* LevelCatalog;
  yield* catalog.delete(id);
});
