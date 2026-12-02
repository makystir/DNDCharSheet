import { describe, it, expect } from 'vitest';
import { createCampaign, emptyDmData } from '../dm-campaign';
import { createEncounter, deleteEncounter, restoreEncounter, saveEncounter, openEncounter } from '../dm-encounter';
import { deleteNote, newNote, restoreNote, saveNote } from '../dm-journal';

describe('restoreEncounter', () => {
  const base = () => {
    let d = createCampaign(emptyDmData(), { id: 'c', name: 'C', now: 1 });
    for (const id of ['a', 'b', 'c']) d = saveEncounter(d, 'c', createEncounter(id, id, 1), 1);
    return d;
  };
  it('puts the encounter back at its old position and reopens it when it was open', () => {
    let d = openEncounter(base(), 'c', 'b');
    const enc = d.campaigns[0].encounters[1];
    d = deleteEncounter(d, 'c', 'b', 2);
    expect(d.campaigns[0].activeEncounterId).toBeNull();
    d = restoreEncounter(d, 'c', enc, 1, true, 3);
    expect(d.campaigns[0].encounters.map((e) => e.id)).toEqual(['a', 'b', 'c']);
    expect(d.campaigns[0].activeEncounterId).toBe('b');
  });
  it('does not take over another open encounter, nor duplicate', () => {
    let d = base();
    const enc = d.campaigns[0].encounters[0];
    d = deleteEncounter(d, 'c', 'a', 2);
    d = openEncounter(d, 'c', 'c');
    d = restoreEncounter(d, 'c', enc, 0, true, 3);
    expect(d.campaigns[0].activeEncounterId).toBe('c');
    expect(restoreEncounter(d, 'c', enc, 0, false, 4).campaigns[0].encounters).toHaveLength(3);
  });
});

describe('restoreNote', () => {
  it('puts a deleted note back unchanged, once', () => {
    let d = createCampaign(emptyDmData(), { id: 'c', name: 'C', now: 1 });
    d = saveNote(d, 'c', { ...newNote([], { id: 'n', kind: 'note', now: 1 }), title: 'Mira', body: 'Smith' }, 5);
    const note = d.campaigns[0].journal[0];
    d = deleteNote(d, 'c', 'n', 6);
    d = restoreNote(d, 'c', note, 7);
    expect(d.campaigns[0].journal).toEqual([note]);
    expect(restoreNote(d, 'c', note, 8).campaigns[0].journal).toHaveLength(1);
  });
});
