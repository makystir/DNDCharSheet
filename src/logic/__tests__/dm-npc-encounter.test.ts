import { describe, it, expect } from 'vitest';
import { createCampaign, emptyDmData, activeCampaign } from '../dm-campaign';
import { generateNpc, saveNpcToJournal } from '../dm-generators';
import { addNpcToEncounter } from '../dm-npc-encounter';
import { activeEncounter, addCombatants, createEncounter, customCombatant, endEncounter, openEncounter, saveEncounter, MAX_COMBATANTS } from '../dm-encounter';
import { createSeededRng } from '../random';
import type { DmData } from '../../types/dm';

const note = { id: 'n1', title: 'Mira Vance' };
const ids = { combatant: 'c1', encounter: 'e1' };
const base = (): DmData => createCampaign(emptyDmData(), { id: 'c', name: 'T', now: 1 });
const withOpen = (data: DmData): DmData => {
  const enc = createEncounter('open', 'Ambush', 2);
  return openEncounter(saveEncounter(data, 'c', enc, 2), 'c', 'open');
};

describe('addNpcToEncounter', () => {
  it('adds to the open encounter with the stat block numbers', () => {
    const r = addNpcToEncounter(withOpen(base()), note, 'npc:guard', ids, 5, false);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const enc = activeEncounter(activeCampaign(r.data)!)!;
    expect(r.encounterName).toBe('Ambush');
    expect(r.encounterCreated).toBe(false);
    expect(enc.combatants).toHaveLength(1);
    expect(enc.combatants[0].name).toBe('Mira Vance');
    expect(enc.combatants[0].npcNoteId).toBe('n1');
    expect(enc.combatants[0].libraryKey).toBe('npc:guard');
  });

  it('reports no-encounter without changing anything unless creating is allowed', () => {
    const data = base();
    expect(addNpcToEncounter(data, note, 'npc:guard', ids, 5, false)).toEqual({ ok: false, reason: 'no-encounter' });
    const r = addNpcToEncounter(data, note, 'npc:guard', ids, 5, true);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.encounterCreated).toBe(true);
    const enc = activeEncounter(activeCampaign(r.data)!)!;
    expect(enc.id).toBe('e1');
    expect(enc.combatants).toHaveLength(1);
  });

  it('treats an ended encounter as not open', () => {
    const open = withOpen(base());
    const enc = activeEncounter(activeCampaign(open)!)!;
    const ended = saveEncounter(open, 'c', endEncounter(enc, 3), 3);
    expect(addNpcToEncounter(ended, note, 'npc:guard', ids, 5, false)).toEqual({ ok: false, reason: 'no-encounter' });
  });

  it('refuses a missing stat block, an unknown key, a duplicate and a full encounter', () => {
    const data = withOpen(base());
    expect(addNpcToEncounter(data, note, undefined, ids, 5, false)).toMatchObject({ ok: false, reason: 'error' });
    expect(addNpcToEncounter(data, note, 'npc:no-such', ids, 5, false)).toMatchObject({ ok: false, reason: 'error' });
    const first = addNpcToEncounter(data, note, 'npc:guard', ids, 5, false);
    if (!first.ok) throw new Error('expected ok');
    const again = addNpcToEncounter(first.data, note, 'npc:guard', { combatant: 'c2', encounter: 'e2' }, 6, false);
    expect(again).toMatchObject({ ok: false, reason: 'error', error: 'Mira Vance is already in Ambush.' });

    const enc = activeEncounter(activeCampaign(data)!)!;
    const filler = Array.from({ length: MAX_COMBATANTS }, (_, i) => addNpcFiller(i));
    const full = saveEncounter(data, 'c', addCombatants(enc, filler), 4);
    expect(addNpcToEncounter(full, note, 'npc:guard', ids, 5, false)).toMatchObject({ ok: false, reason: 'error' });
  });

  it('works with a note saved by saveNpcToJournal', () => {
    const npc = generateNpc(createSeededRng(3), { name: 'Mira Vance', species: 'human', role: 'guard' });
    const saved = saveNpcToJournal(withOpen(base()), 'c', npc, { npc: 'n9' }, 5, { name: 'Guard', source: 'MM', key: 'npc:guard' });
    const n = saved.data.campaigns[0].journal[0];
    const r = addNpcToEncounter(saved.data, n, n.statBlockKey, ids, 6, false);
    expect(r.ok).toBe(true);
  });
});

function addNpcFiller(i: number) {
  return customCombatant(`f${i}`, { name: `F${i}`, ac: 10, hpMax: 5, initiativeMod: 0 });
}
