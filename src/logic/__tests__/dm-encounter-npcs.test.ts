import { describe, it, expect } from 'vitest';
import { createCampaign, emptyDmData } from '../dm-campaign';
import { generateNpc } from '../dm-generators';
import { saveNpcToJournal } from '../dm-generators';
import { combatantFromNpc, libraryMonsters, canShowStatBlock } from '../dm-library';
import { addCombatants, createEncounter } from '../dm-encounter';
import { encounterXp } from '../dm-balance';
import { filterNpcNotes, npcNotes, saveNote, newNote } from '../dm-journal';
import { sanitizeDmData } from '../dm-sanitize';
import { createSeededRng } from '../random';
import type { DmData } from '../../types/dm';

const withNpc = (statBlock?: { name: string; source: string; key?: string }) => {
  const npc = generateNpc(createSeededRng(3), { name: 'Mira Vance', species: 'human', role: 'ferryman' });
  return saveNpcToJournal(createCampaign(emptyDmData(), { id: 'c', name: 'T', now: 1 }), 'c', npc, { npc: 'n1' }, 5, statBlock);
};
const guard = () => libraryMonsters({ customMonsters: [] }).find((m) => m.key === 'npc:guard')!;

describe('generated NPCs in an encounter', () => {
  it('builds a combatant from a Library stat block, copying its numbers and linking the note', () => {
    const note = withNpc().data.campaigns[0].journal[0];
    const c = combatantFromNpc(note, guard(), 'x1')!;
    expect(c.name).toBe('Mira Vance');
    expect(c.npcNoteId).toBe('n1');
    expect(c.libraryKey).toBe('npc:guard');
    expect(c.sourceLabel).toMatch(/^Mira Vance \(Guard, /);
    expect(c.kind).toBe('monster');
    expect(typeof c.xp).toBe('number');
    expect(canShowStatBlock(c)).toBe(true);
    const enc = addCombatants(createEncounter('e', 'E', 1), [c]);
    expect(encounterXp(enc.combatants).total.total).toBe(c.xp);
    expect(encounterXp(enc.combatants).unknown).toEqual([]);
  });

  it('uses DM-entered numbers without a stat block, and does not count it as zero XP', () => {
    const note = withNpc().data.campaigns[0].journal[0];
    const c = combatantFromNpc(note, { ac: 13, hpMax: 22, initiativeMod: 2 }, 'x2')!;
    expect(c.ac).toBe(13);
    expect(c.hp.max).toBe(22);
    expect(c.initiativeMod).toBe(2);
    expect(c.xp).toBeUndefined();
    expect(c.libraryKey).toBeUndefined();
    expect(c.sourceLabel).toBe('Mira Vance (DM-entered stats)');
    expect(canShowStatBlock(c)).toBe(false);
    const xp = encounterXp([c]);
    expect(xp.unknown).toEqual(['Mira Vance']);
    expect(xp.total.components).toEqual([]);
  });

  it('keeps the combatant intact when the note is deleted (the link is only for navigation)', () => {
    const data = withNpc().data;
    const c = combatantFromNpc(data.campaigns[0].journal[0], guard(), 'x1')!;
    const enc = addCombatants(createEncounter('e', 'E', 1), [c]);
    const journalAfterDelete = data.campaigns[0].journal.filter((n) => n.id !== 'n1');
    expect(journalAfterDelete.some((n) => n.id === enc.combatants[0].npcNoteId)).toBe(false);
    expect(enc.combatants[0].name).toBe('Mira Vance');
    expect(enc.combatants[0].hp.max).toBe(c.hp.max);
  });

  it('lists only NPC notes and filters them by title or body text', () => {
    let d = withNpc().data;
    d = saveNote(d, 'c', { ...newNote(d.campaigns[0].journal, { id: 'q', kind: 'quest', now: 2, title: 'Find Mira' }) }, 2);
    const notes = npcNotes(d.campaigns[0]);
    expect(notes.map((n) => n.id)).toEqual(['n1']);
    expect(filterNpcNotes(notes, 'mira')).toHaveLength(1);
    expect(filterNpcNotes(notes, 'human FERRYMAN')).toHaveLength(1);
    expect(filterNpcNotes(notes, 'dragon')).toHaveLength(0);
    expect(filterNpcNotes(notes, '  ')).toHaveLength(1);
  });

  it('saves the stat block key with the NPC note only when one was chosen', () => {
    expect(withNpc({ name: 'Guard', source: 'Monster Manual 2024, p.250', key: 'npc:guard' }).data.campaigns[0].journal[0].statBlockKey).toBe('npc:guard');
    expect(withNpc().data.campaigns[0].journal[0].statBlockKey).toBeUndefined();
  });
});

describe('saved data compatibility', () => {
  it('loads a save made before these fields existed unchanged', () => {
    const enc = addCombatants(createEncounter('e', 'E', 1), [combatantFromNpc({ id: 'n', title: 'A' }, guard(), 'x')!]);
    const old = JSON.parse(JSON.stringify(withNpc().data)) as DmData;
    delete (enc.combatants[0] as { npcNoteId?: string }).npcNoteId;
    old.campaigns[0].encounters = [enc];
    const loaded = sanitizeDmData(JSON.parse(JSON.stringify(old)));
    expect(loaded.campaigns[0].journal).toEqual(old.campaigns[0].journal);
    expect(loaded.campaigns[0].encounters[0].combatants[0].npcNoteId).toBeUndefined();
    expect(loaded.campaigns[0].encounters[0].combatants[0].hp).toEqual(enc.combatants[0].hp);
  });

  it('keeps valid npcNoteId and statBlockKey and drops invalid ones', () => {
    const d = withNpc({ name: 'Guard', source: 's', key: 'npc:guard' }).data;
    const c = combatantFromNpc(d.campaigns[0].journal[0], guard(), 'x')!;
    d.campaigns[0].encounters = [addCombatants(createEncounter('e', 'E', 1), [c])];
    const ok = sanitizeDmData(JSON.parse(JSON.stringify(d)));
    expect(ok.campaigns[0].journal[0].statBlockKey).toBe('npc:guard');
    expect(ok.campaigns[0].encounters[0].combatants[0].npcNoteId).toBe('n1');
    const bad = JSON.parse(JSON.stringify(d));
    bad.campaigns[0].journal[0].statBlockKey = 'bogus';
    bad.campaigns[0].encounters[0].combatants[0].npcNoteId = 7;
    const cleaned = sanitizeDmData(bad);
    expect(cleaned.campaigns[0].journal[0].statBlockKey).toBeUndefined();
    expect(cleaned.campaigns[0].encounters[0].combatants[0].npcNoteId).toBeUndefined();
  });
});