import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { indexedDB } from 'fake-indexeddb';
import { WelcomeScreen } from '../WelcomeScreen';
import { addImportedCharacters } from '../../../storage/import-service';
import { adoptCharacter, listSummaries } from '../../../storage/character-manager';
import { createCharacter, getCharacter, _resetDbForTests } from '../../../storage/character-store';
import { _resetPortraitDbForTests } from '../../../storage/portrait-store';
import { getSnapshotStore, _resetSnapshotDbForTests } from '../../../storage/snapshot-store';
import { CURRENT_VERSION } from '../../../types/character';

/** Wizard start screen: "Import from a file" with one or many characters, against real (fake-indexeddb) storage. */

async function wipe() {
  _resetDbForTests();
  _resetPortraitDbForTests();
  _resetSnapshotDbForTests();
  localStorage.clear();
  for (const name of ['dnd-char-sheet', 'dnd-portraits']) {
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase(name);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
  }
  await getSnapshotStore().init();
}

beforeEach(async () => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
  await wipe();
});
afterEach(async () => {
  cleanup();
  // Let the start screen's in-flight backup-list read finish before the next test deletes the databases.
  await new Promise((r) => setTimeout(r, 50));
  vi.restoreAllMocks();
});

function backupOf(names: string[]): string {
  return JSON.stringify({
    version: 1,
    exportedAt: '2026-01-02T03:04:05.000Z',
    characterCount: names.length,
    characters: names.map((n, i) => ({ id: `old-${i}`, character: { ...createCharacter(n), id: `old-${i}` }, portrait: '' })),
  });
}

function setup() {
  const onOpenImported = vi.fn();
  const onRestored = vi.fn();
  const onImport = vi.fn(addImportedCharacters);
  const { container } = render(
    <WelcomeScreen onCharacterReady={vi.fn()} onImport={onImport} onRestored={onRestored} onOpenImported={onOpenImported} />,
  );
  const pick = (text: string) => {
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File([text], 'f.json', { type: 'application/json' })] } });
  };
  return { onOpenImported, onRestored, onImport, pick };
}

describe('Import from a file on the wizard start screen', () => {
  it('shows a clear button next to the other start choices, with a plain description', () => {
    setup();
    const btn = screen.getByRole('button', { name: 'Import from a file' });
    expect(btn).toHaveAccessibleDescription(/one character or several/);
    expect(screen.getByRole('button', { name: 'Blank sheet' })).toBeInTheDocument();
  });

  it('one character: added as a new character and opened', async () => {
    const { onOpenImported, pick } = setup();
    pick(JSON.stringify({ ...createCharacter('Solo'), id: 'from-file', level: 2 }));
    await waitFor(() => expect(onOpenImported).toHaveBeenCalledTimes(1));
    const all = await listSummaries();
    expect(all.map((c) => c.name)).toEqual(['Solo']);
    expect(onOpenImported).toHaveBeenCalledWith(all[0].id);
    expect(all[0].id).not.toBe('from-file');
    expect(all[0].id).not.toBe('');
  });

  it('many characters: lists the names, imports all after confirming, opens the first', async () => {
    const { onOpenImported, onRestored, pick } = setup();
    pick(backupOf(['Aria', 'Brom', 'Cyra']));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Import 3 characters?');
    for (const n of ['Aria', 'Brom', 'Cyra']) expect(dialog).toHaveTextContent(n);
    expect(await listSummaries()).toHaveLength(0); // nothing is added before the player confirms
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    await waitFor(() => expect(onOpenImported).toHaveBeenCalledTimes(1));
    expect(onRestored).not.toHaveBeenCalled();
    const all = await listSummaries();
    expect(all.map((c) => c.name).sort()).toEqual(['Aria', 'Brom', 'Cyra']);
    const first = await getCharacter(onOpenImported.mock.calls[0][0] as string);
    expect(first?.name).toBe('Aria');
  });

  it('cancelling the list changes nothing', async () => {
    const { onOpenImported, pick } = setup();
    pick(backupOf(['Aria', 'Brom']));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await listSummaries()).toHaveLength(0);
    expect(onOpenImported).not.toHaveBeenCalled();
  });

  it('new ids never collide with existing characters, which are left untouched', async () => {
    const existing = await adoptCharacter({ ...createCharacter('Aria'), level: 4 });
    const before = JSON.stringify(await getCharacter(existing.id));
    const { onOpenImported, pick } = setup();
    // The file reuses the existing character's id and name.
    const file = JSON.parse(backupOf(['Aria', 'Brom'])) as { characters: { id: string; character: { id: string } }[] };
    file.characters[0].id = existing.id;
    file.characters[0].character.id = existing.id;
    pick(JSON.stringify(file));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    await waitFor(() => expect(onOpenImported).toHaveBeenCalledTimes(1));
    const all = await listSummaries();
    expect(all).toHaveLength(3);
    expect(new Set(all.map((c) => c.id)).size).toBe(3);
    expect(onOpenImported.mock.calls[0][0]).not.toBe(existing.id);
    expect(JSON.stringify(await getCharacter(existing.id))).toBe(before);
  });

  it('a file that is not a character file shows an error and changes nothing', async () => {
    const { onOpenImported, pick } = setup();
    pick('this is not json');
    expect(await screen.findByRole('alert')).toHaveTextContent(/Invalid JSON/);
    pick('{"hello":"world"}');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/Missing required field/));
    expect(await listSummaries()).toHaveLength(0);
    expect(onOpenImported).not.toHaveBeenCalled();
  });

  it('a file from a newer version shows the version error and changes nothing', async () => {
    const { onOpenImported, pick } = setup();
    pick(JSON.stringify({ ...createCharacter('Future'), _v: CURRENT_VERSION + 1 }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Unsupported version/);
    pick(JSON.stringify({ ...JSON.parse(backupOf(['A'])), version: 2 }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/Unsupported backup version: 2/));
    expect(await listSummaries()).toHaveLength(0);
    expect(onOpenImported).not.toHaveBeenCalled();
  });

  it('a backup whose entries are all unusable says so and opens nothing', async () => {
    const { onOpenImported, pick } = setup();
    pick(JSON.stringify({ version: 1, characters: [{ id: 'x', character: { name: '' }, portrait: '' }] }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/None of the characters in that file could be imported/);
    expect(await listSummaries()).toHaveLength(0);
    expect(onOpenImported).not.toHaveBeenCalled();
  });
});
