import { useEffect, useRef, useState } from 'react';
import type { Character } from '../../types/character';
import { RestoreConfirmDialog } from '../shared/RestoreConfirmDialog';
import { importFromJSON } from '../../storage/export-import';
import { base64ToBlob } from '../../storage/portrait-codec';
import { getPortraitStore } from '../../storage/portrait-store';
import { restoreCompanionPortraits } from '../../storage/companion-portraits';
import { detectImportKind, buildRestorePlan, type RestorePlan } from '../../storage/restore-plan';
import { parseTransferLink } from '../../logic/share-link';
import { getSnapshotStore } from '../../storage/snapshot-store';
import type { SnapshotMeta } from '../../storage/snapshot-store';
import { restoreFromSnapshot, commitSnapshotRestore } from '../../storage/snapshot-service';
import styles from './WelcomeScreen.module.css';

export interface WelcomeRestoreProps {
  /** Adopt an imported single character as a new character (shell manager). */
  onAdopt: (next: Character) => Promise<Character>;
  /** Called after a bulk restore so the shell reloads its roster. */
  onRestored: () => void;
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
export function WelcomeRestore({ onAdopt, onRestored }: WelcomeRestoreProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<RestorePlan | null>(null);
  const [snapshots, setSnapshots] = useState<SnapshotMeta[]>([]);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkText, setLinkText] = useState('');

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
        setPlan(built.plan);
        return;
      }
      const result = importFromJSON(text);
      if (!result.success || !result.character) {
        setError(result.error ?? 'Import failed.');
        return;
      }
      const saved = await onAdopt(result.character);
      if (result.portraitDataUrl) {
        const blob = base64ToBlob(result.portraitDataUrl);
        if (blob) await getPortraitStore().savePortrait(saved.id, blob);
      }
      await restoreCompanionPortraits(saved, result.companionPortraits);
    } catch {
      setError('Could not read that file.');
    } finally {
      setBusy(false);
    }
  };

  // A transfer link (FEAT-009, O25) from Settings, Move to another device, added as a new character.
  const addFromLink = async () => {
    if (busy || linkText.trim() === '') return;
    setBusy(true);
    setError(null);
    try {
      const parsed = await parseTransferLink(linkText);
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      await onAdopt(parsed.character);
    } catch {
      setError('Could not add that character.');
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
      else setPlan(outcome.plan);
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
      await commitSnapshotRestore(getSnapshotStore(), chosen);
      onRestored();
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
        aria-label="Choose a backup or character file to restore"
      />
      <button
        type="button"
        className={styles.secondaryBtn}
        aria-describedby="welcome-restore-desc"
        onClick={() => fileRef.current?.click()}
        disabled={busy}
      >
        Restore from backup file
      </button>
      <p id="welcome-restore-desc" className={styles.modeDesc}>
        Moving to a new phone, or lost your characters? Choose the backup or character file you
        saved earlier.
      </p>
      <button
        type="button"
        className={styles.secondaryBtn}
        aria-expanded={linkOpen}
        aria-controls="welcome-transfer-link"
        onClick={() => setLinkOpen((v) => !v)}
        disabled={busy}
      >
        Add a character from a transfer link
      </button>
      {linkOpen && (
        <div id="welcome-transfer-link" className={styles.restoreList}>
          <p className={styles.modeDesc}>
            On your old device, open Settings, Move to another device, and copy the transfer link. Paste it here.
          </p>
          <input
            type="text"
            className={styles.nameInput}
            value={linkText}
            onChange={(e) => setLinkText(e.target.value)}
            aria-label="Transfer link"
            placeholder="Paste the transfer link"
            autoComplete="off"
          />
          <button type="button" className={styles.primaryBtn} onClick={() => void addFromLink()} disabled={busy || linkText.trim() === ''}>
            Add character
          </button>
        </div>
      )}
      {snapshots.length > 0 && (
        <div className={styles.restoreList}>
          <p className={styles.modeDesc}>Or restore an automatic backup from this browser:</p>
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
          onConfirm={() => void confirm()}
          onCancel={() => setPlan(null)}
        />
      )}
    </>
  );
}
