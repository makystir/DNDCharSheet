import { describe, expect, it } from 'vitest';
import type { Character, FeatSelection } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { importFromJSON } from '../../storage/export-import';
import { characterCompleteness } from '../completeness';
import { characterFeats, effectiveAbilityScores } from '../feats';
import { characterDuplicateFlags } from '../proficiency-granted';
import { effectiveSkillTraining } from '../skills';
import { applyLessonsFeat, activeInvocationFeats, lessonsFeatOptions, pendingLessons } from '../invocation-feats';
// PHB 2024 "Lessons of the First Ones" (L6998-7002): one Origin feat per copy, a different Origin feat each time.
const warlock = (level: number, entries: string[], over: Partial<Character> = {}): Character =>
  ({
    ...createCharacter('Pip'),
    level,
    classes: [{ id: 'warlock', level }],
    classChoices: { 'warlock.invocations': entries },
    species: { id: 'dwarf' },
    ...over,
  }) as Character;
const feat = (featId: string, choices?: FeatSelection['choices']): FeatSelection => ({ featId, level: 0, abilityIncreases: {}, ...(choices ? { choices } : {}) });
const entries = (c: Character) => c.classChoices?.['warlock.invocations'] ?? [];
const owed = (c: Character) => characterCompleteness(c).filter((i) => i.id.startsWith('lessons-feat:'));
describe('applyLessonsFeat', () => {
  it('adds a copy and records the Origin feat outside the level slots', () => {
    const c = warlock(5, []);
    const next = applyLessonsFeat(c, feat('alert'));
    expect(entries(next)).toEqual(['lessons-of-the-first-ones#alert']);
    expect(next.advancement?.invocationFeats).toEqual([feat('alert')]);
    expect(next.advancement?.feats ?? []).toHaveLength(0);
    expect(characterFeats(next).map((f) => f.featId)).toContain('alert');
  });
  it('completes a held bare copy in place and its feat picks apply (Skilled grants skills)', () => {
    const c = warlock(5, ['lessons-of-the-first-ones']);
    expect(pendingLessons(c)).toEqual(['lessons-of-the-first-ones']);
    const next = applyLessonsFeat(c, feat('skilled', { skills: ['arcana', 'history', 'nature'] }), 'lessons-of-the-first-ones');
    expect(entries(next)).toEqual(['lessons-of-the-first-ones#skilled']);
    expect(pendingLessons(next)).toEqual([]);
    expect(effectiveSkillTraining(next, 'arcana').proficient).toBe(true);
  });
  it('refuses a feat another copy names, and names that copy', () => {
    const c = applyLessonsFeat(warlock(5, []), feat('alert'));
    expect(applyLessonsFeat(c, feat('alert'))).toBe(c);
    expect(lessonsFeatOptions(c).find((o) => o.feat.id === 'alert')?.blockedBy).toBe('your other Lessons of the First Ones');
  });
  it('refuses a non-Repeatable feat already held', () => {
    const held = warlock(5, [], { advancement: { feats: [feat('alert')] } } as never);
    expect(applyLessonsFeat(held, feat('alert'))).toBe(held);
    expect(lessonsFeatOptions(held).find((o) => o.feat.id === 'alert')?.blockedBy).toBe('your Alert feat');
  });
  it('refuses a non-Origin feat, a low level and a stranger entry', () => {
    const c = warlock(5, []);
    expect(applyLessonsFeat(c, feat('grappler'))).toBe(c);
    const low = warlock(1, []);
    expect(applyLessonsFeat(low, feat('alert'))).toBe(low);
    expect(applyLessonsFeat(c, feat('alert'), 'agonizing-blast')).toBe(c);
  });
});
describe('invocation removal and completeness', () => {
  it('owes one item per copy without a recorded Origin feat; removing the copy drops the feat', () => {
    const c = warlock(5, ['lessons-of-the-first-ones']);
    expect(owed(c)).toHaveLength(1);
    expect(owed(c)[0]).toMatchObject({ severity: 'required', have: 0, need: 1, countsInBadge: true, fix: { anchor: 'class-choices' } });
    const done = applyLessonsFeat(c, feat('alert'), 'lessons-of-the-first-ones');
    expect(owed(done)).toHaveLength(0);
    const removed = { ...done, classChoices: { 'warlock.invocations': [] } } as Character;
    expect(activeInvocationFeats(removed)).toEqual([]);
    expect(characterFeats(removed).map((f) => f.featId)).not.toContain('alert');
  });
});
describe('duplicates and backward compatibility', () => {
  it('flags a feat taken twice that is not Repeatable (invocation copy plus a slot feat) without removing either', () => {
    const c = warlock(5, ['lessons-of-the-first-ones#alert'], {
      advancement: { feats: [feat('alert')], invocationFeats: [feat('alert')] },
    } as never);
    expect(characterDuplicateFlags(c).some((f) => f.kind === 'feat')).toBe(true);
    expect(characterFeats(c).filter((f) => f.featId === 'alert')).toHaveLength(2);
  });
  it('an old save with a free-text copy loads unchanged and owes the pick; the feat round-trips through export', () => {
    const old = warlock(5, ['lessons-of-the-first-ones#some text']);
    const back = importFromJSON(JSON.stringify(old));
    expect(back.success).toBe(true);
    expect(entries(back.character!)).toEqual(['lessons-of-the-first-ones#some text']);
    expect(owed(back.character!)).toHaveLength(1);
    const chosen = applyLessonsFeat(warlock(5, []), feat('alert'));
    const again = importFromJSON(JSON.stringify(chosen));
    expect(again.success).toBe(true);
    expect(characterFeats(again.character!).map((f) => f.featId)).toContain('alert');
    expect(effectiveAbilityScores(again.character!)).toBeTruthy();
  });
});