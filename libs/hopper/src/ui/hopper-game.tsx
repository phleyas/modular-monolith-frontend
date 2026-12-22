import { Button, Card, Table } from '@frontend/shared';
import { Effect, Option } from 'effect';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { LevelDef } from '../data/types';
import { LevelEditor } from './level-editor';
import { deleteLevel, listLevels } from './levels';
import { H, W } from './constants';
import { runGame, type Control } from './run-game';
import { levelSlot, loadResult, randomSlot, resetGame, storage, type Slot } from './save';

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

function Game({ slot, onMenu, onNext }: Readonly<{ slot: Slot; onMenu: () => void; onNext?: () => void }>) {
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
              <Button label="Levels list" onClick={onMenu} />
            </Card>
          </div>
        )}
      </div>
      <div className="flex gap-2">
        <Button label="Menu" onClick={() => pause(true)} />
        {won && onNext && <Button label="Next level" onClick={onNext} />}
      </div>
    </section>
  );
}

const blank = (): LevelDef => ({ id: crypto.randomUUID(), name: '', platforms: [], gems: [], slimeXs: [] });
const RESULT = { play: 'In progress', win: 'Won', dead: 'Lost' } as const;
type Row = { def: LevelDef; result: Option.Option<{ status: keyof typeof RESULT; score: number }> };
const loadRows = async (): Promise<Row[]> =>
  Promise.all(
    (await listLevels()).map(async def => ({
      def,
      result: await Effect.runPromise(loadResult(levelSlot(def)).pipe(Effect.provide(storage))),
    }))
  );

type Screen = { t: 'menu' } | { t: 'play'; slot: Slot; at?: number } | { t: 'edit'; def: LevelDef };

export function HopperGame() {
  const [screen, setScreen] = useState<Screen>({ t: 'menu' });
  const [levels, setLevels] = useState<Row[]>([]);
  useEffect(() => {
    if (screen.t === 'menu') void loadRows().then(setLevels);
  }, [screen]);
  const menu = () => setScreen({ t: 'menu' });

  const play = (at: number) => setScreen({ t: 'play', slot: levelSlot(levels[at].def), at });

  if (screen.t === 'play') {
    const next = screen.at === undefined ? undefined : screen.at + 1;
    return (
      <Game
        key={screen.slot.key}
        slot={screen.slot}
        onMenu={menu}
        onNext={next !== undefined && next < levels.length ? () => play(next) : undefined}
      />
    );
  }
  if (screen.t === 'edit') return <LevelEditor initial={screen.def} onClose={menu} />;
  return (
    <>
      <div className="flex flex-col md:flex-row gap-4 pb-2">
        <Button label="Play random level" onClick={() => setScreen({ t: 'play', slot: randomSlot })} />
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
              <Button
                label={Option.exists(result, r => r.status === 'play') ? 'Resume' : 'Play'}
                onClick={() => play(levels.findIndex(r => r.def.id === l.id))}
              />
              <Button label="Edit" onClick={() => setScreen({ t: 'edit', def: l })} />
              {Option.isSome(result) && (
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
