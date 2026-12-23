import { fireEvent, render, screen } from '@testing-library/react';
import { swipeShowsHud, TouchPad } from './touch-pad';

describe('TouchPad', () => {
  it('holds each input while its button is pressed and releases it on lift or cancel', () => {
    const onInput = vi.fn();
    render(<TouchPad onInput={onInput} />);
    for (const key of ['left', 'right', 'jump', 'attack', 'grab']) {
      const button = screen.getByRole('button', { name: key });
      button.setPointerCapture = vi.fn();
      fireEvent.pointerDown(button, { pointerId: 1 });
      expect(onInput).toHaveBeenLastCalledWith(key, true);
      fireEvent.pointerUp(button, { pointerId: 1 });
      expect(onInput).toHaveBeenLastCalledWith(key, false);
      fireEvent.pointerDown(button, { pointerId: 2 });
      fireEvent.pointerCancel(button, { pointerId: 2 });
      expect(onInput).toHaveBeenLastCalledWith(key, false);
    }
  });
});

describe('swipeShowsHud', () => {
  it('hides on a swipe up, shows on a swipe down, and ignores taps, short drags and stray lifts', () => {
    expect(swipeShowsHud(300, 200)).toBe(false);
    expect(swipeShowsHud(200, 300)).toBe(true);
    expect(swipeShowsHud(200, 220)).toBeUndefined();
    expect(swipeShowsHud(200, 200)).toBeUndefined();
    expect(swipeShowsHud(undefined, 300)).toBeUndefined();
  });
});
