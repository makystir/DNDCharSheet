import { useCallback, useEffect, useRef, useState } from 'react';
import { Database, Download, Upload, History, RotateCcw } from 'lucide-react';
import type { Character } from '../../types/character';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { RestoreConfirmDialog } from '../shared/RestoreConfirmDialog';
import { ShareLinkPanel } from '../shared/ShareLinkPanel';
import { exportToFile, importFromJSON } from '../../storage/export-import';
import type { ImportPayload } from '../../storage/import-service';
import { assembleBackup, downloadBackup } from '../../storage/backup-service';
import { getLastBackupAt, getBackupReminder } from '../../storage/backup-reminder';
import { isAutoBackupEnabled, setAutoBackupEnabled } from '../../storage/snapshot-settings';
import { getSnapshotStore } from '../../storage/snapshot-store';
import type { SnapshotMeta } from '../../storage/snapshot-store';
import { restoreFromSnapshot, commitSnapshotRestore } from '../../storage/snapshot-service';
import { detectImportKind, buildRestorePlan, type RestorePlan } from '../../storage/restore-plan';
import type { RestoreSummary } from '../../storage/backup-types';
import styles from './DataBackupCard.module.css';

export interface DataBackupCardProps {
  /** The active character: shared with the DM, and saved by "Just this character". */
  character: Character;
  /**
   * Add imported characters as NEW records (fresh id, snapshot taken first, portrait
   * attached to the new id). Import ADDS: it never overwrites or switches the selected one.
   */
  onImport: (payloads: ImportPayload[]) => Promise<Character[]>;
  /** Switch to an imported character (the toast's "Open" button). Import never switches by itself. */
  onOpenCharacter?: (id: string) => void;
  /** Called after a successful bulk restore so the shell can refresh its roster. */
  onRestored: () => void;
}

/** What "Save to file" writes: every character (a full backup file) or only the open one. */
type SaveScope = 'all' | 'one';

/** Transient status shown under the controls. */
type Status = { kind: 'idle' } | { kind: 'ok'; text: string; openId?: string; openName?: string } | { kind: 'error'; text: string };

/** Reject absurdly large picks before reading them into memory. */
const MAX_FILE_BYTES = 50 * 1024 * 1024;

function formatSnapshotTime(exportedAt: string): string {
  const d = new Date(exportedAt);
  if (Number.isNaN(d.getTime())) return exportedAt || 'unknown time';
  return d.toLocaleString();
}

function summarize(summary: RestoreSummary): string {
  let text = `Restored ${summary.imported} character${summary.imported !== 1 ? 's' : ''}.`;
  if (summary.skipped > 0) text += ` ${summary.skipped} skipped.`;
  if (summary.stoppedByQuota) text += ' Storage quota reached — some could not be imported.';
  return text;
}

/**
 * The Settings "Data & Backup" card: one place for sharing and data safety, in two sections.
 *
 *   - Share with your DM: one "Copy link for my DM" button (the full sheet, read-only).
 *   - Back up and restore: "Save to file" with a scope dropdown (All my characters, the default, or Just
 *     this character), "Restore from file", and the automatic in-browser backups (toggle plus
 *     "Restore from an automatic backup").
 *
 * "Restore from file" handles both file kinds: the content is sniffed with `detectImportKind` and
 * routed. A single-character file is adopted as a NEW character (portrait restored); a full backup goes
 * through `buildRestorePlan` (the same `validateBackupFile` guard) -> RestoreConfirmDialog ->
 * `commitSnapshotRestore` (the same commit path as the snapshot restore) -> `onRestored()`. Every restore
 * ADDS characters as new records and never overwrites live data. File formats and names are unchanged,
 * so older exports and backups still restore.
 *
 * B2/B3 durability infra, no game mechanics: no rulebook citation applies.
 */
export function DataBackupCard({ character, onImport, onOpenCharacter, onRestored }: DataBackupCardProps) {
  const [saveScope, setSaveScope] = useState<SaveScope>('all');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [autoBackupEnabled, setAutoBackupEnabledState] = useState<boolean>(() =>
    isAutoBackupEnabled(),
  );
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(() => getLastBackupAt());
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [busy, setBusy] = useState(false);

  const [showSnapshots, setShowSnapshots] = useState(false);
  const [snapshots, setSnapshots] = useState<SnapshotMeta[]>([]);
  const [snapshotsError, setSnapshotsError] = useState<string | null>(null);
  /** A validated backup (file or snapshot) awaiting the user's confirmation. */
  const [restorePlan, setRestorePlan] = useState<RestorePlan | null>(null);

  const backupReminder = getBackupReminder(lastBackupAt);

  const refreshSnapshots = useCallback(async () => {
    setSnapshotsError(null);
    const store = getSnapshotStore();
    if (store.isDegraded()) {
      await store.init();
    }
    const result = await store.listSnapshots();
    if (result.ok) {
      setSnapshots(result.value);
    } else {
      setSnapshots([]);
      setSnapshotsError('Auto-backups are unavailable on this device.');
    }
  }, []);

  // Load the snapshot list when the restore section is revealed.
  const revealedRef = useRef(false);
  useEffect(() => {
    if (!showSnapshots || revealedRef.current) return;
    revealedRef.current = true;
    void refreshSnapshots();
  }, [showSnapshots, refreshSnapshots]);

  const handleToggle = (enabled: boolean) => {
    setAutoBackupEnabled(enabled);
    setAutoBackupEnabledState(enabled);
  };

  /** "Just this character": one character file (name and date in the file name) to send to another player. */
  const handleSaveOne = async () => {
    setStatus({ kind: 'idle' });
    try {
      await exportToFile(character, character.id);
      setStatus({ kind: 'ok', text: `Saved “${character.name || 'character'}” to a file.` });
    } catch {
      setStatus({ kind: 'error', text: 'Saving to a file failed. Please try again.' });
    }
  };

  /** "All my characters": the full backup file; also resets the backup reminder. */
  const handleSaveAll = async () => {
    setBusy(true);
    setStatus({ kind: 'idle' });
    try {
      const result = await assembleBackup();
      if (!result.ok) {
        setStatus({ kind: 'error', text: result.error });
        return;
      }
      const dl = downloadBackup(result.payload);
      if (!dl.ok) {
        setStatus({ kind: 'error', text: dl.error });
        return;
      }
      const count = result.payload.characterCount;
      const text = `Saved a backup file with ${count} character${count !== 1 ? 's' : ''}.`;
      // downloadBackup recorded the timestamp; refresh the reminder state.
      setLastBackupAt(getLastBackupAt());
      setStatus({ kind: 'ok', text });
    } catch (err) {
      setStatus({ kind: 'error', text: err instanceof Error ? err.message : 'Backup failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSave = () => (saveScope === 'all' ? handleSaveAll() : handleSaveOne());

  const openFilePicker = () => {
    fileInputRef.current?.click();
  };

  const handleFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset the input so choosing the SAME file again still fires onChange.
    e.target.value = '';
    if (!file) return;

    if (file.size > MAX_FILE_BYTES) {
      setStatus({ kind: 'error', text: 'That file is too large to import.' });
      return;
    }

    setBusy(true);
    setStatus({ kind: 'idle' });
    try {
      const text = await file.text();
      const kind = detectImportKind(text);

      if (kind === 'backup') {
        const built = await buildRestorePlan(text);
        if (!built.ok) {
          setStatus({ kind: 'error', text: built.error });
          return;
        }
        // Confirm before anything is written.
        setRestorePlan(built.plan);
        return;
      }

      // 'character' and 'unknown' both go to the single-character importer, which
      // owns the precise error messages (bad JSON, missing fields, newer version).
      const result = importFromJSON(text);
      if (!result.success || !result.character) {
        setStatus({ kind: 'error', text: result.error ?? 'Import failed.' });
        return;
      }

      // Add as a NEW character (fresh id, snapshot first, portraits on the new id).
      // The selected character is not switched.
      const [saved] = await onImport([
        {
          character: result.character,
          portraitDataUrl: result.portraitDataUrl,
          companionPortraits: result.companionPortraits,
        },
      ]);

      setStatus({
        kind: 'ok',
        text: `Added 1 character: “${saved.name || 'character'}”. Your current character is unchanged.`,
        openId: saved.id,
        openName: saved.name || 'character',
      });
    } catch {
      setStatus({ kind: 'error', text: 'Could not read that file.' });
    } finally {
      setBusy(false);
    }
  };

  const handleChooseSnapshot = async (seq: number) => {
    if (busy) return;
    setBusy(true);
    setStatus({ kind: 'idle' });
    try {
      const outcome = await restoreFromSnapshot(getSnapshotStore(), seq);
      if (!outcome.ok) {
        setStatus({ kind: 'error', text: outcome.error });
        return;
      }
      // Route through the SAME validated confirm path as the file restore.
      setRestorePlan(outcome.plan);
    } finally {
      // Guards against a second click starting another plan build while the
      // first is still being validated.
      setBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restorePlan) return;
    const plan = restorePlan;
    setRestorePlan(null);
    setBusy(true);
    try {
      const summary = await commitSnapshotRestore(getSnapshotStore(), plan);
      setStatus({ kind: 'ok', text: summarize(summary) });
      if (showSnapshots) await refreshSnapshots();
      onRestored();
    } catch (err) {
      setStatus({ kind: 'error', text: err instanceof Error ? err.message : 'Restore failed.' });
    } finally {
      setBusy(false);
    }
  };

  const reminderText = backupReminder.never
    ? 'Last backed up: never'
    : `Last backed up ${backupReminder.daysSince} day${backupReminder.daysSince === 1 ? '' : 's'} ago`;

  return (
    <Card>
      <SectionHeader icon={Database} title="Data & Backup" />
      <p className={styles.hint}>
        Your characters live in this browser. Save them to a file to keep a copy off this device, and
        restore that file whenever you need it. Restoring always <strong>adds</strong> characters as new
        records. Existing characters are never overwritten.
      </p>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className={styles.fileInput}
        onChange={(e) => void handleFileChosen(e)}
        aria-label="Choose a file to restore"
      />

      <section className={styles.group} aria-labelledby="data-backup-share">
        <h3 id="data-backup-share" className={styles.groupTitle}>
          Share with your DM
        </h3>
        <ShareLinkPanel character={character} />
      </section>

      <section className={styles.group} aria-labelledby="data-backup-files">
        <h3 id="data-backup-files" className={styles.groupTitle}>
          Back up and restore
        </h3>
        <div className={styles.actions}>
          <label className={styles.selectLabel} htmlFor="data-backup-scope">
            <span className={styles.selectName}>What to save</span>
            <select
              id="data-backup-scope"
              className={styles.select}
              value={saveScope}
              onChange={(e) => setSaveScope(e.target.value as SaveScope)}
              disabled={busy}
            >
              <option value="all">All my characters</option>
              <option value="one">Just this character</option>
            </select>
          </label>
          <button type="button" className={styles.button} onClick={() => void handleSave()} disabled={busy}>
            <Download size={16} aria-hidden="true" />
            {busy ? 'Working…' : 'Save to file'}
          </button>
          <button type="button" className={styles.button} onClick={openFilePicker} disabled={busy}>
            <Upload size={16} aria-hidden="true" />
            Restore from file
          </button>
        </div>
        <p className={styles.hint}>
          To use your characters on another device: Save to file here, then Restore from file there.
        </p>

        <div className={styles.settingRow}>
          <label className={styles.toggleControl}>
            <input
              type="checkbox"
              checked={autoBackupEnabled}
              onChange={(e) => handleToggle(e.target.checked)}
            />
            <span>Automatic backups in this browser: {autoBackupEnabled ? 'On' : 'Off'}</span>
          </label>
          <button
            type="button"
            className={styles.button}
            onClick={() => setShowSnapshots((v) => !v)}
            disabled={busy}
            aria-expanded={showSnapshots}
          >
            <History size={16} aria-hidden="true" />
            Restore from an automatic backup
          </button>
        </div>
        <p className={styles.hint}>
          Automatic backups keep the last few copies of all your characters in this browser only.
          Clearing site data removes them, so use Save to file for real safety.
        </p>
        <p className={backupReminder.show ? styles.reminderWarn : styles.reminder}>{reminderText}</p>

        {showSnapshots && (
          <div className={styles.snapshotList}>
            {snapshotsError && (
              <p className={styles.error} role="alert">
                {snapshotsError}
              </p>
            )}
            {!snapshotsError && snapshots.length === 0 && (
              <p className={styles.ok}>No automatic backups yet.</p>
            )}
            {snapshots.map((snap) => (
              <button
                key={snap.seq}
                type="button"
                className={styles.snapshotItem}
                onClick={() => void handleChooseSnapshot(snap.seq)}
                disabled={busy}
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span className={styles.snapshotTime}>{formatSnapshotTime(snap.exportedAt)}</span>
                <span className={styles.snapshotCount}>
                  {snap.characterCount} character{snap.characterCount !== 1 ? 's' : ''}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {status.kind !== 'idle' && (
        <p
          className={status.kind === 'error' ? styles.error : styles.ok}
          role={status.kind === 'error' ? 'alert' : 'status'}
        >
          {status.text}
          {status.kind === 'ok' && status.openId && onOpenCharacter && (
            <>
              {' '}
              <button
                type="button"
                className={styles.button}
                onClick={() => onOpenCharacter(status.openId as string)}
              >
                Open {status.openName}
              </button>
            </>
          )}
        </p>
      )}

      {restorePlan && (
        <RestoreConfirmDialog
          characterCount={restorePlan.characterCount}
          characterNames={restorePlan.characterNames}
          duplicateNames={restorePlan.duplicateNames}
          onConfirm={() => void handleConfirmRestore()}
          onCancel={() => setRestorePlan(null)}
        />
      )}
    </Card>
  );
}