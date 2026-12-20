import { useEffect, useRef } from 'react';

/** Calls `handler` for each document event of `type` while `enabled`. */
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
    const listener = (e: DocumentEventMap[K]) => latest.current(e);
    document.addEventListener(type, listener);
    return () => document.removeEventListener(type, listener);
  }, [type, enabled]);
}
