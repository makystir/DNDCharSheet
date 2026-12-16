import { describe, it, expect } from 'vitest';
import { createCampaign, emptyDmData } from '../dm-campaign';
import { addCombatants, createEncounter, saveEncounter } from '../dm-encounter';
import { combatantFromNpc, libraryMonsters } from '../dm-library';
import { generateNpc, savePlaceWithOwner, saveNpcToJournal } from '../dm-generators';
import { deleteNote, deleteNoteMessage, newNote, npcNotes, restoreNote, saveNote, backlinks } from '../dm-journal';
import { exportCampaignPack } from '../dm-pack-export';
import { createSeededRng } from '../random';

const journalOf = (d: ReturnType<typeof emptyDmData>) => d.campaigns[0].journal;

function seed() {
  let d = createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 });
  d = saveNpcToJournal(d, 'c', generateNpc(createSeededRng(3), { name: 'Mira Vance', species: 'human' }), { npc: 'n1' }, 5, {
    name: 'Guard',
    source: 'Monster Manual 2024, p.250',
    key: 'npc:guard',
  }).data;
  d = saveNpcToJournal(d, 'c', generateNpc(createSeededRng(4), { name: 'Tomas Reed', species: 'dwarf' }), { npc: 'n2' }, 6).data;
  d = saveNote(d, 'c', { ...newNote([], { id: 'q1', kind: 'quest', now: 7 }), title: 'Find Mira', body: 'Ask [[Mira Vance]] about the ferry.' }, 7);
  return d;
}

describe('deleting a saved NPC (journal note)', () => {
  it('removes only that note and Undo puts the identical note back at its old position', () => {
    const d = seed();
    const before = journalOf(d);
    const index = before.findIndex((n) => n.id === 'n1');
    const note = before[index];
    const gone = deleteNote(d, 'c', 'n1', 50);
    expect(journalOf(gone).map((n) => n.id)).not.toContain('n1');
    expect(npcNotes(gone.campaigns[0]).map((n) => n.id)).toEqual(['n2']);
    const back = restoreNote(gone, 'c', note, 60, index);
    expect(journalOf(back).map((n) => n.id)).toEqual(before.map((n) => n.id));
    expect(journalOf(back)[index]).toEqual(note);
    expect(journalOf(back)[index].statBlockKey).toBe('npc:guard');
    expect(journalOf(back).find((n) => n.id === 'q1')).toEqual(before.find((n) => n.id === 'q1'));
  });

  it('restoring without an index appends, and never duplicates an existing id', () => {
    const d = seed();
    const note = journalOf(d).find((n) => n.id === 'n1')!;
    const gone = deleteNote(d, 'c', 'n1', 50);
    expect(journalOf(restoreNote(gone, 'c', note, 60)).at(-1)?.id).toBe('n1');
    expect(journalOf(restoreNote(d, 'c', note, 60))).toEqual(journalOf(d));
  });

  it('counts the entries that link to the NPC in the confirmation text and leaves their text alone', () => {
    const d = seed();
    const note = journalOf(d).find((n) => n.id === 'n1')!;
    expect(backlinks(journalOf(d), note).map((n) => n.id)).toEqual(['q1']);
    const text = deleteNoteMessage(journalOf(d), note, 'Extra words.');
    expect(text).toContain('"Mira Vance"');
    expect(text).toContain('1 other entry links to it');
    expect(text.endsWith('Extra words.')).toBe(true);
    const tomas = journalOf(d).find((n) => n.id === 'n2')!;
    expect(deleteNoteMessage(journalOf(d), tomas)).not.toContain('link');
    const gone = deleteNote(d, 'c', 'n1', 50);
    expect(journalOf(gone).find((n) => n.id === 'q1')?.body).toBe('Ask [[Mira Vance]] about the ferry.');
  });

  it('keeps an encounter combatant made from the NPC (name, stat block) and only its link goes dangling; Undo makes it resolve again', () => {
    let d = seed();
    const guard = libraryMonsters(d).find((m) => m.key === 'npc:guard')!;
    const c = combatantFromNpc({ id: 'n1', title: 'Mira Vance' }, guard, 'x1')!;
    d = saveEncounter(d, 'c', addCombatants(createEncounter('e', 'Ambush', 1), [c]), 2);
    const note = journalOf(d).find((n) => n.id === 'n1')!;
    const gone = deleteNote(d, 'c', 'n1', 50);
    const kept = gone.campaigns[0].encounters[0].combatants[0];
    expect(kept).toMatchObject({ name: 'Mira Vance', npcNoteId: 'n1' });
    expect(kept.hp.max).toBe(c.hp.max);
    expect(kept.sourceLabel).toBe(c.sourceLabel);
    expect(journalOf(gone).some((n) => n.id === kept.npcNoteId)).toBe(false);
    const back = restoreNote(gone, 'c', note, 60);
    expect(journalOf(back).some((n) => n.id === kept.npcNoteId)).toBe(true);
  });

  it('deleting a generator-created owner leaves the place note untouched, and Undo restores the owner', () => {
    let d = createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 });
    const owner = generateNpc(createSeededRng(9), { name: 'Hob Marsh', species: 'halfling' });
    d = savePlaceWithOwner(d, 'c', { name: 'The Gilded Pig', kind: 'tavern' }, owner, { place: 'p1', owner: 'o1' }, 5).data;
    const place = journalOf(d).find((n) => n.id === 'p1')!;
    const ownerNote = journalOf(d).find((n) => n.id === 'o1')!;
    expect(place.body).toContain('[[Hob Marsh]]');
    const gone = deleteNote(d, 'c', 'o1', 50);
    expect(journalOf(gone).find((n) => n.id === 'p1')).toEqual(place);
    expect(journalOf(restoreNote(gone, 'c', ownerNote, 60, 0))[0]).toEqual(ownerNote);
  });

  it('a deleted NPC simply disappears from the exported campaign pack', () => {
    const d = seed();
    const withNpc = exportCampaignPack(d, 'c', { now: 100 })!;
    expect(withNpc.json).toContain('Mira Vance');
    const without = exportCampaignPack(deleteNote(d, 'c', 'n1', 50), 'c', { now: 100 })!;
    expect(without.json).toContain('Tomas Reed');
    expect(without.json).not.toContain('"Mira Vance"');
  });
});
