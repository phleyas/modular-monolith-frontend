import { Button } from '@frontend/shared';
import { Effect, Option } from 'effect';
import { useEffect, useState } from 'react';
import type { LevelDef } from '../../../shared/data/types';
import { LevelEditor } from '../features/editor/ui/level-editor';
import { deleteLevel, listLevels, saveLevel } from '../../../shared/data/levels';
import { GameScreen } from '../features/game/game-screen';
import {
  draftSlot,
  levelSlot,
  loadResult,
  randomSlot,
  resetGame,
  resumableRandom,
  startRandom,
  type Slot,
} from '../features/game/save';
import { runStored } from '../../../shared/data/storage';
import { toDef } from '../../../shared/data/level';
import { isBuiltin } from '../../../shared/data/builtin-levels';
import { generateLevel } from '../../../shared/data/generate';

const blank = (): LevelDef => ({ id: crypto.randomUUID(), name: '', platforms: [], gems: [], slimeXs: [] });
const RESULT = { play: 'In progress', win: 'Won', dead: 'Lost' } as const;
const over = (result: Row['result']) => Option.exists(result, saved => saved.status !== 'play');
type Row = { def: LevelDef; result: Option.Option<{ status: keyof typeof RESULT; score: number }> };
const loadRows = Effect.fn('Hopper.loadRows')(function* () {
  const defs = yield* listLevels();
  return yield* Effect.forEach(defs, def => Effect.map(loadResult(levelSlot(def)), (result): Row => ({ def, result })));
});
const showRows = (
  setLevels: (rows: Row[]) => void,
  setSavedRandom: (def: Option.Option<LevelDef>) => void,
  setError: (message: string) => void
) =>
  runStored(Effect.all([loadRows(), resumableRandom]), setError).then(loaded => {
    if (!loaded.ok) return;
    setLevels(loaded.value[0]);
    setSavedRandom(loaded.value[1]);
  });

const levelName = ({ at, random, draft }: Extract<Screen, { t: 'play' }>, levels: Row[]) => {
  if (at !== undefined) return levels[at].def.name;
  if (random) return draft?.name || 'Random level';
  return draft?.name || 'Untitled level';
};

type Screen =
  | { t: 'menu' }
  | { t: 'play'; slot: Slot; at?: number; draft?: LevelDef; random?: boolean }
  | { t: 'edit'; def: LevelDef };

export function HopperMenu() {
  const [screen, setScreen] = useState<Screen>({ t: 'menu' });
  const [levels, setLevels] = useState<Row[]>([]);
  const [savedRandom, setSavedRandom] = useState<Option.Option<LevelDef>>(Option.none());
  const [error, setError] = useState('');
  const refresh = () => showRows(setLevels, setSavedRandom, setError);
  useEffect(() => {
    if (screen.t === 'menu') void showRows(setLevels, setSavedRandom, setError);
  }, [screen]);
  const menu = () => setScreen({ t: 'menu' });

  const play = (index: number) => setScreen({ t: 'play', slot: levelSlot(levels[index].def), at: index });
  const restart = async (index: number) => {
    await runStored(resetGame(levelSlot(levels[index].def)), setError);
    play(index);
  };
  const tryOut = async (draft: LevelDef) => {
    const slot = draftSlot(draft);
    await runStored(resetGame(slot), setError);
    setScreen({ t: 'play', slot, draft });
  };
  const resumeRandom = (draft: LevelDef) => setScreen({ t: 'play', slot: randomSlot(draft), draft, random: true });
  const playRandom = async () => {
    const draft = { ...blank(), ...toDef(generateLevel(Math.floor(Math.random() * 2 ** 32))) };
    if ((await runStored(startRandom(draft), setError)).ok) resumeRandom(draft);
  };
  const keep = async (draft: LevelDef) => {
    const name = window.prompt('Level name', draft.name)?.trim();
    if (!name) return;
    if ((await runStored(saveLevel({ ...draft, name }), window.alert)).ok) menu();
  };
  // onto the other player's level, fresh; one in this list keeps its own save, any other plays as this player's
  // random level, so both get the same title and buttons
  const follow = async (def: LevelDef) => {
    const at = levels.findIndex(row => row.def.id === def.id);
    if (at >= 0) return restart(at);
    if ((await runStored(startRandom(def), setError)).ok) resumeRandom(def);
  };

  if (screen.t === 'play') {
    const { draft, random, at } = screen;
    const lastLevel = at !== undefined && at + 1 >= levels.length;
    const nextLevel = at === undefined ? undefined : () => restart(at + 1);
    return (
      <GameScreen
        key={draft?.id ?? screen.slot.key}
        name={levelName(screen, levels)}
        slot={screen.slot}
        onMenu={menu}
        onNext={random || lastLevel ? playRandom : nextLevel}
        nextLabel={lastLevel ? 'Random level' : undefined}
        onSave={draft && (() => keep(draft))}
        onEdit={draft && (() => setScreen({ t: 'edit', def: draft }))}
        onFollow={follow}
      />
    );
  }
  if (screen.t === 'edit') return <LevelEditor initial={screen.def} onClose={menu} onPlay={tryOut} />;
  return (
    <>
      <div className="flex flex-col md:flex-row gap-4 pb-2">
        {Option.isSome(savedRandom) && (
          <Button label="Resume random level" onClick={() => resumeRandom(savedRandom.value)} />
        )}
        <Button label={Option.isSome(savedRandom) ? 'New random level' : 'Play random level'} onClick={playRandom} />
        <Button label="Create level" onClick={() => setScreen({ t: 'edit', def: blank() })} />
      </div>
      {error && (
        <p role="alert" className="pb-2 text-sm text-red-600 dark:text-red-500">
          {error}
        </p>
      )}

      <ul className="flex flex-col gap-3">
        {levels.map(({ def: level, result }, index) => (
          <li
            key={level.id}
            className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-md dark:bg-gray-800 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="break-words text-base font-semibold text-gray-900 dark:text-white">{level.name}</p>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {Option.match(result, {
                  onNone: () => 'Unplayed',
                  onSome: saved => `${RESULT[saved.status]} · ${saved.score} pts`,
                })}
                {` · ${level.platforms.length} platforms · ${level.gems.length} gems · ${level.slimeXs.length} slimes`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {over(result) ? (
                <Button label="Restart" onClick={() => restart(index)} />
              ) : (
                <Button label={Option.isSome(result) ? 'Resume' : 'Play'} onClick={() => play(index)} />
              )}
              {!isBuiltin(level) && <Button label="Edit" onClick={() => setScreen({ t: 'edit', def: level })} />}
              {Option.isSome(result) && !over(result) && (
                <Button
                  label="Reset"
                  onClick={async () => {
                    await runStored(resetGame(levelSlot(level)), setError);
                    await refresh();
                  }}
                />
              )}
              {!isBuiltin(level) && (
                <Button
                  label="Delete"
                  onClick={async () => {
                    if (!window.confirm(`Delete "${level.name}"?`)) return;
                    await runStored(deleteLevel(level.id), setError);
                    await refresh();
                  }}
                />
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
