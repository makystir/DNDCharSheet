// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { indexedDB } from 'fake-indexeddb';
import { addImportedCharacters, uniqueImportedName } from '../import-service';
import { exportCharacter, importFromJSON, type ImportResult } from '../export-import';
import { adoptCharacter, getActiveCharacterId, listSummaries } from '../character-manager';
import { createCharacter, getCharacter, _resetDbForTests } from '../character-store';
import { getPortraitStore, _resetPortraitDbForTests } from '../portrait-store';
import { getSnapshotStore, _resetSnapshotDbForTests } from '../snapshot-store';
import { DISMISS_STORAGE_KEY } from '../../components/assistant/dismissStore';
import type { Character } from '../../types/character';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
function pngBlob(bytes: number): Blob {
  return new Blob([new Uint8Array(bytes).fill(7)], { type: 'image/png' });
}
function hero(name: string): Character {
  return {
    ...createCharacter(name),
    level: 3,
    companions: [{ id: 'c1', creatureId: 'wolf', origin: 'pet' }],
  };
}
function toPayload(result: ImportResult) {
  if (!result.success || !result.character) throw new Error(result.error ?? 'import failed');
  return {
    character: result.character,
    portraitDataUrl: result.portraitDataUrl,
    companionPortraits: result.companionPortraits,
  };
}

beforeEach(async () => {
  _resetDbForTests();
  _resetPortraitDbForTests();
  _resetSnapshotDbForTests();
  localStorage.clear();
  for (const name of ['dnd-char-sheet', 'dnd-portraits', 'dnd-snapshots']) {
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase(name);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
  }
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
  await getSnapshotStore().init();
});

describe('uniqueImportedName', () => {
  it('keeps a name that does not collide', () => {
    expect(uniqueImportedName('Aric', ['Bran'])).toBe('Aric');
  });
  it('appends (imported), then a number, on collisions', () => {
    expect(uniqueImportedName('Aric', ['aric'])).toBe('Aric (imported)');
    expect(uniqueImportedName('Aric', ['Aric', 'Aric (imported)'])).toBe('Aric (imported 2)');
  });
});

describe('addImportedCharacters', () => {
  it('REGRESSION: export A, import the same file while A is selected -> two characters, A untouched incl. portrait', async () => {
    const a = await adoptCharacter(hero('Aric'));
    await getPortraitStore().savePortrait(a.id, pngBlob(40));
    const beforeA = JSON.stringify(await getCharacter(a.id));
    const portraitBefore = await getPortraitStore().getPortraitBlob(a.id);
    expect(portraitBefore.ok && portraitBefore.value).toBeTruthy();
    // The export round-trip (the user's exact flow), with a portrait embedded in the file.
    const exported = JSON.parse(await exportCharacter(a)) as Record<string, unknown>;
    const file = JSON.stringify({ ...exported, portrait: PNG });

    const saved = await addImportedCharacters([toPayload(importFromJSON(file))]);

    expect(saved).toHaveLength(1);
    expect(saved[0].id).not.toBe(a.id);
    expect(saved[0].id).not.toBe('');
    expect(await listSummaries()).toHaveLength(2);
    expect(JSON.stringify(await getCharacter(a.id))).toBe(beforeA);
    expect(getActiveCharacterId()).toBe(a.id);
    // Portrait: A keeps its own; the copy carries the file's portrait under its own id.
    expect(await getPortraitStore().getPortraitBlob(a.id)).toEqual(portraitBefore);
    const pn = await getPortraitStore().getPortraitBlob(saved[0].id);
    expect(pn.ok && pn.value).toBeTruthy();
  });

  it('importing the same file twice adds two separate records (no collapse onto one key)', async () => {
    const a = await adoptCharacter(hero('Aric'));
    const file = JSON.stringify({ ...a, id: a.id });
    await addImportedCharacters([toPayload(importFromJSON(file))]);
    await addImportedCharacters([toPayload(importFromJSON(file))]);
    const all = await listSummaries();
    expect(all).toHaveLength(3);
    expect(new Set(all.map((s) => s.id)).size).toBe(3);
    expect(all.map((s) => s.name).sort()).toEqual(['Aric', 'Aric (imported 2)', 'Aric (imported)']);
  });

  it('a file without a portrait does not inherit another character\'s portrait', async () => {
    const a = await adoptCharacter(hero('Aric'));
    await getPortraitStore().savePortrait(a.id, pngBlob(10));
    const portraitBefore = await getPortraitStore().getPortraitBlob(a.id);
    const other = JSON.stringify({ ...hero('Bran'), id: a.id });
    const [saved] = await addImportedCharacters([toPayload(importFromJSON(other))]);
    const p = await getPortraitStore().getPortraitBlob(saved.id);
    expect(p.ok && p.value).toBeFalsy();
    expect(await getPortraitStore().getPortraitBlob(a.id)).toEqual(portraitBefore);
  });

  it('keeps a unique name unchanged and does not change the selection', async () => {
    const a = await adoptCharacter(hero('Aric'));
    const [saved] = await addImportedCharacters([toPayload(importFromJSON(JSON.stringify(hero('Bran'))))]);
    expect(saved.name).toBe('Bran');
    expect(getActiveCharacterId()).toBe(a.id);
  });

  it('adds every character of a multi-character set as new records', async () => {
    await adoptCharacter(hero('Aric'));
    const payloads = ['Bran', 'Cora', 'Dov'].map((n) => toPayload(importFromJSON(JSON.stringify(hero(n)))));
    const saved = await addImportedCharacters(payloads);
    expect(saved.map((s) => s.name)).toEqual(['Bran', 'Cora', 'Dov']);
    expect(await listSummaries()).toHaveLength(4);
  });

  it('does not share per-character keyed state (assistant dismissals, companion ids) with the source', async () => {
    const a = await adoptCharacter(hero('Aric'));
    const dismissals = JSON.stringify({ [a.id]: { 'some-nudge': { dismissedAt: 1 } } });
    localStorage.setItem(DISMISS_STORAGE_KEY, dismissals);
    const [saved] = await addImportedCharacters([toPayload(importFromJSON(JSON.stringify(a)))]);
    // The store is untouched, and the new id has no record in it.
    expect(localStorage.getItem(DISMISS_STORAGE_KEY)).toBe(dismissals);
    expect(Object.keys(JSON.parse(localStorage.getItem(DISMISS_STORAGE_KEY) as string))).not.toContain(saved.id);
    // Companions are copied by value: editing the copy leaves the original alone.
    expect(saved.companions).toEqual(a.companions);
    expect(saved.companions).not.toBe(a.companions);
  });

  it('a corrupt file fails at parse time and writes nothing', async () => {
    const a = await adoptCharacter(hero('Aric'));
    const before = JSON.stringify(await getCharacter(a.id));
    expect(importFromJSON('{not json').success).toBe(false);
    expect(importFromJSON(JSON.stringify({ name: 'x' })).success).toBe(false);
    expect(await listSummaries()).toHaveLength(1);
    expect(JSON.stringify(await getCharacter(a.id))).toBe(before);
  });

  it('takes the automatic snapshot BEFORE writing (it holds only the pre-import roster)', async () => {
    await adoptCharacter(hero('Aric'));
    await addImportedCharacters([toPayload(importFromJSON(JSON.stringify(hero('Bran'))))]);
    const latest = await getSnapshotStore().getLatestSnapshot();
    expect(latest.ok && latest.value?.payload.characters.map((c) => c.character.name)).toEqual(['Aric']);
  });

  it('adoptCharacter mints a fresh id for a blank-id record instead of writing to key ""', async () => {
    const one = await adoptCharacter({ ...hero('One'), id: '' });
    const two = await adoptCharacter({ ...hero('Two'), id: '' });
    expect(one.id).not.toBe('');
    expect(two.id).not.toBe(one.id);
    expect(await listSummaries()).toHaveLength(2);
  });
});
