import { describe, expect, it } from 'vitest';
import type { DmData, DmImportMark } from '../../types/dm';
import { cloneCampaign, createCampaign, emptyDmData } from '../dm-campaign';
import { createEncounter, saveEncounter } from '../dm-encounter';
import { newNote, saveNote } from '../dm-journal';
import { blankCustomMonster, saveCustomMonster } from '../dm-library';
import { saveTable } from '../dm-tables';
import { parseDmData, sanitizeDmData } from '../dm-sanitize';

const NOW = 1_700_000_000_000;
const mark: DmImportMark = { packId: 'tides', entityId: 'saltmarsh', packTitle: 'Arrival', importedAt: NOW };

/** Data as an older version of the app saved it: none of the pack fields exist. */
function oldSave(): DmData {
  let d = createCampaign(emptyDmData(), { id: 'c1', name: 'Old campaign', now: NOW });
  d = saveNote(d, 'c1', { ...newNote([], { id: 'n1', kind: 'npc', now: NOW, title: 'Marta' }), body: 'Innkeeper', statBlockKey: 'npc:commoner' }, NOW);
  d = saveNote(d, 'c1', newNote(d.campaigns[0].journal, { id: 'n2', kind: 'location', now: NOW, title: 'Inn' }), NOW);
  d = saveEncounter(d, 'c1', createEncounter('e1', 'Ambush', NOW), NOW);
  d = saveCustomMonster(d, blankCustomMonster('m1', NOW), NOW);
  d = saveTable(d, 'c1', { id: 't1', name: 'Rumours', mode: 'list', rows: [{ text: 'a' }] }, NOW);
  return d;
}

describe('pack fields in saved data', () => {
  it('loads an old save without adding any pack field and round-trips through JSON', () => {
    const old = oldSave();
    const json = JSON.stringify(old);
    const loaded = parseDmData(json);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.data).toEqual(old);
    expect(JSON.parse(JSON.stringify(loaded.data))).toEqual(JSON.parse(json));
    const text = JSON.stringify(loaded.data);
    for (const key of ['imported', 'placeKind', 'parentId', 'giverId', 'leaderId', '"role"']) expect(text).not.toContain(key);
  });

  it('keeps the new optional fields on notes, monsters, encounters and tables', () => {
    let d = oldSave();
    const campaign = d.campaigns[0];
    const note = (id: string, extra: object) => ({ ...newNote(campaign.journal, { id, kind: 'note', now: NOW, title: id }), ...extra });
    d = saveNote(d, 'c1', note('place', { kind: 'location', placeKind: 'village', parentId: 'n2', imported: mark }), NOW);
    d = saveNote(d, 'c1', note('quest', { kind: 'quest', giverId: 'n1', placeId: 'n2' }), NOW);
    d = saveNote(d, 'c1', note('faction', { kind: 'faction', leaderId: 'n1' }), NOW);
    d = saveNote(d, 'c1', note('npc2', { kind: 'npc', role: 'Net mender', placeId: 'n2' }), NOW);
    d = saveCustomMonster(d, { ...blankCustomMonster('m2', NOW), imported: mark }, NOW);
    d = saveEncounter(d, 'c1', { ...createEncounter('e2', 'Fight', NOW), placeId: 'n2', notes: 'Goblins in the ditch', imported: mark }, NOW);
    d = saveTable(d, 'c1', { id: 't2', name: 'Events', mode: 'list', rows: [{ text: 'x' }], imported: mark }, NOW);
    const back = sanitizeDmData(JSON.parse(JSON.stringify(d)));
    const j = back.campaigns[0].journal;
    const get = (id: string) => j.find((n) => n.id === id);
    expect(get('place')).toMatchObject({ placeKind: 'village', parentId: 'n2', imported: mark });
    expect(get('quest')).toMatchObject({ giverId: 'n1', placeId: 'n2' });
    expect(get('faction')?.leaderId).toBe('n1');
    expect(get('npc2')).toMatchObject({ role: 'Net mender', placeId: 'n2' });
    expect(back.customMonsters.find((m) => m.id === 'm2')?.imported).toEqual(mark);
    expect(back.campaigns[0].encounters.find((e) => e.id === 'e2')).toMatchObject({ placeId: 'n2', notes: 'Goblins in the ditch', imported: mark });
    expect(back.campaigns[0].ext?.tables?.find((t) => t.id === 't2')?.imported).toEqual(mark);
    expect(back).toEqual(d);
  });

  it('drops malformed values and fields that do not fit the entry kind', () => {
    const d = oldSave();
    const raw = JSON.parse(JSON.stringify(d)) as DmData;
    const note = raw.campaigns[0].journal[1] as unknown as Record<string, unknown>;
    Object.assign(note, {
      placeKind: 'planet',
      parentId: 42,
      placeId: '',
      giverId: 'g',
      leaderId: 'l',
      role: 'r',
      imported: { packId: 'p', entityId: '', importedAt: 'x' },
    });
    const first = raw.campaigns[0].journal[0] as unknown as Record<string, unknown>;
    Object.assign(first, { placeKind: 'town', imported: 'nope', parentId: 'x'.repeat(500) });
    const out = sanitizeDmData(raw).campaigns[0].journal;
    expect(out[1]).not.toHaveProperty('placeKind');
    expect(out[1]).not.toHaveProperty('parentId');
    expect(out[1]).not.toHaveProperty('placeId');
    expect(out[1]).not.toHaveProperty('giverId');
    expect(out[1]).not.toHaveProperty('leaderId');
    expect(out[1]).not.toHaveProperty('role');
    expect(out[1]).not.toHaveProperty('imported');
    expect(out[0]).not.toHaveProperty('placeKind');
    expect(out[0]).not.toHaveProperty('parentId');
    expect(out[0]).not.toHaveProperty('imported');
  });

  it('caps the import mark and ignores marks without ids', () => {
    const d = oldSave();
    const raw = JSON.parse(JSON.stringify(d)) as DmData;
    (raw.customMonsters[0] as unknown as Record<string, unknown>).imported = {
      packId: 'p'.repeat(300),
      entityId: 'e'.repeat(300),
      packTitle: 't'.repeat(300),
      importedAt: Number.NaN,
    };
    const m = sanitizeDmData(raw).customMonsters[0].imported;
    expect(m?.packId).toHaveLength(120);
    expect(m?.entityId).toHaveLength(80);
    expect(m?.packTitle).toHaveLength(100);
    expect(m?.importedAt).toBe(0);
  });
});

describe('cloneCampaign with pack links', () => {
  it('remaps parent, place, quest giver, faction leader and encounter place to the copies', () => {
    let d = oldSave();
    const j = () => d.campaigns[0].journal;
    d = saveNote(d, 'c1', { ...newNote(j(), { id: 'q', kind: 'quest', now: NOW, title: 'Quest' }), giverId: 'n1', placeId: 'n2', parentId: 'gone' }, NOW);
    d = saveNote(d, 'c1', { ...newNote(j(), { id: 'f', kind: 'faction', now: NOW, title: 'Watch' }), leaderId: 'n1' }, NOW);
    d = saveNote(d, 'c1', { ...newNote(j(), { id: 'p', kind: 'location', now: NOW, title: 'Town' }), parentId: 'n2' }, NOW);
    d = saveEncounter(d, 'c1', { ...createEncounter('e2', 'Fight', NOW), placeId: 'n2' }, NOW);
    d = saveEncounter(d, 'c1', { ...createEncounter('e3', 'Lost', NOW), placeId: 'gone' }, NOW);
    let n = 0;
    const copy = cloneCampaign(d.campaigns[0], { newId: () => `x${++n}`, name: 'Copy', now: NOW });
    const byTitle = (t: string) => copy.journal.find((x) => x.title === t);
    expect(byTitle('Quest')?.giverId).toBe(byTitle('Marta')?.id);
    expect(byTitle('Quest')?.placeId).toBe(byTitle('Inn')?.id);
    expect(byTitle('Quest')).not.toHaveProperty('parentId');
    expect(byTitle('Watch')?.leaderId).toBe(byTitle('Marta')?.id);
    expect(byTitle('Town')?.parentId).toBe(byTitle('Inn')?.id);
    expect(copy.encounters.find((e) => e.name === 'Fight')?.placeId).toBe(byTitle('Inn')?.id);
    expect(copy.encounters.find((e) => e.name === 'Lost')).not.toHaveProperty('placeId');
    expect(byTitle('Marta')?.id).not.toBe('n1');
  });
});
