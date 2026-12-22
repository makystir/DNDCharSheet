import { describe, it, expect } from 'vitest';
import type { Character, SkillId } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { CLASS_LIST } from '../../data/classes';
import { applyBackground } from '../backgrounds';
import { characterCompleteness } from '../completeness';
import { expertiseStatus } from '../expertise';
import { languagePicksStatus } from '../language-picks';
import { classSkillPickState, pendingFeaturePicks, pendingSetupChoices, toggleClassSkill } from '../starting-choices';
// The Class & Features skill picker and the Assistant item read the same state (classSkillPickState), so the
// picker's "n of m chosen" always equals what the completeness model owes. PHB 2024 "Core Wizard Traits": Skill
// Proficiencies; the Sage background grants Arcana and History (PHB 2024 "Sage").
const allocation = [{ ability: 'int' as const, amount: 2 }, { ability: 'con' as const, amount: 1 }];
function build(classId: string, backgroundId: string, picks: SkillId[], over: Partial<Character> = {}): Character {
  const base: Character = {
    ...createCharacter('Pip'),
    level: 1,
    classes: [{ id: classId as never, level: 1, skillChoices: picks }],
    species: { id: 'dwarf' } as never,
    ...over,
  };
  return applyBackground(base, backgroundId as never, { abilityAllocation: allocation, equipmentChoice: 'A' }, 1);
}
const classSkillItem = (c: Character) => characterCompleteness(c).find((i) => i.id.startsWith('class-skills'));
describe('class skill picker and the Assistant agree', () => {
  const wizard = build('wizard', 'sage', ['arcana', 'investigation']);
  it('Wizard + Sage + [Arcana, Investigation]: 1 of 2 chosen, Arcana flagged as a Sage duplicate', () => {
    const s = classSkillPickState(wizard)!;
    expect(s.have).toBe(1);
    expect(s.need).toBe(2);
    expect(s.duplicates).toHaveLength(1);
    expect(s.duplicates[0]).toMatchObject({ skillId: 'arcana' });
    expect(s.duplicates[0]!.source.toLowerCase()).toContain('sage');
    const item = classSkillItem(wizard)!;
    expect(item.have).toBe(1);
    expect(item.need).toBe(2);
    expect(item.reason).toContain('choose 1 more class skill in Class & Features');
    expect(item.reason).toContain('Arcana is already granted by');
    expect(item.reason).toContain('choose a different skill');
  });
  it('Acolyte and Guide (also Magic Initiate backgrounds) give no false duplicate for [Arcana, Investigation]', () => {
    for (const bg of ['acolyte', 'guide']) {
      const c = build('wizard', bg, ['arcana', 'investigation']);
      const s = classSkillPickState(c)!;
      expect(s.duplicates).toEqual([]);
      expect(s.have).toBe(2);
      expect(classSkillItem(c)).toBeUndefined();
    }
  });
  it('a skill the background grants cannot be picked; a free one satisfies the item', () => {
    expect(toggleClassSkill(wizard, 'history', true)).toBe(wizard);
    const done = toggleClassSkill(wizard, 'medicine', true);
    expect(done).not.toBe(wizard);
    expect(classSkillItem(done)).toBeUndefined();
    expect(pendingSetupChoices(done).some((i) => i.kind === 'class-skills')).toBe(false);
    // The stored duplicate is kept, never silently deleted.
    expect(done.classes![0]!.skillChoices).toEqual(['arcana', 'investigation', 'medicine']);
  });
  it('Replace (uncheck) removes only the duplicate', () => {
    const next = toggleClassSkill(wizard, 'arcana', false);
    expect(next.classes![0]!.skillChoices).toEqual(['investigation']);
  });
  it('an old save with the duplicate stays stored and unchanged by reading', () => {
    const before = JSON.stringify(wizard);
    classSkillPickState(wizard);
    characterCompleteness(wizard);
    expect(JSON.stringify(wizard)).toBe(before);
  });
  it('replacement rule on opens the full list when the class list is exhausted; off lowers the need', () => {
    // Fighter lists 8 skills; Soldier grants Athletics and Intimidate, so the list is not exhausted. Use a
    // Ranger (list of 8, Farmer + Human feat picks use most of them) like the exhausted-pick-pools report.
    const ranger = build('ranger', 'farmer', [], {
      species: { id: 'human', skillfulSkill: 'stealth', versatileFeat: 'skilled', versatileFeatChoices: { skills: ['athletics', 'insight', 'investigation'], tools: [] } } as never,
    });
    const on = classSkillPickState(ranger)!;
    expect(on.replacementOptions.length).toBeGreaterThan(0);
    const off = classSkillPickState({ ...ranger, houseRules: { ...ranger.houseRules, replacementProficiency: false } })!;
    expect(off.replacementOptions).toEqual([]);
    expect(off.need).toBeLessThan(on.need + 1);
    expect(off.need).toBeLessThan(on.count + 1);
    expect(off.need).toBeLessThanOrEqual(on.need);
    // A replacement pick is refused while the rule is off.
    const offChar = { ...ranger, houseRules: { ...ranger.houseRules, replacementProficiency: false } };
    const replacement = on.replacementOptions[0]!;
    expect(toggleClassSkill(offChar, replacement, true)).toBe(offChar);
  });
});
describe('property: picker count equals the completeness item', () => {
  const backgrounds = ['sage', 'soldier', 'farmer', 'criminal', 'acolyte', 'guide'];
  const skillSets: SkillId[][] = [[], ['arcana'], ['arcana', 'history'], ['athletics', 'perception', 'stealth'], ['arcana', 'investigation', 'medicine', 'nature']];
  const cases: Character[] = [];
  for (const cls of CLASS_LIST) for (const bg of backgrounds) for (const picks of skillSets) cases.push(build(cls.id, bg, picks));
  it('class skills: have/need of the picker equal the item (or the item is absent when satisfied)', () => {
    for (const c of cases) {
      const s = classSkillPickState(c)!;
      const item = classSkillItem(c);
      if (s.have >= s.need) expect(item).toBeUndefined();
      else {
        expect(item?.have).toBe(s.have);
        expect(item?.need).toBe(s.need);
      }
    }
  });
  it('expertise and languages: the status shown by the pickers equals what the feature-pick list owes', () => {
    for (const c of cases) {
      const picks = pendingFeaturePicks(c);
      const exp = expertiseStatus(c);
      const owesExpertise = picks.some((p) => p.kind === 'expertise');
      expect(owesExpertise).toBe(exp.remaining > 0 && picks.some((p) => p.kind === 'expertise'));
      const lang = languagePicksStatus(c);
      const owesLang = picks.some((p) => p.kind === 'languages');
      if (owesLang) expect(lang.remaining).toBeGreaterThan(0);
      if (exp.remaining > 0) expect(characterCompleteness(c).some((i) => i.id === 'expertise')).toBe(true);
    }
  });
});
