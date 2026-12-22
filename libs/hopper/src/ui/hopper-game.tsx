import { Button, Card, Table } from '@frontend/shared';
import { Effect, Option } from 'effect';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { LevelDef } from '../data/types';
import { LevelEditor } from './level-editor';
import { deleteLevel, listLevels, saveLevel } from './levels';
import { H, W } from './constants';
import { runGame, type Control, type Hud } from './run-game';
import { MAX_HEARTS } from '../data/game';
import { draftSlot, levelSlot, loadResult, resetGame, storage, type Slot } from './save';
import { generateLevel, toDef } from '../data/level';

const startGame = (slot: Slot, control: Control) => (canvas: HTMLCanvasElement | null) => {
  if (!canvas) return;
  const scale = Math.min(4, Math.max(1, (canvas.clientWidth * window.devicePixelRatio) / W));
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const fiber = Effect.runFork(runGame(ctx, slot, control));
  return () => {
    fiber.interruptUnsafe();
  };
};

type GameProps = {
  name: string;
  slot: Slot;
  onMenu: () => void;
  onNext?: () => void;
  onSave?: () => void;
  onEdit?: () => void;
};

const GOALS = ['Put a cube on both plates (E to grab)', 'Take the golden gem', 'Enter the portal'];
const KEYS = [
  ['← → / A D', 'Move'],
  ['Space / ↑ / W', 'Jump'],
  ['X / J / Shift', 'Slash'],
  ['E / K', 'Grab / drop'],
  ['Esc', 'Menu'],
];
const Pill = ({ children }: Readonly<{ children: React.ReactNode }>) => (
  <div className="rounded-lg bg-gray-900/60 px-3 py-1.5 text-sm font-semibold text-white backdrop-blur-sm">
    {children}
  </div>
);
const Kbd = ({ children }: Readonly<{ children: React.ReactNode }>) => (
  <kbd className="rounded border border-gray-300 bg-gray-100 px-1.5 py-0.5 text-xs font-semibold text-gray-800 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100">
    {children}
  </kbd>
);
const Overlay = ({ title, children }: Readonly<{ title: string; children: React.ReactNode }>) => (
  <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-gray-900/60">
    <Card className="flex !h-auto !w-72 flex-col items-stretch p-6">
      <h2 className="mb-4 text-center text-2xl font-semibold text-gray-900 dark:text-white">{title}</h2>
      {children}
    </Card>
  </div>
);

function Game({ name, slot, onMenu, onNext, onSave, onEdit }: Readonly<GameProps>) {
  const [run, setRun] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState<Hud>({ status: 'play', ended: false, score: 0, hearts: MAX_HEARTS, goal: 0 });
  const control = useRef<Control>({ paused: false, onHud: setHud });
  const pause = useCallback(
    (isPaused: boolean) => {
      control.current.paused = isPaused;
      setPaused(isPaused);
    },
    [control]
  );
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.code === 'Escape' && pause(!control.current.paused);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [control, pause]);
  useEffect(() => {
    control.current.onNext = onNext;
  }, [control, onNext]);
  const canvas = useCallback(
    (canvas: HTMLCanvasElement | null) => startGame(slot, control.current)(canvas),
    [slot, control]
  );
  const reset = async () => {
    await Effect.runPromise(resetGame(slot));
    setRun(count => count + 1);
    pause(false);
  };
  const won = hud.status === 'win';
  return (
    <section className="flex flex-col items-center gap-3 p-4">
      <div className="relative w-full max-w-5xl">
        <canvas key={run} ref={canvas} className="aspect-video w-full rounded-lg" />
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Pill>{name}</Pill>
            <Pill>Score {hud.score}</Pill>
            <Pill>
              <span className="text-amber-300">
                {Math.min(hud.goal + 1, GOALS.length)}/{GOALS.length}
              </span>{' '}
              {GOALS[hud.goal]}
            </Pill>
          </div>
          <div className="pointer-events-auto flex items-center gap-2">
            <Pill>
              <span className="sr-only">Hearts: {hud.hearts}</span>
              {Array.from({ length: MAX_HEARTS }, (_, i) => (
                <span
                  key={i}
                  aria-hidden
                  className={`text-lg leading-none ${i < hud.hearts ? 'text-rose-500' : 'text-white/25'} ${
                    hud.hearts === 1 && i === 0 ? 'inline-block animate-pulse' : ''
                  }`}>
                  ♥
                </span>
              ))}
            </Pill>
            <div className="-mb-2">
              <Button
                label="Menu"
                onClick={event => {
                  event.currentTarget.blur();
                  pause(true);
                }}
              />
            </div>
          </div>
        </div>
        {paused && (
          <Overlay title="Paused">
            <Button label="Resume" onClick={() => pause(false)} />
            <Button label="Restart level" onClick={reset} />
            {onSave && <Button label="Save level" onClick={onSave} />}
            {onEdit && <Button label="Edit level" onClick={onEdit} />}
            <Button label="Levels list" onClick={onMenu} />
          </Overlay>
        )}
        {!paused && hud.ended && (
          <Overlay title={won ? 'You win!' : 'Game over'}>
            <p className="mb-4 text-center text-gray-500 dark:text-gray-400">Score {hud.score}</p>
            {won && onNext && <Button label={onSave ? 'New level' : 'Next level'} onClick={onNext} />}
            {won && onSave && <Button label="Save level" onClick={onSave} />}
            <Button label={won ? 'Play again' : 'Try again'} onClick={reset} />
            <Button label="Levels list" onClick={onMenu} />
            <p className="text-center text-xs text-gray-500 dark:text-gray-400">
              Press <Kbd>Enter ↵</Kbd> to {won && onNext ? 'continue' : 'restart'}
            </p>
          </Overlay>
        )}
      </div>
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm text-gray-500 dark:text-gray-400">
        {KEYS.map(([keyName, what]) => (
          <li key={what}>
            <Kbd>{keyName}</Kbd> {what}
          </li>
        ))}
      </ul>
    </section>
  );
}

const blank = (): LevelDef => ({ id: crypto.randomUUID(), name: '', platforms: [], gems: [], slimeXs: [] });
const RESULT = { play: 'In progress', win: 'Won', dead: 'Lost' } as const;
const over = (result: Row['result']) => Option.exists(result, saved => saved.status !== 'play');
type Row = { def: LevelDef; result: Option.Option<{ status: keyof typeof RESULT; score: number }> };
const loadRows = async (): Promise<Row[]> =>
  Promise.all(
    (await listLevels()).map(async def => ({
      def,
      result: await Effect.runPromise(loadResult(levelSlot(def)).pipe(Effect.provide(storage))),
    }))
  );

type Screen =
  | { t: 'menu' }
  | { t: 'play'; slot: Slot; at?: number; draft?: LevelDef; random?: boolean }
  | { t: 'edit'; def: LevelDef };

export function HopperGame() {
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
      <Game
        key={draft?.id ?? screen.slot.key}
        name={
          screen.at === undefined
            ? random
              ? 'Random level'
              : draft?.name || 'Untitled level'
            : levels[screen.at].def.name
        }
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
              <th key={h} scope="col" className="px-6 py-3">
                {h}
              </th>
            ))}
          </>
        }
        renderRow={({ def: level, result }) => (
          <>
            <td className="px-6 py-4 text-base font-semibold text-gray-900 whitespace-nowrap dark:text-white">
              {level.name}
            </td>
            <td className="px-6 py-4">{level.platforms.length}</td>
            <td className="px-6 py-4">{level.gems.length}</td>
            <td className="px-6 py-4">{level.slimeXs.length}</td>
            <td className="px-6 py-4">
              {Option.match(result, { onNone: () => 'Unplayed', onSome: saved => RESULT[saved.status] })}
            </td>
            <td className="px-6 py-4">{Option.match(result, { onNone: () => '–', onSome: saved => saved.score })}</td>
            <td className="flex gap-2 px-6 py-2 justify-end">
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
