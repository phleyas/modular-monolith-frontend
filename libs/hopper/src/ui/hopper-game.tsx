import { Effect } from 'effect';
import { H, W } from './constants';
import { runGame } from './run-game';

// React 19 ref callbacks may return a cleanup: the game runs while the canvas is mounted.
const startGame = (el: HTMLCanvasElement | null) => {
  if (!el) return;
  // Back the canvas with as many pixels as it is shown at; the game keeps drawing in W x H units.
  // shortcut: sized once on mount, not on window resize; add a ResizeObserver if that matters.
  const scale = Math.min(4, Math.max(1, (el.clientWidth * window.devicePixelRatio) / W));
  el.width = Math.round(W * scale);
  el.height = Math.round(H * scale);
  const g = el.getContext('2d');
  if (!g) return;
  g.setTransform(scale, 0, 0, scale, 0, 0);
  const fiber = Effect.runFork(runGame(g));
  return () => {
    fiber.interruptUnsafe();
  };
};

export function HopperGame() {
  return (
    <section className="flex flex-col items-center gap-2 p-4">
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Arrows/WASD to move, Space/Up to jump. Stomp slimes or slash them with X/J/Shift, collect gems, grab the golden
        gem to unseal the portal, then enter it.
      </p>
      <canvas ref={startGame} className="aspect-video w-full max-w-5xl rounded-lg" />
    </section>
  );
}
