import { describe, it, expect, beforeEach, afterEach, vi, type Mock } from 'vitest';
import { indexedDB } from 'fake-indexeddb';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DataBackupCard } from '../DataBackupCard';
import { getSnapshotStore, _resetSnapshotDbForTests } from '../../../storage/snapshot-store';
import { takeSnapshot } from '../../../storage/snapshot-service';
import * as exportImport from '../../../storage/export-import';
import * as restoreService from '../../../storage/restore-service';
import * as backupService from '../../../storage/backup-service';
import { adoptCharacter, listSummaries } from '../../../storage/character-manager';
import { isAutoBackupEnabled, AUTO_BACKUP_ENABLED_KEY } from '../../../storage/snapshot-settings';
import { createCharacter, _resetDbForTests, deleteCharacter } from '../../../storage/character-store';
import { _resetPortraitDbForTests } from '../../../storage/portrait-store';
import type { Character } from '../../../types/character';
import type { ImportPayload } from '../../../storage/import-service';

/**
 * DataBackupCard tests (B3 auto-backup §5). Uses fake-indexeddb under jsdom and
 * the real storage layer bound to this app's async manager.
 *
 * Covers: the card renders; the toggle persists via snapshot-settings;
 * "Save to file" (default All my characters) calls the backup path; and the restore list routes a
 * chosen snapshot through restoreFromSnapshot/commitSnapshotRestore and calls
 * onRestored.
 */

// Mint a real character id via the store factory (the live app's creation
// flows all build on this), then name it — an empty id is never a valid record.
function makeCharacter(name: string): Character {
  return { ...createCharacter(name), level: 1 };
}

function baseProps(over: { onRestored?: Mock<() => void> } = {}) {
  return {
    character: makeCharacter('Current'),
    onImport: vi.fn(async (ps: ImportPayload[]) => ps.map((p) => ({ ...p.character, id: 'adopted-id' }))),
    onRestored: vi.fn<() => void>(),
    ...over,
  };
}

function jsonFile(content: string, name = 'data.json'): File {
  return new File([content], name, { type: 'application/json' });
}

const FILE_INPUT = 'Choose a file to restore';

async function resetAllDbs(): Promise<void> {
  _resetSnapshotDbForTests();
  _resetDbForTests();
  _resetPortraitDbForTests();
  for (const name of ['dnd-snapshots', 'dnd-char-sheet', 'dnd-portraits']) {
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase(name);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
  }
}

beforeEach(async () => {
  await resetAllDbs();
  localStorage.clear();
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  await getSnapshotStore().init();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('DataBackupCard', () => {
  it('renders the card with its controls', () => {
    render(<DataBackupCard {...baseProps()} />);
    expect(screen.getByText('Data & Backup')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Automatic backups in this browser/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save to file' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Restore from file' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Restore from an automatic backup' })).toBeInTheDocument();
    // Never backed up in a fresh store.
    expect(screen.getByText('Last backed up: never')).toBeInTheDocument();
  });

  it('persists the toggle via snapshot-settings', async () => {
    const user = userEvent.setup();
    render(<DataBackupCard {...baseProps()} />);

    const toggle = screen.getByRole('checkbox', { name: /Automatic backups in this browser: On/ });
    expect(toggle).toBeChecked(); // default ON

    await user.click(toggle);
    expect(toggle).not.toBeChecked();
    expect(isAutoBackupEnabled()).toBe(false);
    expect(localStorage.getItem(AUTO_BACKUP_ENABLED_KEY)).toBe('false');

    await user.click(toggle);
    expect(isAutoBackupEnabled()).toBe(true);
  });

  it('"Save to file" with All my characters (the default) calls the backup path', async () => {
    await adoptCharacter(makeCharacter('Hero'));

    const assembleSpy = vi.spyOn(backupService, 'assembleBackup');
    const downloadSpy = vi.spyOn(backupService, 'downloadBackup');
    // jsdom cannot navigate to a blob URL; stub the anchor click the download uses.
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const user = userEvent.setup();

    render(<DataBackupCard {...baseProps()} />);
    await user.click(screen.getByRole('button', { name: 'Save to file' }));

    await waitFor(() => {
      expect(assembleSpy).toHaveBeenCalledTimes(1);
      expect(downloadSpy).toHaveBeenCalledTimes(1);
    });
    expect(anchorClick).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/Saved a backup file with 1 character\./)).toBeInTheDocument();
    //— 1 character saved\./)).toBeInTheDocument();
  });

  it('routes a chosen snapshot through restore and calls onRestored', async () => {
    // Seed + snapshot, then delete live so a restore re-adds the character.
    const seeded = await adoptCharacter(makeCharacter('Ghost'));
    await takeSnapshot(getSnapshotStore());
    await deleteCharacter(seeded.id);

    const restoreSpy = vi.spyOn(restoreService, 'restoreCharacters');
    const onRestored = vi.fn();
    const user = userEvent.setup();

    render(<DataBackupCard {...baseProps({ onRestored })} />);

    // Reveal the snapshot list, then choose the snapshot.
    await user.click(screen.getByRole('button', { name: 'Restore from an automatic backup' }));
    const snapshotButton = await screen.findByText(/1 character/, { selector: 'span' });
    await user.click(snapshotButton);

    // Confirm dialog -> Restore.
    await waitFor(() => {
      expect(screen.getByText(/Restore 1 character\?/)).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: 'Restore' }));

    await waitFor(() => {
      expect(restoreSpy).toHaveBeenCalledTimes(1);
      expect(onRestored).toHaveBeenCalledTimes(1);
    });

    const summaries = await listSummaries();
    expect(summaries.length).toBe(1);
    expect(summaries[0].name).toBe('Ghost');
  });

  it('has the Share and Back up sections, the scope dropdown defaults to All, and no removed controls', () => {
    render(<DataBackupCard {...baseProps()} />);
    expect(screen.getByRole('heading', { name: 'Share with your DM' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Back up and restore' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy link for my DM' })).toBeInTheDocument();
    const scope = screen.getByRole('combobox', { name: 'What to save' }) as HTMLSelectElement;
    expect(scope.value).toBe('all');
    expect(Array.from(scope.options).map((o) => o.textContent)).toEqual(['All my characters', 'Just this character']);
    expect(screen.getByText('To use your characters on another device: Save to file here, then Restore from file there.')).toBeInTheDocument();
    for (const gone of [/Export/, /Download full backup/, /Import from file/, /Restore from backup file/, /Move to another device/, /transfer/i, /Short card/i, /read-only link/i]) {
      expect(screen.queryByRole('button', { name: gone })).toBeNull();
    }
    expect(screen.queryByRole('checkbox', { name: /Short card/i })).toBeNull();
  });

  it('Save to file with Just this character exports the open character with name and date in the file name', async () => {
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    const assembleSpy = vi.spyOn(backupService, 'assembleBackup');
    const props = { ...baseProps(), character: { ...makeCharacter('Aric the Bold') } };
    const user = userEvent.setup();
    render(<DataBackupCard {...props} />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'What to save' }), 'Just this character');
    await user.click(screen.getByRole('button', { name: 'Save to file' }));
    expect(await screen.findByText(/Saved .Aric the Bold. to a file\./)).toBeInTheDocument();
    expect(names).toHaveLength(1);
    expect(names[0]).toMatch(/^Aric_the_Bold_\d{8}-\d{4}\.json$/);
    expect(assembleSpy).not.toHaveBeenCalled();
  });

  it('Save to file with All my characters writes a dnd-backup file holding every character', async () => {
    await adoptCharacter(makeCharacter('Alpha'));
    await adoptCharacter(makeCharacter('Beta'));
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    const blobs: Blob[] = [];
    vi.mocked(URL.createObjectURL).mockImplementation((b) => {
      blobs.push(b as Blob);
      return 'blob:test';
    });
    const user = userEvent.setup();
    render(<DataBackupCard {...baseProps()} />);
    await user.click(screen.getByRole('button', { name: 'Save to file' }));
    expect(await screen.findByText(/Saved a backup file with 2 characters\./)).toBeInTheDocument();
    expect(names[0]).toMatch(/^dnd-backup_\d{8}-\d{4}\.json$/);
    const payload = JSON.parse(await blobs[0].text()) as { version: number; characterCount: number; characters: unknown[] };
    expect(payload.version).toBe(1);
    expect(payload.characterCount).toBe(2);
    expect(payload.characters).toHaveLength(2);
  });
  it('Just this character calls exportToFile with the character and its id', async () => {
    const exportSpy = vi.spyOn(exportImport, 'exportToFile').mockResolvedValue();
    const props = baseProps();
    const user = userEvent.setup();
    render(<DataBackupCard {...props} />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'What to save' }), 'Just this character');
    await user.click(screen.getByRole('button', { name: 'Save to file' }));
    await waitFor(() => expect(exportSpy).toHaveBeenCalledWith(props.character, props.character.id));
  });
  it('imports a single-character file as a new character', async () => {
    const props = baseProps();
    const user = userEvent.setup();
    render(<DataBackupCard {...props} />);
    const single = JSON.stringify({ ...makeCharacter('Solo'), id: 'old' });
    await user.upload(screen.getByLabelText(FILE_INPUT), jsonFile(single));
    await waitFor(() => expect(props.onImport).toHaveBeenCalledTimes(1));
    expect(props.onImport.mock.calls[0][0][0].character.name).toBe('Solo');
    expect(props.onImport.mock.calls[0][0][0].character.id).toBe('');
    expect(await screen.findByText(/Added 1 character.*Solo.*current character is unchanged/)).toBeInTheDocument();
    expect(props.onRestored).not.toHaveBeenCalled();
  });

  it('offers an Open button for the imported character and does not switch by itself', async () => {
    const onOpenCharacter = vi.fn();
    const props = { ...baseProps(), onOpenCharacter };
    const user = userEvent.setup();
    render(<DataBackupCard {...props} />);
    await user.upload(screen.getByLabelText(FILE_INPUT), jsonFile(JSON.stringify(makeCharacter('Solo'))));
    const open = await screen.findByRole('button', { name: 'Open Solo' });
    expect(onOpenCharacter).not.toHaveBeenCalled();
    await user.click(open);
    expect(onOpenCharacter).toHaveBeenCalledWith('adopted-id');
  });

  it('a corrupt file shows an error and imports nothing', async () => {
    const props = baseProps();
    const user = userEvent.setup();
    render(<DataBackupCard {...props} />);
    await user.upload(screen.getByLabelText(FILE_INPUT), jsonFile('{broken'));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(props.onImport).not.toHaveBeenCalled();
  });

  it('a full-backup file shows the confirm dialog, then restores and calls onRestored', async () => {
    await adoptCharacter(makeCharacter('Alpha'));
    await adoptCharacter(makeCharacter('Beta'));
    const assembled = await backupService.assembleBackup();
    if (!assembled.ok) throw new Error('assemble failed');
    const json = JSON.stringify(assembled.payload);

    const props = baseProps();
    const user = userEvent.setup();
    render(<DataBackupCard {...props} />);
    await user.upload(screen.getByLabelText(FILE_INPUT), jsonFile(json));

    expect(await screen.findByText(/Restore 2 characters\?/)).toBeInTheDocument();
    expect(screen.getByText(/Alpha/)).toBeInTheDocument();
    expect(screen.getByText(/Beta/)).toBeInTheDocument();
    // Existing names are called out as duplicates.
    expect(screen.getByRole('dialog').textContent).toMatch(/already exist/i);
    expect(props.onImport).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Restore' }));
    await waitFor(() => expect(props.onRestored).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/Restored 2 characters\./)).toBeInTheDocument();

    const summaries = await listSummaries();
    expect(summaries).toHaveLength(4);
    expect(props.onImport).not.toHaveBeenCalled();
  });

  it('cancelling the backup confirm changes nothing', async () => {
    await adoptCharacter(makeCharacter('Alpha'));
    const assembled = await backupService.assembleBackup();
    if (!assembled.ok) throw new Error('assemble failed');
    const props = baseProps();
    const user = userEvent.setup();
    render(<DataBackupCard {...props} />);
    await user.click(screen.getByRole('button', { name: 'Restore from file' }));
    await user.upload(
      screen.getByLabelText(FILE_INPUT),
      jsonFile(JSON.stringify(assembled.payload)),
    );
    await screen.findByText(/Restore 1 character\?/);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(props.onRestored).not.toHaveBeenCalled();
    expect(await listSummaries()).toHaveLength(1);
  });

  it.each([
    ['malformed JSON', '{not json'],
    ['wrong shape', JSON.stringify({ foo: 'bar' })],
    ['newer-version backup', JSON.stringify({ version: 99, characters: [{}] })],
    ['empty backup', JSON.stringify({ version: 1, characters: [] })],
  ])('an invalid file (%s) shows an alert and changes nothing', async (_label, content) => {
    const props = baseProps();
    const user = userEvent.setup();
    render(<DataBackupCard {...props} />);
    await user.upload(screen.getByLabelText(FILE_INPUT), jsonFile(content));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(props.onImport).not.toHaveBeenCalled();
    expect(props.onRestored).not.toHaveBeenCalled();
    expect(await listSummaries()).toHaveLength(0);
  });

  it.each([
    ['malformed JSON', '{not json'],
    ['a backup whose character entries are corrupt', JSON.stringify({ version: 1, characters: [{}] })],
  ])('a bad file (%s) leaves the existing roster untouched', async (_label, content) => {
    await adoptCharacter(makeCharacter('Keeper'));
    const before = await listSummaries();
    expect(before).toHaveLength(1);

    const props = baseProps();
    const user = userEvent.setup();
    render(<DataBackupCard {...props} />);
    await user.upload(screen.getByLabelText(FILE_INPUT), jsonFile(content));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(props.onImport).not.toHaveBeenCalled();
    expect(props.onRestored).not.toHaveBeenCalled();
    const after = await listSummaries();
    expect(after).toHaveLength(1);
    expect(after[0].id).toBe(before[0].id);
  });

  it('can re-choose the same file after an error', async () => {
    const props = baseProps();
    const user = userEvent.setup();
    render(<DataBackupCard {...props} />);
    const input = screen.getByLabelText(FILE_INPUT) as HTMLInputElement;
    const bad = jsonFile('{nope');
    await user.upload(input, bad);
    await screen.findByRole('alert');
    expect(input.value).toBe('');
    await user.upload(input, bad);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('an old single-character export file (with an id and a portrait field) is added as a new character', async () => {
    const props = baseProps();
    const user = userEvent.setup();
    render(<DataBackupCard {...props} />);
    const oldExport = { ...makeCharacter('Old Export'), id: 'c-from-another-device', portrait: '' };
    await user.upload(screen.getByLabelText(FILE_INPUT), jsonFile(JSON.stringify(oldExport, null, 2), 'Old_Export_20240131-1409.json'));
    await waitFor(() => expect(props.onImport).toHaveBeenCalledTimes(1));
    const imported = props.onImport.mock.calls[0][0][0].character;
    expect(imported.name).toBe('Old Export');
    expect(imported.id).toBe('');
  });

  it('an old version-1 full backup file is accepted and listed before anything is added', async () => {
    const props = baseProps();
    const user = userEvent.setup();
    render(<DataBackupCard {...props} />);
    const oldBackup = {
      version: 1,
      exportedAt: '2024-01-31T14:09:00.000Z',
      characterCount: 1,
      characters: [{ id: 'old-1', character: makeCharacter('Old Hero'), portrait: '' }],
    };
    await user.upload(screen.getByLabelText(FILE_INPUT), jsonFile(JSON.stringify(oldBackup), 'dnd-backup_20240131-1409.json'));
    expect(await screen.findByText(/Restore 1 character\?/)).toBeInTheDocument();
    expect(screen.getByText(/Old Hero/)).toBeInTheDocument();
    expect(await listSummaries()).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Restore' }));
    await waitFor(() => expect(props.onRestored).toHaveBeenCalledTimes(1));
    expect((await listSummaries()).map((c) => c.name)).toEqual(['Old Hero']);
  });
});
