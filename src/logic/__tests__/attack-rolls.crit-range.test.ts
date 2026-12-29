import { describe, it, expect } from 'vitest';
import { createCharacter } from '../../storage/character-store';
import type { Character } from '../../types/character';
import { attackNaturalNote, criticalRange, criticalRangeNote, isCriticalFace, withCriticalNote } from '../attack-rolls';
import { resolveAttack } from '../attacks';
import { rollSummary, toRollPayload } from '../roll-log';

// G7: Champion Improved Critical (19-20) and Superior Critical (18-20), PHB 2024 L4319 and L4329.
const withClasses = (classes: NonNullable<Character['classes']>): Character =>
  ({ ...createCharacter('Crit'), level: classes.reduce((n, c) => n + c.level, 0), classes }) as Character;

describe('criticalRange', () => {
  it('is a natural 20 only without Champion', () => {
    for (const c of [withClasses([{ id: 'fighter', level: 15, subclassId: 'battleMaster' }]), withClasses([{ id: 'fighter', level: 3 }]), createCharacter('None')]) {
      expect(criticalRange(c)).toEqual({ min: 20, source: null });
    }
  });
  it('is 19-20 for a Champion at level 3 (Improved Critical)', () => {
    expect(criticalRange(withClasses([{ id: 'fighter', level: 3, subclassId: 'champion' }]))).toEqual({ min: 19, source: 'Improved Critical' });
  });
  it('is 18-20 for a Champion at level 15 (Superior Critical)', () => {
    expect(criticalRange(withClasses([{ id: 'fighter', level: 15, subclassId: 'champion' }]))).toEqual({ min: 18, source: 'Superior Critical' });
  });
  it('is 19-20 at level 14, just before Superior Critical', () => {
    expect(criticalRange(withClasses([{ id: 'fighter', level: 14, subclassId: 'champion' }])).min).toBe(19);
  });
  it('reads the Fighter level, not the character level, when multiclassed', () => {
    const c = withClasses([{ id: 'fighter', level: 3, subclassId: 'champion' }, { id: 'wizard', level: 12 }]);
    expect(criticalRange(c).min).toBe(19);
  });
});

describe('critical faces', () => {
  it('treats only a natural 20 as a crit by default', () => {
    expect(isCriticalFace(20, 20)).toBe(true);
    expect(isCriticalFace(19, 20)).toBe(false);
  });
  it('treats 19 and 20 as crits at 19-20, and 18 to 20 at 18-20', () => {
    expect([18, 19, 20].map((n) => isCriticalFace(n, { min: 19, source: 'Improved Critical' }))).toEqual([false, true, true]);
    expect([17, 18, 19, 20].map((n) => isCriticalFace(n, 18))).toEqual([false, true, true, true]);
  });
  it('resolveAttack, the roll log and the roll summary honour the range', () => {
    expect(resolveAttack([19], 'normal', 5, 0, 30).result).toBe('miss');
    expect(resolveAttack([19], 'normal', 5, 0, 30, 19).result).toBe('critical-hit');
    expect(toRollPayload({ label: 'x', natural: 19, total: 24, mode: 'normal', attack: true }).isCrit).toBe(false);
    expect(toRollPayload({ label: 'x', natural: 19, total: 24, mode: 'normal', critMin: 19, attack: true }).isCrit).toBe(true);
    expect(toRollPayload({ label: 'x', natural: 19, total: 24, mode: 'normal', critMin: 19 }).isCrit).toBe(false);
    expect(rollSummary({ label: 'x', natural: 18, total: 23, mode: 'normal', critMin: 18, attack: true }).summary).toContain('crit!');
  });
  it('words the natural-die note for a lowered range', () => {
    expect(attackNaturalNote(20)).toBe('Natural 20: a Critical Hit (double the damage dice).');
    expect(attackNaturalNote(19)).toBeNull();
    expect(attackNaturalNote(19, 19)).toContain('Natural 19: a Critical Hit');
    expect(attackNaturalNote(1, 19)).toBe('Natural 1: the attack misses.');
  });
});

describe('criticalRangeNote', () => {
  it('names the feature, and is absent for a natural 20 only', () => {
    expect(criticalRangeNote({ min: 19, source: 'Improved Critical' })).toBe('Critical on 19-20 (Improved Critical)');
    expect(criticalRangeNote({ min: 18, source: 'Superior Critical' })).toBe('Critical on 18-20 (Superior Critical)');
    expect(criticalRangeNote({ min: 20, source: null })).toBeNull();
  });
  it('adds the note to a breakdown and keeps an existing note', () => {
    const b = { total: 5, components: [{ label: 'Prof', value: 5 }], note: 'Existing' };
    expect(withCriticalNote(b, { min: 19, source: 'Improved Critical' }).note).toBe('Existing. Critical on 19-20 (Improved Critical)');
    expect(withCriticalNote(b, { min: 20, source: null })).toBe(b);
  });
});
