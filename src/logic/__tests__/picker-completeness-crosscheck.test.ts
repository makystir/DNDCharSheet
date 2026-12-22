import { describe, it, expect } from 'vitest';
import type { Character, SkillId } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { CLASS_LIST } from '../../data/classes';
import { getBackground } from '../../data/backgrounds';
import { applyBackground } from '../backgrounds';
import { characterCompleteness } from '../completeness';
import type { CompletenessItem } from '../completeness';
import { choiceStatus } from '../class-choices';
import { choicePool } from '../class-choice-options';
import { multiclassPickStatus } from '../multiclass-picks';
import { expertiseStatus } from '../expertise';
import { languagePicksStatus } from '../language-picks';
import { creationLanguagesPicked, CREATION_LANGUAGE_CHOICES } from '../languages';
import { backgroundFeatOwnChoices, originFeatProgress } from '../origin-feats';
import { classSkillPickState } from '../starting-choices';
/**
 * Property cross-check: for every picker kind, the "n of m chosen" a picker shows is computed by the same function
 * the completeness item reads, so the Assistant and the page cannot disagree. The characters include duplicates of
 * other sources (background skills and tools re-picked by a class or multiclass pick, a doubled language).
 */
const allocation = [{ ability: 'int' as const, amount: 2 }, { ability: 'con' as const, amount: 1 }];
const BACKGROUNDS = ['sage', 'acolyte', 'guide', 'soldier', 'entertainer', 'artisan', 'criminal', 'noble', 'charlatan'];
function build(classes: Character['classes'], backgroundId: string, over: Partial<Character> = {}): Character {
  const level = (classes ?? []).reduce((n, c) => n + c.level, 0);
  const base = { ...createCharacter('Prop'), level, classes, species: { id: 'dwarf' }, ...over } as unknown as Character;
  return applyBackground(base, backgroundId as never, { abilityAllocation: allocation, equipmentChoice: 'A' }, 1);
}
/** Fills every class choice group with one free option plus one entry another source already grants (a duplicate). */
function withDuplicatePicks(c: Character): Character {
  const bgSkills = (getBackground(c.backgroundSelection?.id)?.skills ?? []) as SkillId[];
  const classChoices: Record<string, string[]> = {};
  for (const s of choiceStatus(c)) {
    const pool = choicePool(c, s.key, Math.max(1, s.owed));
    if (!pool) continue;
    const dup = pool.ownAll.find((id) => !pool.ownFree.includes(id));
    classChoices[s.key] = [...(dup ? [dup] : []), ...pool.ownFree.slice(0, 1)];
  }
  const classes = (c.classes ?? []).map((e, i) => (i === 0 ? { ...e, skillChoices: [...bgSkills.slice(0, 1), 'perception' as SkillId] } : { ...e, skillChoices: bgSkills.slice(0, 1) }));
  return {
    ...c,
    classes,
    classChoices: classChoices as Character['classChoices'],
    languages: { chosen: ['Dwarvish', 'Elvish', 'Elvish'], granted: c.languages?.granted ?? [] },
  };
}
function characters(): Character[] {
  const out: Character[] = [];
  for (const cls of CLASS_LIST) {
    for (const level of [1, 2, 3, 6, 10]) {
      for (const bg of BACKGROUNDS.slice(0, level === 1 ? BACKGROUNDS.length : 3)) {
        const c = build([{ id: cls.id as never, level }], bg);
        out.push(c, withDuplicatePicks(c));
      }
    }
  }
  // Multiclass picks (Bard, Ranger, Rogue taken second) with a background skill re-picked.
  for (const second of ['bard', 'ranger', 'rogue']) {
    const c = build([{ id: 'fighter', level: 1 }, { id: second as never, level: 1 }], 'soldier');
    out.push(c, withDuplicatePicks(c));
  }
  return out;
}
const byId = (items: CompletenessItem[], id: string) => items.find((i) => i.id === id);
/** An owed picker must have an item with the same counts; a satisfied picker has none. */
function agree(item: CompletenessItem | undefined, have: number, need: number, label: string): void {
  if (have >= need) expect(item, `${label}: satisfied but item present`).toBeUndefined();
  else {
    expect(item, `${label}: owed ${have}/${need} but no item`).toBeDefined();
    expect([item!.have, item!.need], label).toEqual([have, need]);
  }
}
describe('picker counts equal the completeness items', () => {
  const cases = characters();
  it('covers duplicates of other sources', () => {
    expect(cases.some((c) => (classSkillPickState(c)?.duplicates.length ?? 0) > 0)).toBe(true);
    expect(cases.some((c) => choiceStatus(c).some((s) => s.invalid.length > 0))).toBe(true);
  });
  it.each([
    ['class skills', (c: Character, items: CompletenessItem[]) => {
      const s = classSkillPickState(c);
      if (!s) return;
      const item = items.find((i) => i.id.startsWith('class-skills:'));
      agree(item, s.have, s.need, 'class skills');
    }],
    ['class choices (tools, instruments, Monk tool, Primal Knowledge, ...)', (_c: Character, items: CompletenessItem[], c = _c) => {
      for (const s of choiceStatus(c)) if (s.owed > 0) agree(byId(items, `choice:${s.key}`), s.chosen, s.owed, s.key);
    }],
    ['multiclass skills and instruments', (c: Character, items: CompletenessItem[]) => {
      for (const p of multiclassPickStatus(c)) agree(byId(items, `multiclass:${p.classId}:${p.kind}`), p.chosen, p.owed, `${p.classId} ${p.kind}`);
    }],
    ['Expertise', (c: Character, items: CompletenessItem[]) => {
      const s = expertiseStatus(c);
      agree(byId(items, 'expertise'), s.chosen, s.owed, 'expertise');
    }],
    ['feature languages', (c: Character, items: CompletenessItem[]) => {
      const s = languagePicksStatus(c);
      agree(byId(items, 'feature-languages'), s.chosen, s.owed, 'feature languages');
    }],
    ['creation languages', (c: Character, items: CompletenessItem[]) => {
      const item = byId(items, 'creation-languages');
      agree(item, creationLanguagesPicked(c.languages?.chosen ?? []), CREATION_LANGUAGE_CHOICES, 'creation languages');
    }],
    ['background feat picks (Skilled, Crafter, Musician, Magic Initiate)', (c: Character, items: CompletenessItem[]) => {
      const item = byId(items, 'background-feat-picks');
      const featId = getBackground(c.backgroundSelection?.id)?.originFeatId;
      const p = originFeatProgress(featId, backgroundFeatOwnChoices(c));
      // Tool pools may lower the need (exhausted list); the item then carries the lowered numbers, never more.
      if (item) expect(item.have!, featId).toBeLessThan(item.need!);
      if (item && p.need > 0 && !['crafter', 'musician'].includes(featId ?? '')) expect([item.have, item.need]).toEqual([p.have, p.need]);
    }],
  ] as const)('%s', (_name, check) => {
    for (const c of cases) check(c, characterCompleteness(c));
  });
});
