import { useEffect, useRef, useState } from 'react';
import type { Character } from '../../types/character';
import { RestoreConfirmDialog } from '../shared/RestoreConfirmDialog';
import { importFromJSON } from '../../storage/export-import';
import type { ImportPayload } from '../../storage/import-service';
import { detectImportKind, buildRestorePlan, type RestorePlan } from '../../storage/restore-plan';
import { getSnapshotStore } from '../../storage/snapshot-store';
import type { SnapshotMeta } from '../../storage/snapshot-store';
import { restoreFromSnapshot, commitSnapshotRestore } from '../../storage/snapshot-service';
import styles from './WelcomeScreen.module.css';

export interface WelcomeRestoreProps {
  /** Add an imported character file as a new record (first run: it becomes the selected one). */
  onImport: (payloads: ImportPayload[]) => Promise<Character[]>;
  /** Called after a bulk restore so the shell reloads its roster. */
  onRestored: () => void;
  /**
   * Called with the id of the first character a file added, so the shell can leave the start screen and open it.
   * Without it (or for an automatic backup) the shell just reloads its roster through onRestored.
   */
  onOpenImported?: (id: string) => void;
}

/** Reject absurdly large picks before reading them into memory (same cap as Settings). */
const MAX_FILE_BYTES = 50 * 1024 * 1024;

function formatTime(exportedAt: string): string {
  const d = new Date(exportedAt);
  return Number.isNaN(d.getTime()) ? exportedAt || 'unknown time' : d.toLocaleString();
}

/**
 * First-screen restore (UX report P3): a player on a new phone, or after the
 * browser evicted storage, can bring characters back without creating a
 * throwaway one. Reuses the Settings restore path: `detectImportKind` ->
 * `buildRestorePlan` -> RestoreConfirmDialog -> `commitSnapshotRestore`, so
 * validation and the add-never-overwrite behaviour are identical. Also lists
 * automatic in-browser backups when any exist. No game mechanics.
 */
export function WelcomeRestore({ onImport, onRestored, onOpenImported }: WelcomeRestoreProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<RestorePlan | null>(null);
  /** Where the pending plan came from: a picked file (Import wording, opens the result) or an automatic backup. */
  const [planFromFile, setPlanFromFile] = useState(false);
  const [snapshots, setSnapshots] = useState<SnapshotMeta[]>([]);

  // Offer automatic backups only when some exist (degraded store => none).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const store = getSnapshotStore();
        await store.init();
        const result = await store.listSnapshots();
        if (!cancelled && result.ok) setSnapshots(result.value.slice(0, 3));
      } catch {
        // Auto-backups unavailable; the file route still works.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setError('That file is too large to import.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const text = await file.text();
      if (detectImportKind(text) === 'backup') {
        const built = await buildRestorePlan(text);
        if (!built.ok) {
          setError(built.error);
          return;
        }
        setPlanFromFile(true);
        setPlan(built.plan);
        return;
      }
      const result = importFromJSON(text);
      if (!result.success || !result.character) {
        setError(result.error ?? 'Import failed.');
        return;
      }
      const saved = await onImport([
        {
          character: result.character,
          portraitDataUrl: result.portraitDataUrl,
          companionPortraits: result.companionPortraits,
        },
      ]);
      if (saved[0]) onOpenImported?.(saved[0].id);
    } catch {
      setError('Could not read that file.');
    } finally {
      setBusy(false);
    }
  };

  const chooseSnapshot = async (seq: number) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const outcome = await restoreFromSnapshot(getSnapshotStore(), seq);
      if (!outcome.ok) setError(outcome.error);
      else {
        setPlanFromFile(false);
        setPlan(outcome.plan);
      }
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (!plan) return;
    const chosen = plan;
    setPlan(null);
    setBusy(true);
    try {
      const summary = await commitSnapshotRestore(getSnapshotStore(), chosen);
      const firstId = summary.importedIds?.[0];
      if (planFromFile && onOpenImported) {
        if (firstId) onOpenImported(firstId);
        else setError('None of the characters in that file could be imported. Nothing was changed.');
      } else {
        onRestored();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className={styles.hiddenInput}
        onChange={(e) => void handleFile(e)}
        aria-label="Choose a file to import"
      />
      <button
        type="button"
        className={styles.secondaryBtn}
        aria-describedby="welcome-restore-desc"
        onClick={() => fileRef.current?.click()}
        disabled={busy}
      >
        Import from a file
      </button>
      <p id="welcome-restore-desc" className={styles.modeDesc}>
        Already have a character file, or moving from another device? Choose a file you made with Save to
        file. It can hold one character or several. They are added as new characters, and the first one opens.
      </p>
      {snapshots.length > 0 && (
        <div className={styles.restoreList}>
          <p className={styles.modeDesc}>Restore an automatic backup from this browser:</p>
          {snapshots.map((snap) => (
            <button
              key={snap.seq}
              type="button"
              className={styles.secondaryBtn}
              onClick={() => void chooseSnapshot(snap.seq)}
              disabled={busy}
            >
              {formatTime(snap.exportedAt)} ({snap.characterCount} character
              {snap.characterCount !== 1 ? 's' : ''})
            </button>
          ))}
        </div>
      )}
      {error && (
        <p className={styles.restoreError} role="alert">
          {error}
        </p>
      )}
      {plan && (
        <RestoreConfirmDialog
          characterCount={plan.characterCount}
          characterNames={plan.characterNames}
          duplicateNames={plan.duplicateNames}
          verb={planFromFile ? 'Import' : 'Restore'}
          onConfirm={() => void confirm()}
          onCancel={() => setPlan(null)}
        />
      )}
    </>
  );
}
