import { useEffect, useState } from 'react';
import type { Character } from '../../types/character';
import { exportToFile } from '../../storage/export-import';
import { DATA_BACKUP_HASH, DATA_BACKUP_LINK_TEXT } from '../../logic/data-backup';
import { Button } from './Button';
import styles from './SaveStatusBanner.module.css';

export type SaveState = 'idle' | 'saved' | 'failed';

export interface SaveStatusBannerProps {
  state: SaveState;
  /** The in-memory character, exported when a save has failed. */
  character: Character | null;
  /** Increments on every successful save so the quiet indicator re-shows. */
  savedTick: number;
}

/** How long the quiet "Saved" tick stays visible. */
const SAVED_VISIBLE_MS = 2000;

/**
 * Save feedback (UX report P2). On a failed save a persistent alert tells the
 * player their changes are NOT stored and offers a one-tap export of the
 * in-memory character; after a successful save a small "Saved" tick shows
 * briefly (polite live region). No game mechanics.
 */
export function SaveStatusBanner({ state, character, savedTick }: SaveStatusBannerProps) {
  const [showSaved, setShowSaved] = useState(false);
  const [exportError, setExportError] = useState(false);

  // Brief quiet indicator after each successful save. The state updates are the
  // sanctioned timer/prop reconciliation (same pattern as Toast.tsx).
  useEffect(() => {
    if (savedTick === 0) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShowSaved(true);
    const t = setTimeout(() => setShowSaved(false), SAVED_VISIBLE_MS);
    return () => clearTimeout(t);
  }, [savedTick]);

  const handleExport = async () => {
    if (!character) return;
    setExportError(false);
    try {
      await exportToFile(character, character.id);
    } catch {
      setExportError(true);
    }
  };

  if (state === 'failed') {
    return (
      <div className={styles.banner} role="alert">
        <span className={styles.message}>
          Changes are not being saved on this device. This can happen in a private window or when the
          browser storage is full. Save your character to a file now so you do not lose this session.
          {exportError && ' Saving to a file failed; try again.'}
          {' '}
          <a className={styles.link} href={DATA_BACKUP_HASH}>
            {DATA_BACKUP_LINK_TEXT}
          </a>{' '}
          for every way to save and restore.
        </span>
        <Button variant="primary" onClick={() => void handleExport()} disabled={!character}>
          Save to file
        </Button>
      </div>
    );
  }

  return (
    <div className={styles.savedWrap} role="status" aria-live="polite">
      {showSaved && <span className={styles.saved}>Saved</span>}
    </div>
  );
}
