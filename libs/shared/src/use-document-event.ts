import { Effect, Stream } from 'effect';
import { useEffect, useRef } from 'react';

/** Runs `handler` for each document event of `type` while `enabled`; the Effect fiber is interrupted on cleanup. */
export function useDocumentEvent<K extends keyof DocumentEventMap>(
  type: K,
  handler: (event: DocumentEventMap[K]) => void,
  enabled = true
) {
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(() => {
    if (!enabled) return;
    const fiber = Effect.runFork(
      Stream.fromEventListener<DocumentEventMap[K]>(document, type).pipe(
        Stream.runForEach(e => Effect.sync(() => latest.current(e)))
      )
    );
    return () => fiber.interruptUnsafe();
  }, [type, enabled]);
}
