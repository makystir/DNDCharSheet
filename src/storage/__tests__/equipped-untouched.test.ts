// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { indexedDB } from 'fake-indexeddb';
import { addImportedCharacters } from '../import-service';
import { exportToJSON, importFromJSON } from '../export-import';
import { createCharacter, getCharacter, saveCharacter, _resetDbForTests } from '../character-store';
import { _resetPortraitDbForTests } from '../portrait-store';
import { _resetSnapshotDbForTests, getSnapshotStore } from '../snapshot-store';
import type { Character } from '../../types/character';

// Existing and imported characters keep their equipped states: nothing re-runs the wizard's auto-equip.
function fighter(name: string, equipped?: Character['equipped']): Character {
  return {
    ...createCharacter(name),
    classes: [{ id: 'fighter', level: 1 }],
    inventory: [
      { id: 'ls', kind: 'weapon', catalogId: 'longsword', quantity: 1 },
      { id: 'cm', kind: 'armor', catalogId: 'chain-mail', quantity: 1 },
      { id: 'sh', kind: 'armor', catalogId: 'shield', quantity: 1 },
    ],
    ...(equipped ? { equipped } : {}),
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

describe('equipped states are not changed outside the wizard', () => {
  it('importing one file keeps nothing-equipped and some-equipped exactly as saved', () => {
    const bare = importFromJSON(exportToJSON(fighter('Bare')));
    expect(bare.character?.equipped).toBeUndefined();
    const partial = importFromJSON(exportToJSON(fighter('Partial', { weaponItemIds: ['ls'] })));
    expect(partial.character?.equipped).toEqual({ weaponItemIds: ['ls'] });
  });

  it('importing several characters keeps each one\u2019s equipped state', async () => {
    const payloads = [fighter('One'), fighter('Two', { armorItemId: 'cm', weaponItemIds: [] })].map((c) => {
      const r = importFromJSON(exportToJSON(c));
      return { character: r.character as Character };
    });
    const saved = await addImportedCharacters(payloads);
    expect(saved[0].equipped).toBeUndefined();
    expect(saved[1].equipped).toEqual({ armorItemId: 'cm', weaponItemIds: [] });
    expect((await getCharacter(saved[0].id))?.equipped).toBeUndefined();
    expect((await getCharacter(saved[1].id))?.equipped).toEqual({ armorItemId: 'cm', weaponItemIds: [] });
  });

  it('saving and loading a stored character does not auto-equip its weapons or armor', async () => {
    const saved = await saveCharacter(fighter('Stored'));
    const loaded = await getCharacter(saved.id);
    expect(loaded?.equipped).toBeUndefined();
    expect(loaded?.inventory).toHaveLength(3);
  });
});