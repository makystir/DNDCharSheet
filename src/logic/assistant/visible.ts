import type { Suggestion } from './types';

/**
 * The dismiss/snooze state the pure filter reads. The persistence and writes
 * live in the UI's `dismissStore`; this module only READS this shape to compute
 * the visible list. Shared type so the store and the filter agree. Ported
 * near-verbatim from PWACharSheet's src/logic/assistant/visible.ts.
 */
export interface DismissState {
  /** Suggestion ids the player dismissed (suppressed until re-trigger). */
  dismissed: string[];
  /** Suggestion id -> epoch ms until which it is snoozed. */
  snoozedUntil: Record<string, number>;
  /**
   * Suggestion id -> the `stateKey` the suggestion had when it was dismissed.
   * A dismissed suggestion that carries a `stateKey` reappears when its
   * current `stateKey` differs from the recorded one.
   */
  dismissedState?: Record<string, string>;
  /**
   * Suggestion id -> the `stateKey` the suggestion had when it was snoozed. A snoozed suggestion
   * whose current `stateKey` differs (for example a counted item whose need grew) is shown again.
   * A snooze with no recorded key (saved before this field existed) is time-limited only.
   */
  snoozedState?: Record<string, string>;
}

/**
 * Pure dismiss/snooze filter. Given the raw engine output, the current dismiss
 * state, and `now` (epoch ms), returns the suggestions that should be visible:
 * drops dismissed ids and snoozed ids whose snooze has not yet expired
 * (`now < snoozedUntil[id]`). Performs NO writes — the store owns persistence.
 *
 * Filtering before the count is taken guarantees the badge count and the panel
 * always agree.
 */
export function visibleSuggestions(
  raw: Suggestion[],
  dismissState: DismissState,
  now: number,
): Suggestion[] {
  const dismissed = new Set(dismissState.dismissed);
  return raw.filter((s) => {
    if (dismissed.has(s.id)) {
      const recorded = dismissState.dismissedState?.[s.id];
      // The state it reports changed since the dismissal: show it again.
      const stateChanged =
        s.stateKey !== undefined && recorded !== undefined && s.stateKey !== recorded;
      if (!stateChanged) return false;
    }
    const snoozedUntil = dismissState.snoozedUntil[s.id];
    if (snoozedUntil !== undefined && now < snoozedUntil) {
      const recorded = dismissState.snoozedState?.[s.id];
      const stateChanged = s.stateKey !== undefined && recorded !== undefined && s.stateKey !== recorded;
      if (!stateChanged) return false;
    }
    return true;
  });
}
