import { useCallback, useEffect, useRef, useState } from 'react';
import type { Character } from '../types/character';
import type { CharacterSummary } from '../storage/character-manager';
import { addImportedCharacters, type ImportPayload } from '../storage/import-service';
import {
  listSummaries,
  resolveActiveCharacter,
  adoptCharacter as cmAdopt,
  getActiveCharacterId,
  switchCharacter as cmSwitch,
  duplicateCharacter as cmDuplicate,
  renameCharacter as cmRename,
  removeCharacterRecord as cmRemove,
  purgeCharacterPortraits as cmPurge,
  restoreRemovedCharacter as cmRestoreRemoved,
  setCharacterRetired as cmSetRetired,
  toSummary,
} from '../storage/character-manager';

/** C4: how long the portraits of a deleted character are kept so that Undo can bring the character back whole. */
export const PORTRAIT_PURGE_DELAY_MS = 10_000;

/**
 * Loading phase for the manager, mirroring the App's existing status machine:
 *   - 'loading' while the first resolve is in flight,
 *   - 'welcome' when the store is empty (no characters),
 *   - 'ready' with an active character,
 *   - 'error' if the initial load throws.
 */

export type ManagerStatus = 'loading' | 'welcome' | 'ready' | 'error';

export interface UseCharacterManagerResult {
  status: ManagerStatus;
  errorMessage: string | null;
  characters: CharacterSummary[];
  activeId: string;
  activeCharacter: Character | null;
  /** Persist an edit to the active character (updates the in-memory list too). */
  updateActiveCharacter: (next: Character) => void;
  /** Persist an already-built character (wizard/random/skip) and make it active. */
  adoptCharacter: (next: Character) => Promise<Character>;
  /** Add imported characters as NEW records (snapshot first). Never changes the selected character unless none exists yet. */
  importCharacters: (payloads: ImportPayload[]) => Promise<Character[]>;
  switchCharacter: (id: string) => Promise<void>;
  duplicateCharacter: (id: string) => Promise<void>;
  renameCharacter: (id: string, name: string) => Promise<void>;
  /**
   * Delete a character. The record goes at once; its portraits are purged after PORTRAIT_PURGE_DELAY_MS (C4).
   * Resolves to an undo function that brings the character back until then, or null when nothing was deleted.
   */
  deleteCharacter: (id: string) => Promise<(() => Promise<void>) | null>;
  /** Hide a character from the switcher without deleting it (O23). The last active character cannot be retired. */
  retireCharacter: (id: string) => Promise<void>;
  /** Bring a retired character back into the switcher (O23). */
  restoreCharacter: (id: string) => Promise<void>;
  /**
   * Re-run the initial resolve (active character + summary list) and re-settle
   * the status machine. Used after a bulk restore (B3), which adopts new
   * records straight into the store/manager outside this hook's own actions.
   */
  reload: () => Promise<void>;
}

/**
 * React hook over the Stage-B1 character-manager. Owns `{ characters, activeId,
 * activeCharacter }` and the loading status, and exposes the create/switch/
 * duplicate/rename/delete orchestration. Ported from the WFRP
 * `useCharacterManager`, adapted to this app's ASYNC IndexedDB store (the WFRP
 * one is synchronous over localStorage) and to its LoadState status machine.
 */
export function useCharacterManager(): UseCharacterManagerResult {
  const [status, setStatus] = useState<ManagerStatus>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [characters, setCharacters] = useState<CharacterSummary[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [activeCharacter, setActiveCharacter] = useState<Character | null>(null);

  // Shared load body: resolve the active character (persisted id → most recent
  // → none) and the summary list, then settle into welcome/ready/error. Called
  // by both the mount effect and `reload()`. The optional cancellation guard
  // lets the mount effect drop a stale in-flight resolve on unmount.
  const runLoad = useCallback(async (isCancelled?: () => boolean) => {
    try {
      const active = await resolveActiveCharacter();
      const summaries = await listSummaries();
      if (isCancelled?.()) return;
      setCharacters(summaries);
      if (active) {
        setActiveCharacter(active);
        setActiveId(active.id);
        setStatus('ready');
      } else {
        setActiveCharacter(null);
        setActiveId('');
        setStatus('welcome');
      }
    } catch (err) {
      if (isCancelled?.()) return;
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to load character data.',
      );
      setStatus('error');
    }
  }, []);

  // Initial load on mount. The shared body is invoked inside an async IIFE so
  // every setState it performs happens only AFTER an awaited resolve, never
  // synchronously in the effect body (satisfies react-hooks/set-state-in-effect).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await runLoad(() => cancelled);
    })();
    return () => {
      cancelled = true;
    };
  }, [runLoad]);

  // Re-run the resolve after an out-of-band change (e.g. a bulk restore).
  const reload = useCallback(async () => {
    await runLoad();
  }, [runLoad]);

  // Local edit to the active character: update in-memory state immediately
  // (the caller already persists via the store), and refresh this character's
  // summary (name/level/updatedAt) in the list without a storage round-trip.
  const updateActiveCharacter = useCallback((next: Character) => {
    setActiveCharacter(next);
    setActiveId(next.id);
    setStatus('ready');
    setCharacters((prev) => {
      const summary = toSummary(next);
      const idx = prev.findIndex((c) => c.id === next.id);
      if (idx === -1) return [summary, ...prev];
      const copy = [...prev];
      copy[idx] = summary;
      return copy;
    });
  }, []);

  const adoptCharacter = useCallback(async (next: Character): Promise<Character> => {
    const saved = await cmAdopt(next);
    setActiveCharacter(saved);
    setActiveId(saved.id);
    setStatus('ready');
    setCharacters(await listSummaries());
    return saved;
  }, []);

  const importCharacters = useCallback(async (payloads: ImportPayload[]): Promise<Character[]> => {
    const saved = await addImportedCharacters(payloads);
    // Only a device with no selected character (first run) opens the import.
    if (!getActiveCharacterId() && saved.length > 0) {
      const loaded = await cmSwitch(saved[0].id);
      if (loaded) {
        setActiveCharacter(loaded);
        setActiveId(loaded.id);
        setStatus('ready');
      }
    }
    setCharacters(await listSummaries());
    return saved;
  }, []);
  const switchCharacter = useCallback(async (id: string) => {
    const loaded = await cmSwitch(id);
    if (!loaded) return;
    setActiveCharacter(loaded);
    setActiveId(loaded.id);
    setStatus('ready');
    setCharacters(await listSummaries());
  }, []);

  const duplicateCharacter = useCallback(async (id: string) => {
    const copy = await cmDuplicate(id);
    if (!copy) return;
    setActiveCharacter(copy);
    setActiveId(copy.id);
    setStatus('ready');
    setCharacters(await listSummaries());
  }, []);

  const renameCharacter = useCallback(
    async (id: string, name: string) => {
      const saved = await cmRename(id, name);
      setCharacters(await listSummaries());
      if (saved && saved.id === activeId) {
        setActiveCharacter(saved);
      }
    },
    [activeId],
  );

  // C4: portraits of deleted characters wait here for PORTRAIT_PURGE_DELAY_MS, so an Undo can bring them back.
  const pendingPurges = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const purgeNow = useCallback((id: string) => {
    const timer = pendingPurges.current.get(id);
    if (timer === undefined) return;
    clearTimeout(timer);
    pendingPurges.current.delete(id);
    void cmPurge(id);
  }, []);
  // Leaving the page inside the window must not leave orphaned portrait files behind.
  useEffect(() => {
    const pending = pendingPurges.current;
    const flush = () => {
      for (const id of [...pending.keys()]) purgeNow(id);
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [purgeNow]);

  const deleteCharacter = useCallback(async (id: string) => {
    const { deletedWasActive, nextActiveId, character } = await cmRemove(id);
    if (!character) {
      // Nothing was stored under this id; clean up any stray portraits at once.
      await cmPurge(id);
    } else {
      const timer = setTimeout(() => purgeNow(id), PORTRAIT_PURGE_DELAY_MS);
      pendingPurges.current.set(id, timer);
    }
    const summaries = await listSummaries();
    setCharacters(summaries);
    if (deletedWasActive) {
      const loaded = nextActiveId ? await cmSwitch(nextActiveId) : null;
      if (loaded) {
        setActiveCharacter(loaded);
        setActiveId(loaded.id);
        setStatus('ready');
      } else {
        // Last character deleted — or the fallback record vanished between the
        // delete and the switch (a narrow race) — so there is nothing to show:
        // fall back to the welcome screen rather than leaving status 'ready'
        // with a null active character (which renders nothing).
        setActiveCharacter(null);
        setActiveId('');
        setStatus('welcome');
      }
    }
    if (!character) return null;
    // Undo: stop the purge, put the record back and open it, so the player lands where they were.
    return async () => {
      const timer = pendingPurges.current.get(id);
      if (timer === undefined) return; // The window has passed: the portraits are gone, so a restore would be partial.
      clearTimeout(timer);
      pendingPurges.current.delete(id);
      await cmRestoreRemoved(character);
      const loaded = deletedWasActive ? await cmSwitch(id) : null;
      if (loaded) {
        setActiveCharacter(loaded);
        setActiveId(loaded.id);
        setStatus('ready');
      }
      setCharacters(await listSummaries());
    };
  }, [purgeNow]);

  const retireCharacter = useCallback(
    async (id: string) => {
      // Something must stay active: refuse when no other, non-retired character would be left to open.
      const next = characters.find((c) => c.id !== id && !c.retired);
      if (!next) return;
      await cmSetRetired(id, true);
      if (id === activeId) {
        const loaded = await cmSwitch(next.id);
        if (loaded) {
          setActiveCharacter(loaded);
          setActiveId(loaded.id);
        }
      }
      setCharacters(await listSummaries());
    },
    [characters, activeId],
  );

  const restoreCharacter = useCallback(async (id: string) => {
    await cmSetRetired(id, false);
    setCharacters(await listSummaries());
  }, []);

  return {
    status,
    errorMessage,
    characters,
    activeId,
    activeCharacter,
    updateActiveCharacter,
    adoptCharacter,
    importCharacters,
    switchCharacter,
    duplicateCharacter,
    renameCharacter,
    deleteCharacter,
    retireCharacter,
    restoreCharacter,
    reload,
  };
}
