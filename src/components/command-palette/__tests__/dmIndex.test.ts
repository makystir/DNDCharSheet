import { describe, it, expect } from 'vitest';
import { buildDmEntities, MAX_INDEXED_BODY } from '../dmIndex';
import { buildSearchIndex, searchEntities, MAX_DM_RESULTS_PER_TYPE } from '../searchIndex';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { newNote, saveNote } from '../../../logic/dm-journal';
import { saveTable } from '../../../logic/dm-tables';
import type { DmData } from '../../../types/dm';

function fixture(): DmData {
  let d = createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 });
  const npc = { ...newNote([], { id: 'n1', kind: 'npc', now: 1 }), title: 'Mirela the smith', body: 'Forges silvered blades. Secretly owes the Zhentarim.' };
  const quest = { ...newNote([], { id: 'q1', kind: 'quest', now: 1 }), title: 'Find the lost ledger', body: 'Last seen in the harbour.' };
  d = saveNote(d, 'c', npc, 2);
  d = saveNote(d, 'c', quest, 3);
  d = saveTable(d, 'c', { id: 't1', name: 'Harbour rumours', mode: 'list', rows: [{ text: 'A ghost ship was seen' }, { text: 'Smugglers wanted' }] }, 4);
  d = { ...d, customMonsters: [{ id: 'cm', name: 'Zork the Mild', cr: '2', creatureType: 'Aberration' } as DmData['customMonsters'][number]] };
  return d;
}

const names = (q: string, index = buildSearchIndex(undefined, true, buildDmEntities(fixture()))) =>
  searchEntities(index, q).groups.flatMap((g) => g.entries.map((e) => e.entity.name));

describe('Dungeon Master search entities', () => {
  it('indexes journal entries, tables, custom monsters and built-in creatures', () => {
    const types = new Set(buildDmEntities(fixture()).map((e) => e.type));
    expect(types).toEqual(new Set(['journal', 'table', 'creature']));
  });

  it('finds a journal entry by a word in its body, and a table by a row', () => {
    expect(names('zhentarim')).toContain('Mirela the smith');
    expect(names('ghost ship')).toContain('Harbour rumours');
    expect(names('ledger')).toContain('Find the lost ledger');
  });

  it('finds creatures, built-in and custom', () => {
    expect(names('goblin').some((n) => /goblin/i.test(n))).toBe(true);
    expect(names('zork')).toContain('Zork the Mild');
  });

  it('matches whole words, not scattered letters, in a long body', () => {
    expect(names('zxq')).toEqual([]);
    expect(names('mrl smth')).not.toContain('Mirela the smith');
  });

  it('puts a name hit ahead of a body hit', () => {
    let d = fixture();
    d = saveNote(d, 'c', { ...newNote([], { id: 'n2', kind: 'note', now: 1 }), title: 'Unrelated', body: 'harbour harbour harbour' }, 5);
    d = saveNote(d, 'c', { ...newNote([], { id: 'n4', kind: 'location', now: 1 }), title: 'Harbour docks', body: 'Busy.' }, 5);
    const out = names('harbour', buildSearchIndex(undefined, true, buildDmEntities(d)));
    expect(out.indexOf('Harbour docks')).toBeLessThan(out.indexOf('Unrelated'));
  });

  it('caps each Dungeon Master type', () => {
    const groups = searchEntities(buildSearchIndex(undefined, true, buildDmEntities(fixture())), 'a').groups;
    const creatures = groups.find((g) => g.type === 'creature');
    expect(creatures?.entries.length ?? 0).toBeLessThanOrEqual(MAX_DM_RESULTS_PER_TYPE);
  });

  it('indexes only the first part of a very long body', () => {
    let d = fixture();
    const long = `${'x '.repeat(MAX_INDEXED_BODY)}tailword`;
    d = saveNote(d, 'c', { ...newNote([], { id: 'n3', kind: 'note', now: 1 }), title: 'Long', body: long }, 6);
    expect(names('tailword', buildSearchIndex(undefined, true, buildDmEntities(d)))).not.toContain('Long');
  });

  it('adds nothing in the player app', () => {
    const player = buildSearchIndex(undefined, false, buildDmEntities(fixture()));
    expect(player.some((e) => e.type === 'journal' || e.type === 'table' || e.type === 'creature')).toBe(false);
    expect(buildSearchIndex(undefined, true)).toHaveLength(buildSearchIndex(undefined, true, []).length);
  });

  it('searches only the open campaign', () => {
    let d = fixture();
    d = createCampaign(d, { id: 'c2', name: 'Other', now: 9 });
    const out = names('mirela', buildSearchIndex(undefined, true, buildDmEntities(d)));
    expect(out).not.toContain('Mirela the smith');
  });
});