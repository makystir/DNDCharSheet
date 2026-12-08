import type { DismissState } from '../../logic/assistant/visible';

/**
 * Local-only dismiss/snooze persistence for Assistant suggestions. Ported
 * near-verbatim from PWACharSheet's src/components/assistant/dismissStore.ts;
 * re-themed only in the storage key prefix (wfrp -> dnd).
 *
 * Dismissals are PER CHARACTER: the v2 record is
 * `{ byCharacter: { [characterId]: DismissRecord }, legacyMigrated? }`. Each
 * per-character record shares the exact shape the pure `visibleSuggestions`
 * filter reads (`DismissState` in src/logic/assistant/visible.ts) so the store
 * and the filter can never disagree. Reads/writes are wrapped in try/catch and
 * degrade to an in-memory default on failure (private browsing / quota). NO
 * network, ever. This is NOT character data: it has its own key.
 *
 * Migration: the v1 key held one global record that belonged to whichever
 * character was active. It cannot be attributed, so it is copied once into the
 * FIRST character that reads after the upgrade. The v1 key is left untouched.
 */
export type DismissRecord = DismissState;

/** The v2 `localStorage` key: per-character dismiss/snooze records. */
export const DISMISS_STORAGE_KEY = 'dnd-assistant-dismissals-v2';

/** The v1 (global) key, read only for the one-time migration. */
export const LEGACY_DISMISS_STORAGE_KEY = 'dnd-assistant-dismissals';

/** Snooze duration: a fixed 24 hours. Product/UX choice, no rulebook bearing. */
export const SNOOZE_DURATION_MS = 24 * 60 * 60 * 1000;

interface StoreShape {
  byCharacter: Record<string, DismissRecord>;
  legacyMigrated?: true;
}

function emptyRecord(): DismissRecord {
  return { dismissed: [], snoozedUntil: {} };
}

function sanitizeRecord(value: unknown): DismissRecord {
  if (value === null || typeof value !== 'object') return emptyRecord();
  const parsed = value as Partial<DismissRecord>;
  const record: DismissRecord = {
    dismissed: Array.isArray(parsed.dismissed)
      ? parsed.dismissed.filter((id): id is string => typeof id === 'string')
      : [],
    snoozedUntil:
      parsed.snoozedUntil && typeof parsed.snoozedUntil === 'object'
        ? { ...parsed.snoozedUntil }
        : {},
  };
  if (parsed.dismissedState && typeof parsed.dismissedState === 'object') {
    record.dismissedState = { ...parsed.dismissedState };
  }
  return record;
}

function readLegacy(): DismissRecord | null {
  try {
    const raw = localStorage.getItem(LEGACY_DISMISS_STORAGE_KEY);
    if (raw === null) return null;
    return sanitizeRecord(JSON.parse(raw));
  } catch {
    return null;
  }
}

function readStore(): StoreShape {
  try {
    const raw = localStorage.getItem(DISMISS_STORAGE_KEY);
    if (raw === null) return { byCharacter: {} };
    const parsed = JSON.parse(raw) as Partial<StoreShape> | null;
    if (parsed === null || typeof parsed !== 'object') return { byCharacter: {} };
    const byCharacter: Record<string, DismissRecord> = {};
    if (parsed.byCharacter && typeof parsed.byCharacter === 'object') {
      for (const [id, rec] of Object.entries(parsed.byCharacter)) {
        byCharacter[id] = sanitizeRecord(rec);
      }
    }
    return parsed.legacyMigrated === true
      ? { byCharacter, legacyMigrated: true }
      : { byCharacter };
  } catch {
    // Private browsing / quota / malformed JSON: degrade to empty.
    return { byCharacter: {} };
  }
}

function writeStore(store: StoreShape): void {
  try {
    localStorage.setItem(DISMISS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Private browsing or storage full: ignore, the next read starts fresh.
  }
}

/**
 * Read accessor for one character's record (fresh from storage). The first
 * read after the upgrade inherits the legacy global record (see above).
 */
function read(characterId: string): DismissRecord {
  const store = readStore();
  if (!store.legacyMigrated) {
    const legacy = readLegacy();
    if (legacy) {
      const next: StoreShape = {
        byCharacter: { ...store.byCharacter },
        legacyMigrated: true,
      };
      if (!next.byCharacter[characterId]) next.byCharacter[characterId] = legacy;
      writeStore(next);
      return next.byCharacter[characterId];
    }
  }
  return store.byCharacter[characterId] ?? emptyRecord();
}

function save(characterId: string, record: DismissRecord): DismissRecord {
  const store = readStore();
  writeStore({ ...store, byCharacter: { ...store.byCharacter, [characterId]: record } });
  return record;
}

/**
 * Suppress a suggestion id until its underlying condition clears and
 * re-triggers. With a `stateKey` the dismissal also lapses when the suggestion's
 * own stateKey changes (info items: "returns when the underlying state changes").
 */
function dismiss(characterId: string, id: string, stateKey?: string): DismissRecord {
  const current = read(characterId);
  const already = current.dismissed.includes(id);
  const recorded = current.dismissedState?.[id];
  if (already && (stateKey === undefined || recorded === stateKey)) return current;
  const next: DismissRecord = {
    dismissed: already ? [...current.dismissed] : [...current.dismissed, id],
    snoozedUntil: { ...current.snoozedUntil },
  };
  if (current.dismissedState || stateKey !== undefined) {
    next.dismissedState = { ...current.dismissedState };
    if (stateKey !== undefined) next.dismissedState[id] = stateKey;
  }
  return save(characterId, next);
}

/** Snooze a suggestion id for a fixed 24h window from `now` (epoch ms). */
function snooze(characterId: string, id: string, now: number): DismissRecord {
  const current = read(characterId);
  const next: DismissRecord = {
    ...current,
    dismissed: [...current.dismissed],
    snoozedUntil: { ...current.snoozedUntil, [id]: now + SNOOZE_DURATION_MS },
  };
  return save(characterId, next);
}

/**
 * Drop dismissed ids that are no longer emitted by the engine, so a suggestion
 * reappears when its condition re-triggers. Snoozed entries whose id is no
 * longer active are pruned too. Only the given character's record is touched.
 * Returns the resulting record; a no-op write is skipped.
 */
function pruneDismissed(characterId: string, activeIds: Set<string>): DismissRecord {
  const current = read(characterId);
  const dismissed = current.dismissed.filter((id) => activeIds.has(id));
  const snoozedUntil: Record<string, number> = {};
  for (const [id, until] of Object.entries(current.snoozedUntil)) {
    if (activeIds.has(id)) snoozedUntil[id] = until;
  }
  const dismissedState: Record<string, string> = {};
  for (const [id, key] of Object.entries(current.dismissedState ?? {})) {
    if (activeIds.has(id)) dismissedState[id] = key;
  }
  const stateCount = Object.keys(current.dismissedState ?? {}).length;
  if (
    dismissed.length === current.dismissed.length &&
    Object.keys(snoozedUntil).length === Object.keys(current.snoozedUntil).length &&
    Object.keys(dismissedState).length === stateCount
  ) {
    return current; // nothing pruned: avoid a redundant write
  }
  const next: DismissRecord = { dismissed, snoozedUntil };
  if (current.dismissedState) next.dismissedState = dismissedState;
  return save(characterId, next);
}

export const dismissStore = {
  read,
  dismiss,
  snooze,
  pruneDismissed,
};
