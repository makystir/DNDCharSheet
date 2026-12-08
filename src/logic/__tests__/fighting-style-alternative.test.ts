import { describe, it, expect } from 'vitest';
import { createCharacter } from '../../storage/character-store';
import type { Character } from '../../types/character';
import type { ClassId } from '../../data/classes';
import {
  applyFightingStyle,
  applyFightingStyleAlternative,
  fightingStyleCantripsOwed,
  fightingStyleSlotOpen,
  fightingStyleSlots,
  removeFightingStyleAlternative,
} from '../feats';
import { sanitizeFightingStyleAlternatives } from '../fighting-style-alternative';
import { knownSpellsByClass } from '../known-spells';
import { characterCompleteness } from '../completeness';
import { pendingChoiceCount } from '../pending-choices';

/** Blessed Warrior and Druidic Warrior (PHB 2024 pp.110 and 120): storage, slots, spells, back-compat. */

const make = (id: ClassId, level: number, over: Partial<Character> = {}): Character => ({
  ...createCharacter('T'),
  level,
  classes: [{ id, level }],
  ...over,
});

describe('Blessed Warrior and Druidic Warrior', () => {
  it('records the alternative, clears the feat, and keeps the slot closed', () => {
    const withFeat = applyFightingStyle(make('paladin', 2), 'paladin', 'archery', 1);
    expect(fightingStyleSlotOpen(fightingStyleSlots(withFeat)[0])).toBe(false);
    const c = applyFightingStyleAlternative(withFeat, 'paladin', ['guidance', 'sacred-flame'], 2);
    expect(c.advancement?.feats ?? []).toEqual([]);
    expect(c.fightingStyleAlternatives).toEqual({ paladin: { kind: 'blessed-warrior', cantrips: ['guidance', 'sacred-flame'] } });
    const slot = fightingStyleSlots(c)[0];
    expect(fightingStyleSlotOpen(slot)).toBe(false);
    expect(fightingStyleCantripsOwed(slot)).toBe(0);
  });

  it('taking a feat afterwards drops the alternative', () => {
    const alt = applyFightingStyleAlternative(make('ranger', 2), 'ranger', ['guidance'], 1);
    expect(alt.fightingStyleAlternatives?.ranger.kind).toBe('druidic-warrior');
    const back = applyFightingStyle(alt, 'ranger', 'archery', 2);
    expect(back.fightingStyleAlternatives).toBeUndefined();
    expect(back.advancement?.feats).toEqual([{ featId: 'archery', level: 0, grantedBy: 'ranger' }]);
  });

  it('offers no alternative to a Fighter', () => {
    const c = make('fighter', 1);
    expect(applyFightingStyleAlternative(c, 'fighter', [], 1)).toBe(c);
  });

  it('removing the alternative reopens the slot', () => {
    const alt = applyFightingStyleAlternative(make('paladin', 2), 'paladin', [], 1);
    const gone = removeFightingStyleAlternative(alt, 'paladin');
    expect(gone.fightingStyleAlternatives).toBeUndefined();
    expect(fightingStyleSlotOpen(fightingStyleSlots(gone)[0])).toBe(true);
  });

  it('keeps only Cleric cantrips for Blessed Warrior and Druid cantrips for Druidic Warrior', () => {
    const paladin = applyFightingStyleAlternative(make('paladin', 2), 'paladin', ['guidance', 'starry-wisp', 'sacred-flame', 'light'], 1);
    // starry-wisp is Druid only: dropped; the cap of two applies to the legal ones.
    expect(paladin.fightingStyleAlternatives?.paladin.cantrips).toEqual(['guidance', 'sacred-flame']);
    const ranger = applyFightingStyleAlternative(make('ranger', 2), 'ranger', ['sacred-flame', 'starry-wisp'], 1);
    expect(ranger.fightingStyleAlternatives?.ranger.cantrips).toEqual(['starry-wisp']);
  });

  it('adds the cantrips to the class spells and no fighting style item remains', () => {
    const c = applyFightingStyleAlternative(make('ranger', 2, { weaponMasteries: ['longbow', 'shortbow'] }), 'ranger', ['guidance', 'starry-wisp'], 1);
    expect(knownSpellsByClass(c).find((k) => k.classId === 'ranger')?.cantrips).toEqual(expect.arrayContaining(['guidance', 'starry-wisp']));
    const ids = characterCompleteness(c).map((i) => i.id);
    expect(ids).not.toContain('fighting-style:ranger');
    expect(ids).not.toContain('fighting-style-cantrips:ranger');
  });

  it('the badge counts the owed cantrips as one item and a feat pick as none', () => {
    const before = make('paladin', 2);
    const open = pendingChoiceCount(before);
    const alt = applyFightingStyleAlternative(before, 'paladin', [], 1);
    // The open style item is replaced by the owed-cantrips item: same count.
    expect(pendingChoiceCount(alt)).toBe(open);
    const full = applyFightingStyleAlternative(before, 'paladin', ['guidance', 'sacred-flame'], 1);
    expect(pendingChoiceCount(full)).toBe(open - 1);
  });

  it('an old save without the field loads unchanged', () => {
    const c = make('paladin', 2);
    const copy = JSON.parse(JSON.stringify(c)) as Record<string, unknown>;
    sanitizeFightingStyleAlternatives(copy);
    expect(copy).toEqual(JSON.parse(JSON.stringify(c)));
    expect('fightingStyleAlternatives' in copy).toBe(false);
  });

  it('the sanitizer drops unknown kinds, wrong classes, bad cantrips and empty records', () => {
    const dirty = (value: unknown): Record<string, unknown> => ({ fightingStyleAlternatives: value });
    const a = dirty({ paladin: { kind: 'druidic-warrior', cantrips: ['guidance'] } });
    sanitizeFightingStyleAlternatives(a);
    expect(a.fightingStyleAlternatives).toBeUndefined();
    const b = dirty({ fighter: { kind: 'blessed-warrior', cantrips: ['guidance'] } });
    sanitizeFightingStyleAlternatives(b);
    expect(b.fightingStyleAlternatives).toBeUndefined();
    const c = dirty({ paladin: { kind: 'blessed-warrior', cantrips: 'nope' } });
    sanitizeFightingStyleAlternatives(c);
    expect(c.fightingStyleAlternatives).toEqual({ paladin: { kind: 'blessed-warrior', cantrips: [] } });
    const d = dirty({ paladin: { kind: 'blessed-warrior', cantrips: ['guidance', 'guidance', 'fire-bolt', 'sacred-flame', 'light'] } });
    sanitizeFightingStyleAlternatives(d);
    expect(d.fightingStyleAlternatives).toEqual({ paladin: { kind: 'blessed-warrior', cantrips: ['guidance', 'sacred-flame'] } });
    const e = dirty([1, 2]);
    sanitizeFightingStyleAlternatives(e);
    expect('fightingStyleAlternatives' in e).toBe(false);
  });
});
