import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { HUD_PEEK_MS, swipeShowsHud, TouchPad, usePeekingHud } from './touch-pad';

describe('TouchPad', () => {
  it('holds each input while its button is pressed and releases it on lift or cancel', () => {
    const onInput = vi.fn();
    render(
      <>
        <TouchPad side="left" onInput={onInput} />
        <TouchPad side="right" onInput={onInput} />
      </>
    );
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

  it('puts movement on the left, actions on the right, and names what grab and attack would do', () => {
    const { rerender } = render(<TouchPad side="right" onInput={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'left' })).toBeNull();
    expect(screen.getByRole('button', { name: 'grab' }).textContent).toBe('Grab');
    expect(screen.getByRole('button', { name: 'attack' }).textContent).toBe('Slash');
    expect(screen.getByRole('button', { name: 'wave' }).textContent).toBe('Wave');
    rerender(<TouchPad side="right" actions={{ grab: 'drop', attack: 'kick' }} onInput={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'grab' }).textContent).toBe('Drop');
    expect(screen.getByRole('button', { name: 'attack' }).textContent).toBe('Kick');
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

describe('usePeekingHud', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const touch = (coarse: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: coarse }));

  it('on touch screens shows the HUD for a moment, then again whenever something happens', () => {
    vi.useFakeTimers();
    touch(true);
    const { result, rerender } = renderHook(({ peek }) => usePeekingHud(peek), { initialProps: { peek: 'a' } });
    expect(result.current[0]).toBe(true);
    act(() => vi.advanceTimersByTime(HUD_PEEK_MS));
    expect(result.current[0]).toBe(false);
    rerender({ peek: 'b' });
    expect(result.current[0]).toBe(true);
    act(() => vi.advanceTimersByTime(HUD_PEEK_MS));
    expect(result.current[0]).toBe(false);
  });

  it('keeps the HUD up with a mouse', () => {
    vi.useFakeTimers();
    touch(false);
    const { result } = renderHook(() => usePeekingHud('a'));
    act(() => vi.advanceTimersByTime(HUD_PEEK_MS * 2));
    expect(result.current[0]).toBe(true);
  });
});
