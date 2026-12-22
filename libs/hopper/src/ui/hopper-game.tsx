import { Button, Card, Table } from '@frontend/shared';
import { Effect, Option } from 'effect';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Input, LevelDef } from '../data/types';
import { LevelEditor } from './level-editor';
import { deleteLevel, listLevels, saveLevel } from './levels';
import { H, W, WIDE } from './constants';
import { runGame, type Control, type Hud } from './run-game';
import { MAX_HEARTS } from '../data/game';
import { draftSlot, levelSlot, loadResult, resetGame, storage, type Slot } from './save';
import { generateLevel, toDef } from '../data/level';
import { swipeShowsHud, TouchPad } from './touch-pad';

const fitCanvas = (canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) => {
  canvas.width = Math.max(W, Math.round(canvas.clientWidth * window.devicePixelRatio));
  canvas.height = Math.round((canvas.width * H) / W);
  const scale = canvas.width / W;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
};

const startGame = (slot: Slot, control: Control) => (canvas: HTMLCanvasElement | null) => {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  fitCanvas(canvas, ctx);
  const resize = new ResizeObserver(() => fitCanvas(canvas, ctx));
  resize.observe(canvas);
  const fiber = Effect.runFork(runGame(ctx, slot, control));
  return () => {
    resize.disconnect();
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
  <div className="rounded-lg bg-gray-900/60 px-2 py-1 text-xs font-semibold text-white backdrop-blur-sm sm:px-3 sm:py-1.5 sm:text-sm">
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
    <Card className="flex !h-auto max-h-full !w-72 max-w-[90%] flex-col items-stretch overflow-y-auto p-4 sm:p-6">
      <h2 className="mb-4 text-center text-2xl font-semibold text-gray-900 dark:text-white">{title}</h2>
      {children}
    </Card>
  </div>
);

function Game({ name, slot, onMenu, onNext, onSave, onEdit }: Readonly<GameProps>) {
  const [run, setRun] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hudShown, setHudShown] = useState(true);
  const swipeStart = useRef<number | undefined>(undefined);
  const [hud, setHud] = useState<Hud>({ status: 'play', ended: false, score: 0, hearts: MAX_HEARTS, goal: 0 });
  const control = useRef<Control>({ paused: false, onHud: setHud, touch: {} });
  const pause = useCallback(
    (isPaused: boolean) => {
      control.current.paused = isPaused;
      control.current.touch = {};
      setPaused(isPaused);
    },
    [control]
  );
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.code === 'Escape' && pause(!control.current.paused);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [control, pause]);
  const press = useCallback(
    (key: keyof Input, pressed: boolean) => {
      control.current.touch = { ...control.current.touch, [key]: pressed };
    },
    [control]
  );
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
    <section className={`flex flex-col items-center gap-3 p-0 sm:p-4 ${TOUCH_FULLSCREEN}`}>
      <p className="hidden text-center text-sm text-white/70 pointer-coarse:portrait:block">
        Turn your phone sideways for a bigger view
      </p>
      <div className={`relative ${WIDE} pointer-coarse:max-w-[calc(100dvh*16/9)]`}>
        <canvas
          key={run}
          ref={canvas}
          className="aspect-video w-full touch-none rounded-lg"
          onPointerDown={event => {
            if (event.pointerType !== 'mouse') swipeStart.current = event.clientY;
          }}
          onPointerUp={event => {
            const shown = swipeShowsHud(swipeStart.current, event.clientY);
            swipeStart.current = undefined;
            if (shown !== undefined) setHudShown(shown);
          }}
        />
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-1 p-1.5 transition duration-300 sm:gap-2 sm:p-3 ${
            hudShown ? '' : 'invisible -translate-y-full opacity-0'
          }`}>
          <div className="flex flex-wrap items-center gap-1 sm:gap-2">
            <Pill>{name}</Pill>
            <Pill>Score {hud.score}</Pill>
            <Pill>
              <span className="text-amber-300">
                {Math.min(hud.goal + 1, GOALS.length)}/{GOALS.length}
              </span>
              <span className="hidden sm:inline"> {GOALS[hud.goal]}</span>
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
        {!paused && !hud.ended && <TouchPad onInput={press} />}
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
            <p className="text-center text-xs text-gray-500 pointer-coarse:hidden dark:text-gray-400">
              Press <Kbd>Enter ↵</Kbd> to {won && onNext ? 'continue' : 'restart'}
            </p>
          </Overlay>
        )}
      </div>
      <ul className="flex flex-wrap justify-center pointer-coarse:hidden gap-x-4 gap-y-1 text-sm text-gray-500 dark:text-gray-400">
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
// touch screens: cover the page (navbar too) and fit the 16:9 canvas to the screen
const TOUCH_FULLSCREEN =
  'pointer-coarse:fixed pointer-coarse:inset-0 pointer-coarse:z-[60] pointer-coarse:justify-center pointer-coarse:bg-black pointer-coarse:p-0';
const CELL = 'px-3 py-4 sm:px-6';
const COUNTS = new Set(['Platforms', 'Gems', 'Slimes']);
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

const levelName = ({ at, random, draft }: Extract<Screen, { t: 'play' }>, levels: Row[]) => {
  if (at !== undefined) return levels[at].def.name;
  if (random) return 'Random level';
  return draft?.name || 'Untitled level';
};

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
