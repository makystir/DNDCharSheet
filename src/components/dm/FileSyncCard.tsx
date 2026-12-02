/**
 * Settings card for the optional file sync (storage/dm-file-sync.ts). Rendered only where the browser supports the
 * File System Access API; elsewhere the normal Export and Import are the only file tools.
 */
import { useState, useSyncExternalStore } from 'react';
import { RefreshCw } from 'lucide-react';
import type { DmApi } from './dmApi';
import { dmFileSync, type FileSync } from '../../storage/dm-file-sync';
import { dmDataToJson, dmExportFileName } from '../../storage/dm-store';
import { formatAgo } from '../../logic/dm-format';
import { clockNow } from '../../logic/dm-mode';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import styles from './dm.module.css';

interface Props {
  dm: DmApi;
  onNotify: (text: string) => void;
  /** Hands the file's text to the normal import (which asks first and downloads a backup). */
  onLoad: (json: string) => void;
  /** For tests. */
  sync?: FileSync;
}

const STATUS_TEXT = {
  unsupported: 'Not available in this browser.',
  off: 'Off.',
  'needs-permission': 'Paused: the browser needs your permission again to write to the file.',
  ready: 'On. Changes are saved to the file a few seconds after you make them.',
  writing: 'Saving...',
  conflict: 'Paused: the file was changed somewhere else.',
  error: 'Paused after an error.',
} as const;

export function FileSyncCard({ dm, onNotify, onLoad, sync = dmFileSync() }: Props) {
  const state = useSyncExternalStore(sync.subscribe, sync.getState);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const [now] = useState(clockNow);
  const json = () => dmDataToJson(dm.data);

  const load = async () => {
    const text = await sync.readFile();
    if (text === null) {
      onNotify('Could not read the file.');
      return;
    }
    onLoad(text);
  };

  return (
    <Card>
      <SectionHeader icon={RefreshCw} title="Save to a file automatically" />
      <div className={styles.stack}>
        <p className={styles.muted}>
          Pick a file once (for example in a folder your cloud drive keeps in step between computers) and the app saves your DM
          data to it after every change. The app never reads the file by itself: use <strong>Load from the file</strong> on the other
          computer, which imports it the usual way. If the file was changed somewhere else since this browser last saved it, saving
          stops until you choose what to do. Only some browsers (such as Chrome and Edge on a computer) can do this.
        </p>
        <p aria-live="polite" data-testid="file-sync-status">
          <strong>{state.fileName ? `${state.fileName}: ` : ''}</strong>
          {STATUS_TEXT[state.status]}
          {state.lastWrittenAt !== null && state.status !== 'off' && <span className={styles.muted}> Last saved {formatAgo(state.lastWrittenAt, now)}.</span>}
        </p>
        {state.message && state.status !== 'ready' && (
          <p role="alert" className={styles.error}>
            {state.message}
          </p>
        )}
        <div className={styles.row}>
          {state.status === 'off' && (
            <button
              type="button"
              className={styles.btn}
              onClick={async () => {
                if (await sync.choose(json(), dmExportFileName(new Date()))) onNotify('Saving to the file is on.');
              }}
            >
              Choose a file
            </button>
          )}
          {state.status === 'needs-permission' && (
            <button type="button" className={styles.btnPrimary} onClick={() => void sync.reconnect()}>
              Allow saving to the file
            </button>
          )}
          {(state.status === 'ready' || state.status === 'error') && (
            <button
              type="button"
              className={styles.btn}
              onClick={async () => {
                if (await sync.saveNow(json())) onNotify('Saved to the file.');
              }}
            >
              Save now
            </button>
          )}
          {state.status === 'conflict' && (
            <button type="button" className={styles.btnDanger} onClick={() => setConfirmOverwrite(true)}>
              Replace the file with this browser's data
            </button>
          )}
          {state.status !== 'off' && state.status !== 'unsupported' && (
            <>
              <button type="button" className={styles.btn} onClick={() => void load()}>
                Load from the file
              </button>
              <button type="button" className={styles.btn} onClick={() => void sync.stop().then(() => onNotify('Saving to the file is off. The file was left as it is.'))}>
                Stop saving to the file
              </button>
            </>
          )}
        </div>
      </div>
      {confirmOverwrite && (
        <ConfirmDialog
          title="Replace the file"
          message="The file was changed somewhere else. Replace it with the data in this browser? Whatever was saved to it elsewhere will be lost unless you load it first."
          confirmLabel="Replace the file"
          onCancel={() => setConfirmOverwrite(false)}
          onConfirm={() => {
            setConfirmOverwrite(false);
            void sync.overwrite(json()).then((ok) => ok && onNotify('Saved to the file.'));
          }}
        />
      )}
    </Card>
  );
}
