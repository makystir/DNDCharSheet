import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Suggestion } from '../../logic/assistant/types';
import { visibleSuggestions, type DismissState } from '../../logic/assistant/visible';
import { dismissStore } from './dismissStore';

const NO_DISMISSALS: DismissState = { dismissed: [], snoozedUntil: {} };

/**
 * Per-character dismiss/snooze state for the Assistant. `characterId` is the
 * id of a READY character, or null while loading / when there is none; in that
 * case nothing is read, written or pruned (a loading app has an empty
 * suggestion list that must never wipe a stored record).
 */
export function useAssistantDismissals(
  characterId: string | null,
  rawSuggestions: Suggestion[],
  now: number,
) {
  // Bumped whenever the persisted record changes (dismiss, snooze, or a prune
  // that trimmed something) so the visible list re-reads the store.
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (characterId === null) return;
    const activeIds = new Set<string>(rawSuggestions.map((s) => s.id));
    const stateKeys: Record<string, string | undefined> = {};
    for (const s of rawSuggestions) stateKeys[s.id] = s.stateKey;
    const before = dismissStore.read(characterId);
    const pruned = dismissStore.pruneDismissed(characterId, activeIds, stateKeys);
    if (
      before.dismissed.length !== pruned.dismissed.length ||
      Object.keys(before.snoozedUntil).length !== Object.keys(pruned.snoozedUntil).length
    ) {
      // Intentional setState-in-effect: reconciling React with the EXTERNAL
      // localStorage dismiss store (same pattern as useMediaQuery.ts /
      // Tooltip.tsx). Fires only when the prune really trimmed the record, so
      // it cannot loop.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setVersion((v) => v + 1);
    }
  }, [characterId, rawSuggestions]);

  const visible = useMemo(() => {
    void version; // re-key on any dismiss/snooze/prune change
    const state = characterId === null ? NO_DISMISSALS : dismissStore.read(characterId);
    return visibleSuggestions(rawSuggestions, state, now);
  }, [characterId, rawSuggestions, now, version]);

  const dismiss = useCallback(
    (id: string) => {
      if (characterId === null) return;
      const stateKey = rawSuggestions.find((s) => s.id === id)?.stateKey;
      dismissStore.dismiss(characterId, id, stateKey);
      setVersion((v) => v + 1);
    },
    [characterId, rawSuggestions],
  );

  const snooze = useCallback(
    (id: string) => {
      if (characterId === null) return;
      const stateKey = rawSuggestions.find((s) => s.id === id)?.stateKey;
      dismissStore.snooze(characterId, id, Date.now(), stateKey);
      setVersion((v) => v + 1);
    },
    [characterId, rawSuggestions],
  );

  return { visible, dismiss, snooze };
}
