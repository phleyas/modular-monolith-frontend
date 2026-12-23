import type { PointerEvent } from 'react';
import type { Input } from '../../../../../../shared/data/types';

type Key = keyof Input;

const SWIPE = 40;
// swipe up hides the HUD, swipe down brings it back; short drags and taps change nothing
export const swipeShowsHud = (fromY: number | undefined, toY: number) =>
  fromY === undefined || Math.abs(toY - fromY) < SWIPE ? undefined : toY > fromY;
const PAD: { key: Key; label: string; side: 'left' | 'right' }[] = [
  { key: 'left', label: '◀', side: 'left' },
  { key: 'right', label: '▶', side: 'left' },
  { key: 'grab', label: 'Grab', side: 'right' },
  { key: 'attack', label: 'Slash', side: 'right' },
  { key: 'jump', label: '▲', side: 'right' },
];

// on-screen buttons for touch screens; each one holds its input while a finger is on it
export function TouchPad({ onInput }: Readonly<{ onInput: (key: Key, pressed: boolean) => void }>) {
  const hold = (key: Key, pressed: boolean) => (event: PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    if (pressed) event.currentTarget.setPointerCapture(event.pointerId);
    onInput(key, pressed);
  };
  const button = ({ key, label }: typeof PAD[number]) => (
    <button
      key={key}
      type="button"
      aria-label={key}
      className="pointer-events-auto flex size-14 touch-none select-none items-center justify-center rounded-full bg-white/20 text-sm font-semibold text-white backdrop-blur-sm active:bg-white/45 sm:size-16"
      onPointerDown={hold(key, true)}
      onPointerUp={hold(key, false)}
      onPointerCancel={hold(key, false)}
      onContextMenu={event => event.preventDefault()}>
      {label}
    </button>
  );
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden items-end justify-between p-3 pointer-coarse:flex">
      <div className="flex gap-3">{PAD.filter(pad => pad.side === 'left').map(button)}</div>
      <div className="flex items-end gap-3">{PAD.filter(pad => pad.side === 'right').map(button)}</div>
    </div>
  );
}
