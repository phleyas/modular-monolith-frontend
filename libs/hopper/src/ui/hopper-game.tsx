import { Button, Card, Table } from '@frontend/shared';
import { Effect, Option } from 'effect';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { LevelDef } from '../data/types';
import { LevelEditor } from './level-editor';
import { deleteLevel, listLevels, saveLevel } from './levels';
import { H, W } from './constants';
import { runGame, type Control } from './run-game';
import { draftSlot, levelSlot, loadResult, resetGame, storage, type Slot } from './save';
import { generateLevel, toDef } from '../data/level';

const startGame = (slot: Slot, control: Control) => (el: HTMLCanvasElement | null) => {
  if (!el) return;
  const scale = Math.min(4, Math.max(1, (el.clientWidth * window.devicePixelRatio) / W));
  el.width = Math.round(W * scale);
  el.height = Math.round(H * scale);
  const g = el.getContext('2d');
  if (!g) return;
  g.setTransform(scale, 0, 0, scale, 0, 0);
  const fiber = Effect.runFork(runGame(g, slot, control));
  return () => {
    fiber.interruptUnsafe();
  };
};

type GameProps = { slot: Slot; onMenu: () => void; onNext?: () => void; onSave?: () => void; onEdit?: () => void };

function Game({ slot, onMenu, onNext, onSave, onEdit }: Readonly<GameProps>) {
  const [run, setRun] = useState(0);
  const [paused, setPaused] = useState(false);
  const [won, setWon] = useState(false);
  const control = useRef<Control>({ paused: false, onStatus: s => setWon(s === 'win') });
  const pause = useCallback(
    (p: boolean) => {
      control.current.paused = p;
      setPaused(p);
    },
    [control]
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.code === 'Escape' && pause(!control.current.paused);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [control, pause]);
  useEffect(() => {
    control.current.onNext = onNext;
  }, [control, onNext]);
  const canvas = useCallback((el: HTMLCanvasElement | null) => startGame(slot, control.current)(el), [slot, control]);
  const reset = async () => {
    await Effect.runPromise(resetGame(slot));
    setRun(n => n + 1);
    pause(false);
  };
  return (
    <section className="flex flex-col items-center gap-2 p-4">
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Arrows/WASD to move, Space/Up to jump. Stomp slimes or slash them with X/J/Shift, collect gems, grab the golden
        gem to unseal the portal, then enter it. Esc opens the menu.
      </p>
      <div className="relative w-full max-w-5xl">
        <canvas key={run} ref={canvas} className="aspect-video w-full rounded-lg" />
        {paused && (
          <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-gray-900/70">
            <Card className="flex !h-auto !w-64 flex-col items-stretch p-6">
              <h2 className="mb-4 text-center text-2xl font-semibold text-gray-900 dark:text-white">Menu</h2>
              <Button label="Resume" onClick={() => pause(false)} />
              <Button label="Reset game" onClick={reset} />
              {onSave && <Button label="Save level" onClick={onSave} />}
              {onEdit && <Button label="Edit level" onClick={onEdit} />}
              <Button label="Levels list" onClick={onMenu} />
            </Card>
          </div>
        )}
      </div>
      <div className="flex gap-2">
        <Button label="Menu" onClick={() => pause(true)} />
        {won && onNext && <Button label={onSave ? 'New level' : 'Next level'} onClick={onNext} />}
        {won && onSave && <Button label="Save level" onClick={onSave} />}
      </div>
    </section>
  );
}

const blank = (): LevelDef => ({ id: crypto.randomUUID(), name: '', platforms: [], gems: [], slimeXs: [] });
const RESULT = { play: 'In progress', win: 'Won', dead: 'Lost' } as const;
const over = (result: Row['result']) => Option.exists(result, r => r.status !== 'play');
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

  const play = (at: number) => setScreen({ t: 'play', slot: levelSlot(levels[at].def), at });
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
    const nextLevel = next !== undefined && next < levels.length ? () => play(next) : undefined;
    return (
      <Game
        key={draft?.id ?? screen.slot.key}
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
        renderRow={({ def: l, result }) => (
          <>
            <td className="px-6 py-4 text-base font-semibold text-gray-900 whitespace-nowrap dark:text-white">
              {l.name}
            </td>
            <td className="px-6 py-4">{l.platforms.length}</td>
            <td className="px-6 py-4">{l.gems.length}</td>
            <td className="px-6 py-4">{l.slimeXs.length}</td>
            <td className="px-6 py-4">
              {Option.match(result, { onNone: () => 'Unplayed', onSome: r => RESULT[r.status] })}
            </td>
            <td className="px-6 py-4">{Option.match(result, { onNone: () => '–', onSome: r => r.score })}</td>
            <td className="flex gap-2 px-6 py-2 justify-end">
              {over(result) ? (
                <Button
                  label="Restart"
                  onClick={async () => {
                    await Effect.runPromise(resetGame(levelSlot(l)));
                    play(levels.findIndex(r => r.def.id === l.id));
                  }}
                />
              ) : (
                <Button
                  label={Option.isSome(result) ? 'Resume' : 'Play'}
                  onClick={() => play(levels.findIndex(r => r.def.id === l.id))}
                />
              )}
              <Button label="Edit" onClick={() => setScreen({ t: 'edit', def: l })} />
              {Option.isSome(result) && !over(result) && (
                <Button
                  label="Reset"
                  onClick={async () => {
                    await Effect.runPromise(resetGame(levelSlot(l)));
                    setLevels(await loadRows());
                  }}
                />
              )}
              <Button
                label="Delete"
                onClick={async () => {
                  if (!window.confirm(`Delete "${l.name}"?`)) return;
                  await deleteLevel(l.id);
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
