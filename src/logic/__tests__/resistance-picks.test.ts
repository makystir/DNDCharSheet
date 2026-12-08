import { describe, expect, it } from 'vitest';
import type { Character, FeatSelection } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { importFromJSON } from '../../storage/export-import';
import { applyFeat, storedFeats } from '../feats';
import { characterCompleteness } from '../completeness';
import { characterDuplicateFlags, featSelectionConflicts } from '../proficiency-granted';
import { sanitizeFeatChoices } from '../origin-feats';
import {
  allResistances,
  applyBoonResistances,
  applyFiendishResilience,
  boonOptions,
  boonTypesOf,
  boonSelection,
  chosenResistances,
  fiendishResilienceType,
} from '../resistance-picks';
// PHB 2024 "Boon of Energy Resistance" (L9156-9158) and "Fiend Patron: Fiendish Resilience" (L7299-7301).
const ts = 1;
const wizard = (level: number, over: Partial<Character> = {}): Character => ({
  ...createCharacter('Pip'),
  level,
  classes: [{ id: 'wizard', level }],
  species: { id: 'dwarf' } as never,
  ...over,
});
const fiend = (level: number, over: Partial<Character> = {}): Character => ({
  ...wizard(level, over),
  classes: [{ id: 'warlock', level, subclassId: 'fiend' }],
});
const BOON: FeatSelection = { featId: 'boon-of-energy-resistance', level: 19, abilityIncreases: { int: 1 } };
const owed = (c: Character) => characterCompleteness(c).filter((i) => i.id.startsWith('boon-resistance:') || i.id === 'fiendish-resilience');
describe('applyBoonResistances', () => {
  it('records two valid types and the rest they were chosen at', () => {
    const c = applyFeat(wizard(19, { lastLongRestAt: 5 }), BOON, ts);
    const next = applyBoonResistances(c, { level: 19 }, ['Fire', 'Cold']);
    expect(next).not.toBe(c);
    expect(boonTypesOf(boonSelection(next))).toEqual(['Fire', 'Cold']);
    expect(storedFeats(next)[0].choices?.resistanceRestAt).toBe(5);
    expect(chosenResistances(next).map((r) => r.type)).toEqual(['Fire', 'Cold']);
    expect(allResistances(next).map((r) => r.type)).toEqual(expect.arrayContaining(['Poison', 'Fire', 'Cold']));
  });
  it('refuses the wrong slot, wrong count, unknown, repeated and Force types', () => {
    const c = applyFeat(wizard(19), BOON, ts);
    expect(applyBoonResistances(c, { level: 16 }, ['Fire', 'Cold'])).toBe(c);
    expect(applyBoonResistances(c, { level: 19 }, ['Fire'])).toBe(c);
    expect(applyBoonResistances(c, { level: 19 }, ['Fire', 'Fire'])).toBe(c);
    expect(applyBoonResistances(c, { level: 19 }, ['Fire', 'Force'])).toBe(c);
    const noFeat = wizard(19);
    expect(applyBoonResistances(noFeat, { level: 19 }, ['Fire', 'Cold'])).toBe(noFeat);
  });
  it('refuses a type another source already resists and names the source', () => {
    const c = applyFeat(wizard(19), BOON, ts);
    expect(boonOptions(c).find((o) => o.type === 'Poison')?.blockedBy).toMatch(/Dwarf/);
    expect(applyBoonResistances(c, { level: 19 }, ['Poison', 'Cold'])).toBe(c);
    expect(featSelectionConflicts(c, { ...BOON, choices: { resistanceTypes: ['Poison', 'Cold'] } })).toHaveLength(1);
    expect(applyFeat(c, { ...BOON, choices: { resistanceTypes: ['Poison', 'Cold'] } }, ts)).toBe(c);
  });
  it('allows a change only after a Long Rest has finished', () => {
    const c = applyBoonResistances(applyFeat(wizard(19, { lastLongRestAt: 5 }), BOON, ts), { level: 19 }, ['Fire', 'Cold']);
    expect(applyBoonResistances(c, { level: 19 }, ['Acid', 'Cold'])).toBe(c);
    const rested = { ...c, lastLongRestAt: 9 };
    const changed = applyBoonResistances(rested, { level: 19 }, ['Acid', 'Cold']);
    expect(boonTypesOf(boonSelection(changed))).toEqual(['Acid', 'Cold']);
  });
});
describe('applyFiendishResilience', () => {
  it('records a type for a Fiend Warlock of level 10 and may change it', () => {
    const c = fiend(10);
    const next = applyFiendishResilience(c, 'Fire');
    expect(fiendishResilienceType(next)).toBe('Fire');
    expect(fiendishResilienceType(applyFiendishResilience(next, 'Cold'))).toBe('Cold');
    expect(chosenResistances(next)[0]).toMatchObject({ type: 'Fire', traitName: 'Fiendish Resilience' });
  });
  it('refuses Force, an unknown type, a type another source resists, and a Warlock below level 10 or not a Fiend', () => {
    const c = fiend(10);
    expect(applyFiendishResilience(c, 'Force')).toBe(c);
    expect(applyFiendishResilience(c, 'Sonic')).toBe(c);
    const dwarf = fiend(10, { species: { id: 'dwarf' } as never });
    expect(applyFiendishResilience(dwarf, 'Poison')).toBe(dwarf);
    const low = fiend(9);
    expect(applyFiendishResilience(low, 'Fire')).toBe(low);
    const other = { ...fiend(10), classes: [{ id: 'warlock', level: 10, subclassId: 'archfey' }] } as Character;
    expect(applyFiendishResilience(other, 'Fire')).toBe(other);
  });
  it('refuses a type the Boon already holds', () => {
    const c = applyBoonResistances(applyFeat(fiend(19), BOON, ts), { level: 19 }, ['Fire', 'Cold']);
    expect(applyFiendishResilience(c, 'Fire')).toBe(c);
    expect(applyFiendishResilience(c, 'Acid')).not.toBe(c);
  });
});
describe('completeness', () => {
  it('owes the Boon types (0 of 2) and the Fiendish Resilience type until chosen', () => {
    const c = applyFeat(fiend(19), BOON, ts);
    const items = owed(c);
    expect(items.map((i) => i.id).sort()).toEqual(['boon-resistance:19', 'fiendish-resilience']);
    expect(items.find((i) => i.id === 'boon-resistance:19')).toMatchObject({ have: 0, need: 2, severity: 'required', countsInBadge: true, fix: { anchor: 'chosen-resistances' } });
    const done = applyFiendishResilience(applyBoonResistances(c, { level: 19 }, ['Fire', 'Cold']), 'Acid');
    expect(owed(done)).toHaveLength(0);
  });
});
describe('duplicates and backward compatibility', () => {
  it('flags a saved overlap without removing it', () => {
    const c = fiend(19, { fiendishResilience: 'Fire', advancement: { feats: [{ ...BOON, choices: { resistanceTypes: ['Fire', 'Cold'] } }] } } as never);
    const flags = characterDuplicateFlags(c).filter((f) => f.kind === 'resistance');
    expect(flags.length).toBeGreaterThan(0);
    expect(fiendishResilienceType(c)).toBe('Fire');
  });
  it('sanitizes saved types and ignores an invalid Fiendish Resilience value', () => {
    expect(sanitizeFeatChoices({ resistanceTypes: ['Fire', 'Fire', 'Force', 'Cold'], resistanceRestAt: 3 })).toEqual({ resistanceTypes: ['Fire', 'Cold'], resistanceRestAt: 3 });
    expect(sanitizeFeatChoices({ resistanceTypes: ['Force'] })).toBeUndefined();
    expect(fiendishResilienceType({ ...fiend(10), fiendishResilience: 'Force' })).toBeUndefined();
  });
  it('old saves load unchanged and owe the pick; picks round-trip through export', () => {
    const old = applyFeat(wizard(19), BOON, ts);
    const back = importFromJSON(JSON.stringify(old));
    expect(back.success).toBe(true);
    expect(owed(back.character!)).toHaveLength(1);
    const chosen = applyFiendishResilience(applyBoonResistances(applyFeat(fiend(19), BOON, ts), { level: 19 }, ['Fire', 'Cold']), 'Acid');
    const again = importFromJSON(JSON.stringify(chosen));
    expect(again.success).toBe(true);
    expect(boonTypesOf(boonSelection(again.character!))).toEqual(['Fire', 'Cold']);
    expect(fiendishResilienceType(again.character!)).toBe('Acid');
  });
});