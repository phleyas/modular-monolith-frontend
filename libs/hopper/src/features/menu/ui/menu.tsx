import { Button, Table } from '@frontend/shared';
import { Effect, Option } from 'effect';
import { useEffect, useState } from 'react';
import type { LevelDef } from '../../../shared/data/types';
import { LevelEditor } from '../features/editor/ui/level-editor';
import { deleteLevel, listLevels, saveLevel } from '../../../shared/data/levels';
import { GameScreen } from '../features/game/game-screen';
import { draftSlot, levelSlot, loadResult, resetGame, type Slot } from '../features/game/save';
import { runStored } from '../../../shared/data/storage';
import { toDef } from '../../../shared/data/level';
import { generateLevel } from '../../../shared/data/generate';

const blank = (): LevelDef => ({ id: crypto.randomUUID(), name: '', platforms: [], gems: [], slimeXs: [] });
// touch screens: cover the page (navbar too) and fit the 16:9 canvas to the screen
const CELL = 'px-3 py-4 sm:px-6';
const COUNTS = new Set(['Platforms', 'Gems', 'Slimes']);
const RESULT = { play: 'In progress', win: 'Won', dead: 'Lost' } as const;
const over = (result: Row['result']) => Option.exists(result, saved => saved.status !== 'play');
type Row = { def: LevelDef; result: Option.Option<{ status: keyof typeof RESULT; score: number }> };
const loadRows = Effect.fn('Hopper.loadRows')(function* () {
  const defs = yield* listLevels();
  return yield* Effect.forEach(defs, def => Effect.map(loadResult(levelSlot(def)), (result): Row => ({ def, result })));
});
const showRows = (setLevels: (rows: Row[]) => void, setError: (message: string) => void) =>
  runStored(loadRows(), setError).then(rows => {
    if (rows.ok) setLevels(rows.value);
  });

const levelName = ({ at, random, draft }: Extract<Screen, { t: 'play' }>, levels: Row[]) => {
  if (at !== undefined) return levels[at].def.name;
  if (random) return 'Random level';
  return draft?.name || 'Untitled level';
};

type Screen =
  | { t: 'menu' }
  | { t: 'play'; slot: Slot; at?: number; draft?: LevelDef; random?: boolean }
  | { t: 'edit'; def: LevelDef };

export function HopperMenu() {
  const [screen, setScreen] = useState<Screen>({ t: 'menu' });
  const [levels, setLevels] = useState<Row[]>([]);
  const [error, setError] = useState('');
  const refresh = () => showRows(setLevels, setError);
  useEffect(() => {
    if (screen.t === 'menu') void showRows(setLevels, setError);
  }, [screen]);
  const menu = () => setScreen({ t: 'menu' });

  const play = (index: number) => setScreen({ t: 'play', slot: levelSlot(levels[index].def), at: index });
  const restart = async (index: number) => {
    await runStored(resetGame(levelSlot(levels[index].def)), setError);
    play(index);
  };
  const tryOut = async (draft: LevelDef, random = false) => {
    const slot = draftSlot(draft);
    await runStored(resetGame(slot), setError);
    setScreen({ t: 'play', slot, draft, random });
  };
  const playRandom = () => tryOut({ ...blank(), ...toDef(generateLevel(Math.floor(Math.random() * 2 ** 32))) }, true);
  const keep = async (draft: LevelDef) => {
    const name = window.prompt('Level name', draft.name)?.trim();
    if (!name) return;
    if ((await runStored(saveLevel({ ...draft, name }), window.alert)).ok) menu();
  };

  if (screen.t === 'play') {
    const next = screen.at === undefined ? undefined : screen.at + 1;
    const { draft, random } = screen;
    const nextLevel = next !== undefined && next < levels.length ? () => restart(next) : undefined;
    return (
      <GameScreen
        key={draft?.id ?? screen.slot.key}
        name={levelName(screen, levels)}
        slot={screen.slot}
        onMenu={menu}
        onNext={random ? playRandom : nextLevel}
        onSave={draft && (() => keep(draft))}
        onEdit={draft && (() => setScreen({ t: 'edit', def: draft }))}
      />
    );
  }
  if (screen.t === 'edit') return <LevelEditor initial={screen.def} onClose={menu} onPlay={tryOut} />;
  return (
    <>
      <div className="flex flex-col md:flex-row gap-4 pb-2">
        <Button label="Play random level" onClick={playRandom} />
        <Button label="Create level" onClick={() => setScreen({ t: 'edit', def: blank() })} />
      </div>
      {error && (
        <p role="alert" className="pb-2 text-sm text-red-600 dark:text-red-500">
          {error}
        </p>
      )}

      <Table
        rowKey={row => row.def.id}
        data={levels}
        header={
          <>
            {['Name', 'Platforms', 'Gems', 'Slimes', 'Result', 'Points', ''].map(h => (
              <th key={h} scope="col" className={`px-3 py-3 sm:px-6 ${COUNTS.has(h) ? 'hidden md:table-cell' : ''}`}>
                {h}
              </th>
            ))}
          </>
        }
        renderRow={({ def: level, result }) => (
          <>
            <td className={`${CELL} text-base font-semibold text-gray-900 dark:text-white sm:whitespace-nowrap`}>
              {level.name}
            </td>
            <td className={`${CELL} hidden md:table-cell`}>{level.platforms.length}</td>
            <td className={`${CELL} hidden md:table-cell`}>{level.gems.length}</td>
            <td className={`${CELL} hidden md:table-cell`}>{level.slimeXs.length}</td>
            <td className={CELL}>
              {Option.match(result, { onNone: () => 'Unplayed', onSome: saved => RESULT[saved.status] })}
            </td>
            <td className={CELL}>{Option.match(result, { onNone: () => '–', onSome: saved => saved.score })}</td>
            <td className="flex flex-wrap justify-end gap-2 px-3 py-2 sm:px-6">
              {over(result) ? (
                <Button label="Restart" onClick={() => restart(levels.findIndex(entry => entry.def.id === level.id))} />
              ) : (
                <Button
                  label={Option.isSome(result) ? 'Resume' : 'Play'}
                  onClick={() => play(levels.findIndex(entry => entry.def.id === level.id))}
                />
              )}
              <Button label="Edit" onClick={() => setScreen({ t: 'edit', def: level })} />
              {Option.isSome(result) && !over(result) && (
                <Button
                  label="Reset"
                  onClick={async () => {
                    await runStored(resetGame(levelSlot(level)), setError);
                    await refresh();
                  }}
                />
              )}
              <Button
                label="Delete"
                onClick={async () => {
                  if (!window.confirm(`Delete "${level.name}"?`)) return;
                  await runStored(deleteLevel(level.id), setError);
                  await refresh();
                }}
              />
            </td>
          </>
        )}
      />
    </>
  );
}
