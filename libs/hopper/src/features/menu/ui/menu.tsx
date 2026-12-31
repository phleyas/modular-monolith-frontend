import { Button } from '@frontend/shared';
import { Option } from 'effect';
import type { LevelDef } from '../../../shared/level/types';
import { isBuiltin } from '../../../shared/level/builtin-levels';

const RESULT = { play: 'In progress', win: 'Won', dead: 'Lost', travel: 'Moved on' } as const;
const over = (result: MenuRow['result']) => Option.exists(result, saved => saved.status !== 'play');
export type MenuRow = { def: LevelDef; result: Option.Option<{ status: keyof typeof RESULT; score: number }> };

export function HopperMenu({
  levels,
  savedRandom,
  error,
  onResumeRandom,
  onPlayRandom,
  onCreate,
  onPlay,
  onRestart,
  onEdit,
  onReset,
  onDelete,
}: Readonly<{
  levels: MenuRow[];
  savedRandom: Option.Option<LevelDef>;
  error: string;
  onResumeRandom: (draft: LevelDef) => void;
  onPlayRandom: () => void;
  onCreate: () => void;
  onPlay: (index: number) => void;
  onRestart: (index: number) => void;
  onEdit: (def: LevelDef) => void;
  onReset: (level: LevelDef) => void;
  onDelete: (level: LevelDef) => void;
}>) {
  return (
    <>
      <div className="flex flex-col md:flex-row gap-4 pb-2">
        {Option.isSome(savedRandom) && (
          <Button label="Resume random level" onClick={() => onResumeRandom(savedRandom.value)} />
        )}
        <Button label={Option.isSome(savedRandom) ? 'New random level' : 'Play random level'} onClick={onPlayRandom} />
        <Button label="Create level" onClick={onCreate} />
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
                <Button label="Restart" onClick={() => onRestart(index)} />
              ) : (
                <Button label={Option.isSome(result) ? 'Resume' : 'Play'} onClick={() => onPlay(index)} />
              )}
              {!isBuiltin(level) && <Button label="Edit" onClick={() => onEdit(level)} />}
              {Option.isSome(result) && !over(result) && <Button label="Reset" onClick={() => onReset(level)} />}
              {!isBuiltin(level) && <Button label="Delete" onClick={() => onDelete(level)} />}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
