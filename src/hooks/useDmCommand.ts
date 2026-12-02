import { useEffect, useRef } from 'react';
import type { DmCommandId, DmCommandRequest } from '../logic/dm-actions';

/**
 * Run a Dungeon Master command on the page that owns it. The shell hands the pending request down; this
 * calls `handler` once with its id and then `onHandled` so the shell clears it. The handler is read from a ref,
 * so it always sees the page's latest state.
 */
export function useDmCommand(
  command: DmCommandRequest | null | undefined,
  onHandled: (() => void) | undefined,
  handler: (id: DmCommandId) => void,
): void {
  const handlerRef = useRef(handler);
  useEffect(() => {
    handlerRef.current = handler;
  });
  useEffect(() => {
    if (!command) return;
    handlerRef.current(command.id);
    onHandled?.();
  }, [command, onHandled]);
}
