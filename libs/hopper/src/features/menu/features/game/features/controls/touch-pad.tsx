import { useEffect, useState, type PointerEvent } from 'react';
import type { Input } from '../../../../../../shared/data/types';

type Key = keyof Input;
type Side = 'left' | 'right';

const SWIPE = 40;
// swipe up hides the HUD, swipe down brings it back; short drags and taps change nothing
export const swipeShowsHud = (fromY: number | undefined, toY: number) =>
  fromY === undefined || Math.abs(toY - fromY) < SWIPE ? undefined : toY > fromY;

export const HUD_PEEK_MS = 3000;
// on touch screens the HUD shows for a moment whenever `peek` changes, then gets out of the way
export function usePeekingHud(peek: string) {
  const [shown, setShown] = useState(true);
  const [lastPeek, setLastPeek] = useState(peek);
  if (peek !== lastPeek) {
    setLastPeek(peek);
    setShown(true);
  }
  useEffect(() => {
    if (!window.matchMedia?.('(pointer: coarse)').matches) return;
    const timer = setTimeout(() => setShown(false), HUD_PEEK_MS);
    return () => clearTimeout(timer);
  }, [peek]);
  return [shown, setShown] as const;
}

const PAD: { key: Key; label: string; side: Side }[] = [
  { key: 'left', label: '◀', side: 'left' },
  { key: 'right', label: '▶', side: 'left' },
  { key: 'jump', label: '▲', side: 'right' },
  { key: 'grab', label: 'Grab', side: 'right' },
  { key: 'attack', label: 'Slash', side: 'right' },
  { key: 'wave', label: 'Wave', side: 'right' },
];
const LABELS: Partial<Record<string, string>> = { drop: 'Drop', kick: 'Kick' };

// on-screen buttons beside the game on touch screens; each one holds its input while a finger is on it
export function TouchPad({
  side,
  actions = {},
  onInput,
}: Readonly<{
  side: Side;
  // what grab and attack would do if pressed now; the button names it
  actions?: { grab?: 'grab' | 'drop'; attack?: 'kick' | 'slash' };
  onInput: (key: Key, pressed: boolean) => void;
}>) {
  const hold = (key: Key, pressed: boolean) => (event: PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    if (pressed) event.currentTarget.setPointerCapture(event.pointerId);
    onInput(key, pressed);
  };
  const button = ({ key, label }: (typeof PAD)[number]) => (
    <button
      key={key}
      type="button"
      aria-label={key}
      className={`${
        key === 'jump' ? 'col-span-2' : ''
      } flex size-14 touch-none select-none items-center justify-center rounded-full bg-white/20 text-sm font-semibold text-white active:bg-white/45 sm:size-16`}
      onPointerDown={hold(key, true)}
      onPointerUp={hold(key, false)}
      onPointerCancel={hold(key, false)}
      onContextMenu={event => event.preventDefault()}>
      {LABELS[actions[key as keyof typeof actions] ?? ''] ?? label}
    </button>
  );
  return (
    <div className="hidden shrink-0 grid-cols-2 place-items-center gap-2 px-2 pointer-coarse:grid">
      {PAD.filter(pad => pad.side === side).map(button)}
    </div>
  );
}
