import { Button, Table } from '@frontend/shared';
import { Effect, Option } from 'effect';
import { useEffect, useState } from 'react';
import type { LevelDef } from '../shared/data/types';
import { LevelEditor } from '../editor/level-editor';
import { deleteLevel, listLevels, saveLevel } from '../level/data/levels';
import { GameScreen } from '../game/game-screen';
import { draftSlot, levelSlot, loadResult, resetGame, withStorage, type Slot } from '../game/save';
import { toDef } from '../level/data/level';
import { generateLevel } from '../level/data/generate';

const blank = (): LevelDef => ({ id: crypto.randomUUID(), name: '', platforms: [], gems: [], slimeXs: [] });
// touch screens: cover the page (navbar too) and fit the 16:9 canvas to the screen
const CELL = 'px-3 py-4 sm:px-6';
const COUNTS = new Set(['Platforms', 'Gems', 'Slimes']);
const RESULT = { play: 'In progress', win: 'Won', dead: 'Lost' } as const;
const over = (result: Row['result']) => Option.exists(result, saved => saved.status !== 'play');
type Row = { def: LevelDef; result: Option.Option<{ status: keyof typeof RESULT; score: number }> };
const loadRows = async (): Promise<Row[]> =>
  Promise.all(
    (await listLevels()).map(async def => ({
      def,
      result: await Effect.runPromise(loadResult(levelSlot(def)).pipe(withStorage)),
    }))
  );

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
  useEffect(() => {
    if (screen.t === 'menu') void loadRows().then(setLevels);
  }, [screen]);
  const menu = () => setScreen({ t: 'menu' });

  const play = (index: number) => setScreen({ t: 'play', slot: levelSlot(levels[index].def), at: index });
  const restart = async (index: number) => {
    await Effect.runPromise(resetGame(levelSlot(levels[index].def)));
    play(index);
  };
  const tryOut = async (draft: LevelDef, random = false) => {
    const slot = draftSlot(draft);
    await Effect.runPromise(resetGame(slot));
    setScreen({ t: 'play', slot, draft, random });
  };
  const playRandom = () => tryOut({ ...blank(), ...toDef(generateLevel(Math.floor(Math.random() * 2 ** 32))) }, true);
  const keep = async (draft: LevelDef) => {
    const name = window.prompt('Level name', draft.name)?.trim();
    if (!name) return;
    await saveLevel({ ...draft, name });
    menu();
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
                    await Effect.runPromise(resetGame(levelSlot(level)));
                    setLevels(await loadRows());
                  }}
                />
              )}
              <Button
                label="Delete"
                onClick={async () => {
                  if (!window.confirm(`Delete "${level.name}"?`)) return;
                  await deleteLevel(level.id);
                  setLevels(await loadRows());
                }}
              />
            </td>
          </>
        )}
      />
    </>
  );
}
