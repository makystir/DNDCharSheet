import { useRef, useState } from 'react';
import { Archive, Download, HardDrive, Settings as SettingsIcon, Upload } from 'lucide-react';
import type { DmData } from '../../types/dm';
import type { DmApi } from './dmApi';
import { dmDataToJson, dmExportFileName } from '../../storage/dm-store';
import { recordDmExport } from '../../storage/dm-backup';
import {
  estimateDmStorage,
  formatBytes,
  listSnapshots,
  readSnapshot,
  takeSnapshot,
  STORAGE_WARN_FRACTION,
} from '../../storage/dm-snapshots';
import { formatAgo } from '../../logic/dm-format';
import { clockNow } from '../../logic/dm-mode';
import { downloadJson } from './downloadJson';
import { parseDmData } from '../../logic/dm-sanitize';
import { Card } from '../shared/Card';
import { CalculatedValue } from '../shared/CalculatedValue';
import { SectionHeader } from '../shared/SectionHeader';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { FileSyncCard } from './FileSyncCard';
import { CampaignPackDialog } from './CampaignPackDialog';
import { dmFileSync, isFileSyncSupported } from '../../storage/dm-file-sync';
import styles from './dm.module.css';

interface DmSettingsPageProps {
  dm: DmApi;
  theme: 'dark' | 'light';
  onThemeToggle: () => void;
  onTurnOff: () => void;
  onNotify: (text: string) => void;
  /** Called after a successful export so the shell can refresh its backup reminder. */
  onExported?: () => void;
}

/** DM mode settings: theme, leaving DM mode, and a file backup of the DM data. */
export function DmSettingsPage({ dm, theme, onThemeToggle, onTurnOff, onNotify, onExported }: DmSettingsPageProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<DmData | null>(null);
  // True while the pending import came from the synced file (its version is then taken as seen).
  const [pendingFromFile, setPendingFromFile] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState(listSnapshots);
  const [restoring, setRestoring] = useState<number | null>(null);
  const [packOpen, setPackOpen] = useState(false);
  const [now] = useState(clockNow);
  // Re-read after every data change, since saving can change the size. (Cheap: one pass over a few keys.)
  const storage = estimateDmStorage();
  const nextTheme = theme === 'dark' ? 'light' : 'dark';

  const downloadExport = () => {
    downloadJson(dmExportFileName(new Date()), dmDataToJson(dm.data));
    recordDmExport();
    onExported?.();
  };
  const exportData = () => {
    downloadExport();
    onNotify('Dungeon Master data exported.');
  };
  // Replacing everything is the one step that cannot be undone, so the current data is downloaded first.
  const replaceWithImport = (incoming: DmData) => {
    const hasData = dm.data.campaigns.length > 0;
    if (hasData) {
      try {
        downloadExport();
      } catch {
        setPending(null);
        setError('Could not save a backup of your current data, so nothing was replaced. Export it first, then import again.');
        return;
      }
    }
    void takeSnapshot(dm.data, 'Before import', Date.now()).then(() => setSnapshots(listSnapshots()));
    dm.replace(incoming);
    if (pendingFromFile) void dmFileSync().acceptFileVersion();
    setPendingFromFile(false);
    setPending(null);
    onNotify(hasData ? 'Dungeon Master data imported. Your previous data was downloaded as a backup.' : 'Dungeon Master data imported.');
  };

  const onFile = async (file: File | undefined) => {
    setError(null);
    if (!file) return;
    const parsed = parseDmData(await file.text());
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setPendingFromFile(false);
    setPending(parsed.data);
  };

  const onSyncedFile = (text: string) => {
    setError(null);
    const parsed = parseDmData(text);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setPendingFromFile(true);
    setPending(parsed.data);
  };

  return (
    <div className={styles.page}>
      <h1 className={styles.pageTitle}>Settings</h1>

      <Card>
        <SectionHeader icon={SettingsIcon} title="Appearance and mode" />
        <div className={styles.stack}>
          <div className={styles.settingRow}>
            <span className={styles.settingLabel}>
              <span className={styles.settingName}>Theme</span>
              <span className={styles.muted}>Currently {theme === 'dark' ? 'Dark' : 'Light'}</span>
            </span>
            <button type="button" className={styles.btn} onClick={onThemeToggle} aria-label={`Switch to ${nextTheme} theme`}>
              Switch to {nextTheme === 'dark' ? 'Dark' : 'Light'}
            </button>
          </div>
          <div className={styles.settingRow}>
            <span className={styles.settingLabel}>
              <span className={styles.settingName}>Dungeon Master mode</span>
              <span className={styles.muted}>
                Turn it off to go back to the player sheet. Your campaigns stay saved on this device.
              </span>
            </span>
            <button type="button" className={styles.btn} onClick={onTurnOff}>
              Turn off DM mode
            </button>
          </div>
        </div>
      </Card>

      <Card>
        <SectionHeader icon={HardDrive} title="Storage" />
        <div className={styles.stack} data-testid="storage-meter">
          <p className={styles.muted}>
            An estimate of the space your Dungeon Master data uses in this browser, against a nominal 5 MB. Browsers differ,
            so the real limit may be higher or lower.
          </p>
          <meter
            className={styles.meter}
            min={0}
            max={1}
            low={STORAGE_WARN_FRACTION}
            high={STORAGE_WARN_FRACTION}
            optimum={0}
            value={Math.min(1, storage.fraction)}
            aria-label="Storage used"
          />
          <span>
            <CalculatedValue
              label="Storage used"
              breakdown={{
                total: storage.totalBytes,
                components: storage.keys.map((k) => ({ label: `${k.key} (bytes, 2 per character)`, value: k.bytes })),
                note: `${formatBytes(storage.totalBytes)} of ${formatBytes(storage.budgetBytes)}`,
              }}
            >
              {formatBytes(storage.totalBytes)}
            </CalculatedValue>{' '}
            of {formatBytes(storage.budgetBytes)} ({Math.round(storage.fraction * 100)}%)
          </span>
          {storage.warn && (
            <p className={styles.error} role="alert">
              Storage is getting full. Export your data and delete campaigns or custom monsters you no longer need.
            </p>
          )}
        </div>
      </Card>
      <Card>
        <SectionHeader icon={Archive} title="Snapshots" />
        <div className={styles.stack}>
          <p className={styles.muted}>
            The app keeps up to 3 compressed copies of your data in this browser, taken before an import or a campaign
            delete, or when you ask. They share the browser's storage, so keep a file backup too.
          </p>
          <div className={styles.row}>
            <button
              type="button"
              className={styles.btn}
              onClick={() => {
                void takeSnapshot(dm.data, 'Manual snapshot', Date.now()).then((ok) => {
                  setSnapshots(listSnapshots());
                  onNotify(ok ? 'Snapshot saved.' : 'Could not keep a snapshot (nothing to save, no gzip support, or storage is full). Export a file instead.');
                });
              }}
            >
              Take snapshot now
            </button>
          </div>
          {snapshots.length === 0 ? (
            <p className={styles.muted}>No snapshots yet.</p>
          ) : (
            <ul className={styles.campaignList} aria-label="Snapshots">
              {[...snapshots].reverse().map((s, shown) => {
                const index = snapshots.length - 1 - shown;
                return (
                  <li key={`${s.at}-${index}`} className={styles.snapshotItem}>
                    <span>
                      <span className={styles.campaignName}>{s.label}</span>
                      <span className={styles.muted}> · {formatAgo(s.at, now)}</span>
                    </span>
                    <span className={styles.row}>
                      <button type="button" className={styles.btn} onClick={() => setRestoring(index)} aria-label={`Restore snapshot ${s.label}`}>
                        Restore
                      </button>
                      <button
                        type="button"
                        className={styles.btn}
                        aria-label={`Download snapshot ${s.label}`}
                        onClick={() => {
                          void readSnapshot(index).then((data) => {
                            if (data) downloadJson(dmExportFileName(new Date(s.at)), dmDataToJson(data));
                            else onNotify('Could not read that snapshot.');
                          });
                        }}
                      >
                        Download
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Card>
      <Card>
        <SectionHeader icon={Download} title="Back up your campaigns" />
        <div className={styles.stack}>
          <p className={styles.muted}>
            Campaigns, notes and party snapshots are stored in this browser only. Export a file now and then, and keep it
            somewhere safe. Importing a file replaces everything saved here.
          </p>
          <div className={styles.row}>
            <button type="button" className={styles.btn} onClick={exportData}>
              <Download size={16} aria-hidden="true" /> Export DM data
            </button>
            <button type="button" className={styles.btn} onClick={() => fileRef.current?.click()}>
              <Upload size={16} aria-hidden="true" /> Import DM data
            </button>
            <button
              type="button"
              className={styles.btn}
              onClick={() => setPackOpen(true)}
              title="Open the dialog that adds a campaign pack written by Claude to your open campaign, or to a new one. Nothing is replaced."
            >
              <Upload size={16} aria-hidden="true" /> Import campaign pack
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                void onFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
        </div>
      </Card>

      {isFileSyncSupported() && <FileSyncCard dm={dm} onNotify={onNotify} onLoad={onSyncedFile} />}

      {packOpen && <CampaignPackDialog dm={dm} onNotify={onNotify} onClose={() => setPackOpen(false)} />}
      {restoring !== null && (
        <ConfirmDialog
          title="Restore snapshot"
          message="Replace everything saved here with this snapshot? A snapshot of your current data is kept first."
          confirmLabel="Restore"
          onCancel={() => setRestoring(null)}
          onConfirm={() => {
            const index = restoring;
            setRestoring(null);
            void readSnapshot(index).then(async (data) => {
              if (!data) {
                onNotify('Could not read that snapshot.');
                return;
              }
              await takeSnapshot(dm.data, 'Before restore', Date.now());
              dm.replace(data);
              setSnapshots(listSnapshots());
              onNotify('Snapshot restored.');
            });
          }}
        />
      )}
      {pending && (
        <ConfirmDialog
          title="Replace Dungeon Master data"
          message={`Replace everything saved here with the file? It holds ${pending.campaigns.length} ${pending.campaigns.length === 1 ? 'campaign' : 'campaigns'}. A backup file of your current campaigns is downloaded first.`}
          confirmLabel="Replace"
          onCancel={() => {
            setPending(null);
            setPendingFromFile(false);
          }}
          onConfirm={() => {
            replaceWithImport(pending);
          }}
        />
      )}
    </div>
  );
}
