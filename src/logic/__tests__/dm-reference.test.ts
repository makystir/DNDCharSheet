import { describe, it, expect } from 'vitest';
import { createCampaign, emptyDmData, activeCampaign } from '../dm-campaign';
import { activeEncounter, createEncounter, endEncounter, openEncounter, saveEncounter } from '../dm-encounter';
import { addHazardToEncounter, bandsLabel, filterHazards, filterTraps, hazardText, trapText } from '../dm-reference';
import { DMG_HAZARDS } from '../../data/dmg-hazards';
import { DMG_TRAPS } from '../../data/dmg-traps';

const base = () => createCampaign(emptyDmData(), { id: 'c', name: 'T', now: 1 });
const ids = { combatant: 'c1', encounter: 'e1' };

describe('hazard and trap search', () => {
  it('filters by name, text and severity', () => {
    expect(filterHazards(DMG_HAZARDS, 'mold', '').map((h) => h.id)).toEqual(expect.arrayContaining(['brown-mold', 'yellow-mold']));
    expect(filterHazards(DMG_HAZARDS, '', 'nuisance').every((h) => h.bands.some((b) => b.severity === 'nuisance'))).toBe(true);
    expect(filterTraps(DMG_TRAPS, 'zzzz-none', '')).toHaveLength(0);
    expect(filterTraps(DMG_TRAPS, '', '')).toHaveLength(DMG_TRAPS.length);
  });
  it('labels bands as printed', () => {
    expect(bandsLabel('Hazard', [{ severity: 'deadly', levels: '5-10' }])).toBe('Deadly Hazard (Levels 5-10)');
  });
  it('copy text holds the name, band and rules', () => {
    const t = hazardText(DMG_HAZARDS.find((h) => h.id === 'brown-mold')!);
    expect(t).toContain('Brown Mold');
    expect(t).toContain('DC 12 Constitution');
    expect(trapText(DMG_TRAPS.find((x) => x.id === 'spiked-pit')!)).toContain('Trigger: A creature moves onto the pit');
  });
});

describe('addHazardToEncounter', () => {
  it('asks for an encounter unless creating is allowed, then adds a 0-XP combatant', () => {
    expect(addHazardToEncounter(base(), { name: 'Rolling Stone' }, 'Trap', ids, 5, false)).toEqual({ ok: false, reason: 'no-encounter' });
    const r = addHazardToEncounter(base(), { name: 'Rolling Stone' }, 'Trap', ids, 5, true);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const c = activeEncounter(activeCampaign(r.data)!)!.combatants[0];
    expect(c.name).toBe('Rolling Stone');
    expect(c.xp).toBe(0);
    expect(c.sourceLabel).toContain('Trap');
  });
  it('uses the open encounter, and treats an ended one as not open', () => {
    const open = openEncounter(saveEncounter(base(), 'c', createEncounter('o', 'Ambush', 2), 2), 'c', 'o');
    const r = addHazardToEncounter(open, { name: 'Webs' }, 'Hazard', ids, 5, false);
    expect(r.ok && r.encounterName).toBe('Ambush');
    const ended = saveEncounter(open, 'c', endEncounter(createEncounter('o', 'Ambush', 2), 3), 3);
    expect(addHazardToEncounter(ended, { name: 'Webs' }, 'Hazard', ids, 5, false)).toEqual({ ok: false, reason: 'no-encounter' });
  });
  it('needs a campaign', () => {
    const r = addHazardToEncounter(emptyDmData(), { name: 'Webs' }, 'Hazard', ids, 5, true);
    expect(r.ok).toBe(false);
  });
});
