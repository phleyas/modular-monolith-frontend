import { expect, it } from '@effect/vitest';
import { Effect, Layer } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { BUILTIN_LEVELS } from '../level/builtin-levels';
import { LevelCatalog } from './level-catalog';
import { deleteLevel, listLevels, readSeeded, saveLevel } from './levels';
import { slotKey } from './storage';

const BUILTIN_IDS = BUILTIN_LEVELS.map(level => level.id);
const mine = { id: 'mine', name: 'Aaa mine', platforms: [], gems: [], slimeXs: [] };

it.effect('adds every built-in level once, even when listed again', () =>
  Effect.gen(function* () {
    const first = yield* listLevels();
    expect(first.map(level => level.id).sort()).toEqual([...BUILTIN_IDS].sort());
    yield* deleteLevel(BUILTIN_IDS[0]);
    expect((yield* listLevels()).map(level => level.id)).not.toContain(BUILTIN_IDS[0]);
  }).pipe(Effect.provide(LevelCatalog.layer.pipe(Layer.provideMerge(KeyValueStore.layerMemory))))
);

it.effect('replaces old versions of a built-in level and drops their saves', () =>
  Effect.gen(function* () {
    const kv = yield* KeyValueStore.KeyValueStore;
    yield* kv.set('hopper:seeded', JSON.stringify(['builtin-sky-tower']));
    yield* kv.set('hopper:level:builtin-sky-tower', JSON.stringify({ ...mine, id: 'builtin-sky-tower' }));
    yield* kv.set(slotKey('builtin-sky-tower'), 'old save');
    const ids = (yield* listLevels()).map(level => level.id);
    expect(ids).toContain('builtin-sky-tower-4');
    expect(ids).not.toContain('builtin-sky-tower');
    expect(yield* kv.get(slotKey('builtin-sky-tower'))).toBeUndefined();
  }).pipe(Effect.provide(LevelCatalog.layer.pipe(Layer.provideMerge(KeyValueStore.layerMemory))))
);

it.effect('lists levels by name and skips ones that cannot be read', () =>
  Effect.gen(function* () {
    const kv = yield* KeyValueStore.KeyValueStore;
    yield* saveLevel(mine);
    yield* kv.set('hopper:level:broken', '{not json');
    const names = (yield* listLevels()).map(level => level.name);
    expect(names).toContain('Aaa mine');
    expect(names).toHaveLength(BUILTIN_IDS.length + 1);
    expect(names).toEqual([...names].sort((first, second) => first.localeCompare(second)));
  }).pipe(Effect.provide(LevelCatalog.layer.pipe(Layer.provideMerge(KeyValueStore.layerMemory))))
);

it.effect('saving or deleting a level also drops its saved game', () =>
  Effect.gen(function* () {
    const kv = yield* KeyValueStore.KeyValueStore;
    yield* kv.set(slotKey(mine.id), 'old save');
    yield* saveLevel(mine);
    expect(yield* kv.get(slotKey(mine.id))).toBeUndefined();
    yield* kv.set(slotKey(mine.id), 'new save');
    yield* deleteLevel(mine.id);
    expect(yield* kv.get(slotKey(mine.id))).toBeUndefined();
    expect((yield* listLevels()).map(level => level.id)).not.toContain(mine.id);
  }).pipe(Effect.provide(LevelCatalog.layer.pipe(Layer.provideMerge(KeyValueStore.layerMemory))))
);

it('reads the seeded list, the old "1" flag, and treats a corrupted list as all seeded', () => {
  expect(readSeeded(undefined)).toEqual([]);
  expect(readSeeded('1')).toEqual(['builtin-first-steps', 'builtin-sky-tower', 'builtin-slime-gauntlet']);
  expect(readSeeded('["a","b"]')).toEqual(['a', 'b']);
  expect(readSeeded('{oops')).toEqual(BUILTIN_IDS);
  expect(readSeeded('[1,2]')).toEqual(BUILTIN_IDS);
});
