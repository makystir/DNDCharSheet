import { useCallback, useMemo, useRef } from 'react';
import type { Character, RollEventPayload } from '../types/character';
import { mirrorRoll } from '../logic/event-log-mirrors';
import type { RollLogSink } from '../components/shared/rollLogContext';

/**
 * Builds the roll-log sink the app shell provides to every roll prompt (UX report P25).
 *
 * A roll prompt records its roll and then applies its own edit (a death save, a concentration result) in the
 * same event. Appending to the character the prompt saw would overwrite that edit, so the append is deferred
 * one microtask and built on the newest character (`getLatest`), after the edit has been handed to the shell.
 * Rolls logged in the same event are appended together, oldest first.
 *
 * @param getLatest the newest character the shell has saved or loaded (null while none is active)
 * @param save      persists a character through the shell's save path (not the undo stack)
 */
export function useRollLogSink(
  getLatest: () => Character | null,
  save: (next: Character) => void,
): RollLogSink {
  const pending = useRef<RollEventPayload[]>([]);
  const logRoll = useCallback(
    (payload: RollEventPayload) => {
      pending.current.push(payload);
      if (pending.current.length > 1) return; // a flush is already scheduled for this event
      queueMicrotask(() => {
        const payloads = pending.current;
        pending.current = [];
        const base = getLatest();
        if (!base || payloads.length === 0) return;
        save(payloads.reduce((acc, p) => mirrorRoll(acc, p), base));
      });
    },
    [getLatest, save],
  );
  return useMemo(() => ({ logRoll }), [logRoll]);
}
