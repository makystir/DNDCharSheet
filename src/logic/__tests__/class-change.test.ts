import { describe, expect, it } from 'vitest';
import { createCharacter } from '../../storage/character-store';
import type { Character } from '../../types/character';
import { setClass, setSubclassAt } from '../advancement';

/** A level-5 Fighter with class-specific picks, per-level HP records and a Fighting Style feat. */
function fighterAtLevel5(): Character {
  return {
    ...createCharacter('Tester'),
    level: 5,
    classes: [{ id: 'fighter', level: 5, subclassId: 'champion', skillChoices: ['athletics', 'perception'] }],
    classChoices: { 'fighter.maneuvers': ['riposte'], 'cleric.divineOrder': ['protector'] },
    advancement: {
      levels: [
        { level: 2, hp: { mode: 'rolled', value: 9 } },
        { level: 3, classId: 'fighter', hp: { mode: 'fixed', value: 6 } },
        { level: 4, classId: 'wizard', hp: { mode: 'fixed', value: 4 } },
      ],
      feats: [
        { featId: 'alert', level: 0 },
        { featId: 'defense', level: 0, grantedBy: 'fighter' },
        { featId: 'tough', level: 4 },
      ],
    },
  } as Character;
}

describe('setClass (D10: class change at level > 1)', () => {
  it('drops the old class choices, HP records, granted feats, subclass and skill picks', () => {
    const next = setClass(fighterAtLevel5(), 'rogue');
    expect(next.classes).toEqual([{ id: 'rogue', level: 5 }]);
    // Choice groups of the replaced class go; another class's key is not this class's to clear.
    expect(next.classChoices).toEqual({ 'cleric.divineOrder': ['protector'] });
    // Legacy (no classId) and fighter records go; the wizard record is kept.
    expect(next.advancement?.levels).toEqual([{ level: 4, classId: 'wizard', hp: { mode: 'fixed', value: 4 } }]);
    // The Fighting Style feat granted by Fighter goes; background and ASI feats stay.
    expect(next.advancement?.feats?.map((f) => f.featId)).toEqual(['alert', 'tough']);
  });

  it('drops every class record when the class is cleared', () => {
    const next = setClass(fighterAtLevel5(), '');
    expect(next.classes).toBeUndefined();
    expect(next.classChoices).toEqual({ 'cleric.divineOrder': ['protector'] });
    expect(next.advancement?.levels).toHaveLength(1);
  });

  it('removes classChoices entirely when nothing else is left', () => {
    const base = fighterAtLevel5();
    const next = setClass({ ...base, classChoices: { 'fighter.maneuvers': ['riposte'] } }, 'rogue');
    expect(next.classChoices).toBeUndefined();
  });

  it('keeps the other classes and their records when the initial class of a multiclass is replaced', () => {
    const base: Character = {
      ...fighterAtLevel5(),
      level: 7,
      classes: [
        { id: 'fighter', level: 5 },
        { id: 'wizard', level: 2 },
      ],
      classChoices: { 'fighter.maneuvers': ['riposte'], 'wizard.spellMastery': ['shield'] },
    };
    const next = setClass(base, 'rogue');
    expect(next.classes).toEqual([
      { id: 'rogue', level: 5 },
      { id: 'wizard', level: 2 },
    ]);
    expect(next.classChoices).toEqual({ 'wizard.spellMastery': ['shield'] });
    expect(next.advancement?.levels).toEqual([{ level: 4, classId: 'wizard', hp: { mode: 'fixed', value: 4 } }]);
  });

  it('refuses a class the character already has as a multiclass', () => {
    const base: Character = {
      ...fighterAtLevel5(),
      classes: [
        { id: 'fighter', level: 5 },
        { id: 'wizard', level: 2 },
      ],
    };
    expect(setClass(base, 'wizard')).toBe(base);
  });

  it('leaves a character with no class record untouched apart from the class', () => {
    const base = { ...createCharacter('Tester'), level: 3 };
    const next = setClass(base, 'cleric');
    expect(next.classes).toEqual([{ id: 'cleric', level: 3 }]);
    expect(next.advancement).toBeUndefined();
    expect(next.classChoices).toBeUndefined();
  });
});

describe('setSubclassAt', () => {
  it('sets and clears one entry and keeps the others', () => {
    const base: Character = {
      ...createCharacter('Tester'),
      level: 6,
      classes: [
        { id: 'fighter', level: 3 },
        { id: 'wizard', level: 3 },
      ],
    };
    const set = setSubclassAt(base, 1, 'evoker');
    expect(set.classes?.[0].subclassId).toBeUndefined();
    expect(set.classes?.[1].subclassId).toBe('evoker');
    const cleared = setSubclassAt(set, 1, '');
    expect(cleared.classes?.[1].subclassId).toBeUndefined();
    expect(setSubclassAt(base, 5, 'evoker')).toBe(base);
  });
});