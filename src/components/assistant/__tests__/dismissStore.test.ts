import { describe, it, expect, beforeEach } from 'vitest';
import {
  dismissStore,
  DISMISS_STORAGE_KEY,
  LEGACY_DISMISS_STORAGE_KEY,
  SNOOZE_DURATION_MS,
} from '../dismissStore';
import { visibleSuggestions } from '../../../logic/assistant/visible';
import type { Suggestion } from '../../../logic/assistant/types';

const A = 'char-a';
const B = 'char-b';

function suggestion(id: string, stateKey?: string): Suggestion {
  return {
    id,
    title: id,
    rationale: '',
    category: 'advancement',
    urgency: 'info',
    action: { kind: 'navigate', page: 'advancement' },
    ...(stateKey !== undefined ? { stateKey } : {}),
  };
}

describe('dismissStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('starts empty and persists a dismiss that survives a re-read (rehydrate)', () => {
    expect(dismissStore.read(A)).toEqual({ dismissed: [], snoozedUntil: {} });

    dismissStore.dismiss(A, 'encumbrance:over');
    expect(localStorage.getItem(DISMISS_STORAGE_KEY)).not.toBeNull();
    expect(dismissStore.read(A).dismissed).toContain('encumbrance:over');
  });

  it('dismiss is idempotent', () => {
    dismissStore.dismiss(A, 'x');
    dismissStore.dismiss(A, 'x');
    expect(dismissStore.read(A).dismissed).toEqual(['x']);
  });

  it('snooze records an expiry 24h out and rehydrates', () => {
    const now = 1_000_000;
    dismissStore.snooze(A, 'rest:exhaustion', now);
    expect(dismissStore.read(A).snoozedUntil['rest:exhaustion']).toBe(now + SNOOZE_DURATION_MS);
  });

  it('keeps each character record isolated', () => {
    dismissStore.dismiss(A, 'only-a');
    dismissStore.snooze(B, 'only-b', 5);
    expect(dismissStore.read(A).dismissed).toEqual(['only-a']);
    expect(dismissStore.read(A).snoozedUntil).toEqual({});
    expect(dismissStore.read(B).dismissed).toEqual([]);
    expect(Object.keys(dismissStore.read(B).snoozedUntil)).toEqual(['only-b']);
  });

  it('pruneDismissed drops ids no longer active and keeps active ones', () => {
    dismissStore.dismiss(A, 'keep');
    dismissStore.dismiss(A, 'drop');
    dismissStore.snooze(A, 'snooze-keep', 1000);
    dismissStore.snooze(A, 'snooze-drop', 1000);

    const pruned = dismissStore.pruneDismissed(A, new Set(['keep', 'snooze-keep']));
    expect(pruned.dismissed).toEqual(['keep']);
    expect(Object.keys(pruned.snoozedUntil)).toEqual(['snooze-keep']);
    expect(dismissStore.read(A).dismissed).toEqual(['keep']);
  });

  it('pruneDismissed never touches another character', () => {
    dismissStore.dismiss(A, 'a-item');
    dismissStore.dismiss(B, 'b-item');
    dismissStore.pruneDismissed(A, new Set());
    expect(dismissStore.read(A).dismissed).toEqual([]);
    expect(dismissStore.read(B).dismissed).toEqual(['b-item']);
  });

  it('pruneDismissed is a no-op write when nothing changed', () => {
    dismissStore.dismiss(A, 'a');
    const before = localStorage.getItem(DISMISS_STORAGE_KEY);
    const result = dismissStore.pruneDismissed(A, new Set(['a']));
    expect(result.dismissed).toEqual(['a']);
    expect(localStorage.getItem(DISMISS_STORAGE_KEY)).toBe(before);
  });

  it('degrades to an empty record on malformed JSON', () => {
    localStorage.setItem(DISMISS_STORAGE_KEY, '{not json');
    expect(dismissStore.read(A)).toEqual({ dismissed: [], snoozedUntil: {} });
  });

  describe('legacy migration', () => {
    const legacy = { dismissed: ['old-1'], snoozedUntil: { 'old-2': 99 } };

    it('copies the old global record into the FIRST character that reads, leaving the old key', () => {
      localStorage.setItem(LEGACY_DISMISS_STORAGE_KEY, JSON.stringify(legacy));

      expect(dismissStore.read(A)).toEqual(legacy);
      // The second character does not inherit it.
      expect(dismissStore.read(B)).toEqual({ dismissed: [], snoozedUntil: {} });
      // Old key untouched, flag set.
      expect(JSON.parse(localStorage.getItem(LEGACY_DISMISS_STORAGE_KEY) as string)).toEqual(legacy);
      expect(JSON.parse(localStorage.getItem(DISMISS_STORAGE_KEY) as string).legacyMigrated).toBe(
        true,
      );
    });

    it('is idempotent: later reads and edits never re-import it', () => {
      localStorage.setItem(LEGACY_DISMISS_STORAGE_KEY, JSON.stringify(legacy));
      dismissStore.read(A);
      dismissStore.pruneDismissed(A, new Set());
      expect(dismissStore.read(A)).toEqual({ dismissed: [], snoozedUntil: {} });
      expect(dismissStore.read(B)).toEqual({ dismissed: [], snoozedUntil: {} });
    });

    it('loads an old-shape record without optional fields and a malformed legacy record as empty', () => {
      localStorage.setItem(LEGACY_DISMISS_STORAGE_KEY, JSON.stringify({ dismissed: ['x'] }));
      expect(dismissStore.read(A)).toEqual({ dismissed: ['x'], snoozedUntil: {} });

      localStorage.clear();
      localStorage.setItem(LEGACY_DISMISS_STORAGE_KEY, '{nope');
      expect(dismissStore.read(A)).toEqual({ dismissed: [], snoozedUntil: {} });
    });
  });

  describe('stateKey', () => {
    it('a dismissed info item reappears when its stateKey changes, and stays hidden when it does not', () => {
      dismissStore.dismiss(A, 'advancement:pb-next:5', 'pb4');
      const record = dismissStore.read(A);
      expect(visibleSuggestions([suggestion('advancement:pb-next:5', 'pb4')], record, 0)).toEqual(
        [],
      );
      expect(
        visibleSuggestions([suggestion('advancement:pb-next:5', 'pb5')], record, 0),
      ).toHaveLength(1);
    });

    it('re-dismissing with the new stateKey hides it again', () => {
      dismissStore.dismiss(A, 'i', 'one');
      dismissStore.dismiss(A, 'i', 'two');
      const record = dismissStore.read(A);
      expect(record.dismissed).toEqual(['i']);
      expect(visibleSuggestions([suggestion('i', 'two')], record, 0)).toEqual([]);
    });

    it('prune drops the recorded state with the id', () => {
      dismissStore.dismiss(A, 'i', 'one');
      const pruned = dismissStore.pruneDismissed(A, new Set());
      expect(pruned.dismissed).toEqual([]);
      expect(pruned.dismissedState).toEqual({});
    });
  });
});
