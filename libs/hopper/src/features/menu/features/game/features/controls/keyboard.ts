import { Effect } from 'effect';
import { ATTACK, GRAB, JUMP, LEFT, RIGHT } from './input';

export const listenToKeys = (onKey: (code: string, pressed: boolean) => void) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      const handler = (pressed: boolean) => (event: KeyboardEvent) => {
        if ([...LEFT, ...RIGHT, ...JUMP, ...ATTACK, ...GRAB].includes(event.code)) event.preventDefault();
        onKey(event.code, pressed);
      };
      const onDown = handler(true);
      const onUp = handler(false);
      window.addEventListener('keydown', onDown);
      window.addEventListener('keyup', onUp);
      return { onDown, onUp };
    }),
    ({ onDown, onUp }) =>
      Effect.sync(() => {
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
      })
  );
