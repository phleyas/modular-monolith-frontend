import { Button, Card } from '@frontend/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Input, LevelDef } from '../../../shared/level/types';
import { H, W, WIDE } from '../../../shared/ui/constants';
import { pause as pauseGame, runGame, type Control, type Hud } from '../run-game';
import { attachWorld } from '../components/render/system';
import { MAX_HEARTS } from '../components/health/system';
import { resetGame, type Slot } from '../session/save';
import { storage } from '../../../hopper-runtime';
import { swipeShowsHud, TouchPad, usePeekingHud } from '../features/controls/ui/touch-pad';
import { KEY_HELP } from '../features/controls/data/input';
import { createWorld, type World } from '../components/render/scenery/world';
const TOUCH_FULLSCREEN =
  'pointer-coarse:fixed pointer-coarse:inset-0 pointer-coarse:z-[60] pointer-coarse:justify-center pointer-coarse:bg-black pointer-coarse:p-0';

const fitCanvas = (canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, world?: World) => {
  canvas.width = Math.max(W, Math.round(canvas.clientWidth * window.devicePixelRatio));
  canvas.height = Math.round((canvas.width * H) / W);
  const scale = canvas.width / W;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  world?.resize(canvas.width, canvas.height);
};

// the 3D world renders into the canvas just before this one; without WebGL the 2D layer draws everything
const startGame = (slot: Slot, control: Control) => (canvas: HTMLCanvasElement | null) => {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const under = canvas.previousElementSibling;
  const world = under instanceof HTMLCanvasElement ? createWorld(under) : undefined;
  if (world) attachWorld(ctx, world);
  fitCanvas(canvas, ctx, world);
  const resize = new ResizeObserver(() => fitCanvas(canvas, ctx, world));
  resize.observe(canvas);
  const fiber = storage.runFork(runGame(ctx, slot, control));
  return () => {
    resize.disconnect();
    fiber.interruptUnsafe();
    world?.dispose();
  };
};

export type GameScreenProps = {
  name: string;
  slot: Slot;
  onMenu: () => void;
  onNext?: () => void;
  nextLabel?: string;
  onSave?: () => void;
  onEdit?: () => void;
  onFollow?: (def: LevelDef) => void;
};

const GOALS = ['Put a cube on each plate (E to grab)', 'Take the golden gem', 'Enter the portal'];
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

const nextLevel = (
  follow: LevelDef | undefined,
  onFollow: ((def: LevelDef) => void) | undefined,
  onNext: (() => void) | undefined,
  label: string
) => {
  if (follow && onFollow) return { label: 'Next level', go: () => onFollow(follow) };
  return onNext && { label, go: onNext };
};

export function GameScreen({
  name,
  slot,
  onMenu,
  onNext,
  nextLabel,
  onSave,
  onEdit,
  onFollow,
}: Readonly<GameScreenProps>) {
  const [run, setRun] = useState(0);
  const [paused, setPaused] = useState(false);
  const swipeStart = useRef<number | undefined>(undefined);
  const [hud, setHud] = useState<Hud>({
    status: 'play',
    ended: false,
    score: 0,
    hearts: MAX_HEARTS,
    goal: 0,
    done: 0,
    total: 0,
  });
  const [hudShown, setHudShown] = usePeekingHud(`${run}:${hud.done}:${hud.hearts}`);
  const control = useRef<Control>({ paused: false, onHud: setHud, onPause: setPaused, touch: {} });
  const pause = (isPaused: boolean) => pauseGame(control.current, isPaused);
  const press = useCallback(
    (key: keyof Input, pressed: boolean) => {
      control.current.touch = { ...control.current.touch, [key]: pressed };
    },
    [control]
  );
  useEffect(() => {
    const upright = window.matchMedia?.('(pointer: coarse) and (orientation: portrait)');
    if (!upright) return;
    if (upright.matches) pauseGame(control.current, true);
    const turned = async () => {
      if (upright.matches) return pauseGame(control.current, true);
      await storage.runPromise(resetGame(slot));
      setRun(count => count + 1);
      pauseGame(control.current, false);
    };
    upright.addEventListener('change', turned);
    return () => upright.removeEventListener('change', turned);
  }, [control, slot]);
  useEffect(() => {
    control.current.onNext = onNext;
    control.current.onFollow = onFollow;
  }, [control, onNext, onFollow]);
  const next = nextLevel(hud.follow, onFollow, onNext, nextLabel ?? (onSave ? 'New level' : 'Next level'));
  const canvas = useCallback(
    (canvas: HTMLCanvasElement | null) => startGame(slot, control.current)(canvas),
    [slot, control]
  );
  const reset = async () => {
    await storage.runPromise(resetGame(slot));
    setRun(count => count + 1);
    pause(false);
  };
  const won = hud.status === 'win';
  return (
    <section className={`flex flex-col items-center gap-3 p-0 sm:p-4 ${TOUCH_FULLSCREEN}`}>
      <div className="hidden h-full w-full flex-col items-center justify-center gap-8 bg-gradient-to-b from-indigo-950 to-black p-8 text-center text-white pointer-coarse:portrait:flex">
        <div
          aria-hidden
          className="flex h-28 w-16 animate-turn-sideways items-center justify-center rounded-2xl border-4 border-white/80">
          <div className="h-16 w-9 rounded bg-amber-300/80" />
        </div>
        <div className="flex flex-col gap-2">
          <h2 className="text-3xl font-bold">Turn your phone sideways</h2>
          <p className="text-lg text-white/70">Gem Hopper plays in landscape. The level starts over when you turn.</p>
        </div>
        <Button label="Levels list" onClick={onMenu} />
      </div>
      <div className="flex w-full items-center justify-center pointer-coarse:portrait:hidden">
        {!paused && !hud.ended && <TouchPad side="left" onInput={press} />}
        <div className={`relative min-w-0 ${WIDE} pointer-coarse:max-w-[calc(100dvh*16/9)]`}>
          <canvas key={`world-${run}`} className="absolute inset-0 aspect-video w-full rounded-lg" />
          <canvas
            key={run}
            ref={canvas}
            className="relative aspect-video w-full touch-none rounded-lg"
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
            className={`pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-1 p-1.5 transition-all duration-500 ease-in-out sm:gap-2 sm:p-3 ${
              hudShown ? '' : 'invisible -translate-y-full opacity-0'
            }`}>
            <div className="flex flex-wrap items-center gap-1 sm:gap-2">
              <Pill>{name}</Pill>
              <Pill>Score {hud.score}</Pill>
              {hud.hz && <Pill>{hud.hz} Hz</Pill>}
              <Pill>
                <span className="text-amber-300">
                  {hud.done}/{hud.total}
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
          {paused && (
            <Overlay title="Paused">
              <Button label="Resume" onClick={() => pause(false)} />
              <Button label="Restart level" onClick={reset} />
              {next && <Button label={next.label} onClick={next.go} />}
              {onSave && <Button label="Save level" onClick={onSave} />}
              {onEdit && <Button label="Edit level" onClick={onEdit} />}
              <Button label="Levels list" onClick={onMenu} />
            </Overlay>
          )}
          {!paused && hud.ended && (
            <Overlay title={won ? 'You win!' : 'Game over'}>
              <p className="mb-4 text-center text-gray-500 dark:text-gray-400">Score {hud.score}</p>
              {(won || hud.follow) && next && <Button label={next.label} onClick={next.go} />}
              {won && onSave && <Button label="Save level" onClick={onSave} />}
              <Button label={won ? 'Play again' : 'Try again'} onClick={reset} />
              <Button label="Levels list" onClick={onMenu} />
              <p className="text-center text-xs text-gray-500 pointer-coarse:hidden dark:text-gray-400">
                Press <Kbd>Enter ↵</Kbd> to {won && next ? 'continue' : 'restart'}
              </p>
            </Overlay>
          )}
        </div>
        {!paused && !hud.ended && (
          <TouchPad side="right" actions={{ grab: hud.grab, attack: hud.attack }} onInput={press} />
        )}
      </div>
      <ul className="flex flex-wrap justify-center pointer-coarse:hidden gap-x-4 gap-y-1 text-sm text-gray-500 dark:text-gray-400">
        {KEY_HELP.map(([keyName, what]) => (
          <li key={what}>
            <Kbd>{keyName}</Kbd> {what}
          </li>
        ))}
      </ul>
    </section>
  );
}
