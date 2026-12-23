import { describe, it, expect } from 'vitest';
import type { Character, FeatSelection } from '../../types/character';
import { SKILLS } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { ARTISANS_TOOLS, MUSICAL_INSTRUMENTS } from '../../data/class-options';
import { getClass } from '../../data/classes';
import { applyBackground } from '../backgrounds';
import { LANGUAGES } from '../languages';
import { languagePicksStatus } from '../language-picks';
import { expertiseStatus } from '../expertise';
import { multiclassPickStatus, setMulticlassSkill } from '../multiclass-picks';
import { choiceStatus, setClassChoice } from '../class-choices';
import { choicePool } from '../class-choice-options';
import { characterCompleteness } from '../completeness';
import { pendingSetupChoices } from '../starting-choices';
import { acceptPick, pickOptions, replacementLabel, replacementReason, replacementRuleOn, validPickCount } from '../proficiency-granted';

// Exhausted pick lists. The PHB 2024 prints no rule for gaining the same proficiency twice (it only says the
// Proficiency Bonus is never added twice), the 2014 PHB let you choose a different one of the same kind. So
// "Replacement proficiency when a list is exhausted" is a house rule, on unless houseRules.replacementProficiency
// is false. These tests cover the shared function for every kind and the pickers that use it.

const ts = 1;
const allocation = [{ ability: 'str' as const, amount: 2 }, { ability: 'con' as const, amount: 1 }];
const RANGER_LIST = getClass('ranger')!.skillChoices.from as string[];

function build(classId: string, backgroundId: string, over: Partial<Character> = {}): Character {
  const base: Character = { ...createCharacter('Pip'), level: 1, classes: [{ id: classId as never, level: 1 }], species: { id: 'dwarf' } as never, ...over };
  return applyBackground(base, backgroundId as never, { abilityAllocation: allocation, equipmentChoice: 'A' }, ts);
}

/** The user's Ranger: Farmer (Animal Handling, Nature), Human Skillful Stealth, Versatile Skilled Athletics/Insight/Investigation. */
function rangerCharacter(extra: Partial<Character> = {}): Character {
  return build('ranger', 'farmer', {
    species: { id: 'human', skillfulSkill: 'stealth', versatileFeat: 'skilled', versatileFeatChoices: { skills: ['athletics', 'insight', 'investigation'], tools: [] } } as never,
    ...extra,
  });
}

const featWith = (level: number, tools: string[]): FeatSelection => ({ featId: 'skilled', level, choices: { skills: [], tools } }) as FeatSelection;

describe('pickOptions: skills', () => {
  it('offers the two unused Ranger skills and one replacement slot (the reported case)', () => {
    const c = rangerCharacter();
    const r = pickOptions(c, 'skill', RANGER_LIST, 3, ['class-skills:ranger']);
    expect(r.options.sort()).toEqual(['perception', 'survival']);
    expect(r.replacementOptions).toContain('arcana');
    expect(r.replacementOptions).not.toContain('stealth'); // held by Skillful
    expect(r.replacementOptions).not.toContain('athletics'); // held by Skilled
    expect(r.replacementOptions.some((s) => RANGER_LIST.includes(s))).toBe(false);
    expect(r.effectiveNeed).toBe(3);
    expect(r.replacementsAllowed).toBe(1);
    expect(r.note).toMatch(/can be any skill/);
  });

  it('returns no replacements and no note while the own list suffices', () => {
    const c = build('ranger', 'farmer');
    const r = pickOptions(c, 'skill', RANGER_LIST, 3, ['class-skills:ranger']);
    expect(r.replacementOptions).toEqual([]);
    expect(r.effectiveNeed).toBe(3);
    expect(r.note).toBeUndefined();
  });

  it('lowers the requirement with a note when the house rule is off', () => {
    const c = rangerCharacter({ houseRules: { replacementProficiency: false } });
    expect(replacementRuleOn(c)).toBe(false);
    const r = pickOptions(c, 'skill', RANGER_LIST, 3, ['class-skills:ranger']);
    expect(r.replacementOptions).toEqual([]);
    expect(r.effectiveNeed).toBe(2);
    expect(r.note).toMatch(/lowered/);
    expect(r.note).toMatch(/off/);
  });
  it('the class-skills item says why its need is lowered (G-17)', () => {
    const c = rangerCharacter({ houseRules: { replacementProficiency: false } });
    const item = characterCompleteness(c).find((i) => i.id.startsWith('class-skills'));
    expect(item?.need).toBe(2);
    expect(item?.reason).toMatch(/^choose 2 more class skills in Class & Features\. Only 2 of 3 skill picks can be made .*requirement is lowered$/);
  });

  it('lowers the requirement when every skill is held', () => {
    const everything = SKILLS.map((s) => s.id);
    const c = build('ranger', 'farmer', { classes: [{ id: 'ranger', level: 1 }], advancement: { feats: [{ featId: 'skilled', level: 4, choices: { skills: everything.slice(0, 18) } } as FeatSelection] } as never });
    const r = pickOptions(c, 'skill', RANGER_LIST, 3, ['class-skills:ranger']);
    expect(r.options).toEqual([]);
    expect(r.replacementOptions).toEqual([]);
    expect(r.effectiveNeed).toBe(0);
  });

  it('acceptPick takes a replacement only once the own list is exhausted, and never a duplicate', () => {
    const c = rangerCharacter();
    const src = ['class-skills:ranger'];
    expect(acceptPick(c, 'skill', [], 'arcana', RANGER_LIST, 3, src)).toBeUndefined(); // own entries still free
    expect(acceptPick(c, 'skill', ['perception'], 'arcana', RANGER_LIST, 3, src)).toBeUndefined();
    expect(acceptPick(c, 'skill', ['perception', 'survival'], 'arcana', RANGER_LIST, 3, src)).toBe('replacement');
    expect(acceptPick(c, 'skill', ['perception', 'survival', 'arcana'], 'history', RANGER_LIST, 3, src)).toBeUndefined(); // only one replacement
    expect(acceptPick(c, 'skill', ['perception', 'survival'], 'stealth', RANGER_LIST, 3, src)).toBeUndefined(); // held elsewhere
    expect(acceptPick(c, 'skill', ['perception'], 'perception', RANGER_LIST, 3, src)).toBeUndefined(); // duplicate
    expect(acceptPick(c, 'skill', [], 'perception', RANGER_LIST, 3, src)).toBe('own');
  });

  it('validPickCount counts replacements only up to what the list is short by', () => {
    const c = rangerCharacter();
    const src = ['class-skills:ranger'];
    expect(validPickCount(c, 'skill', ['perception', 'survival', 'arcana'], RANGER_LIST, 3, src)).toBe(3);
    expect(validPickCount(c, 'skill', ['perception', 'arcana', 'history'], RANGER_LIST, 3, src)).toBe(2); // 1 own + 1 replacement
    expect(validPickCount(c, 'skill', ['arcana', 'arcana'], RANGER_LIST, 3, src)).toBe(1);
  });

  it('labels a replacement', () => {
    expect(replacementLabel('Arcana', 'skill')).toBe('Any skill instead: Arcana');
    expect(replacementReason('Ranger', 'skill')).toBe('Your Ranger list has no unused skill left.');
  });
});

describe('class skills, initial and multiclass', () => {
  it('pendingSetupChoices owes 3, then is satisfied by one replacement (3 of 3)', () => {
    const c = rangerCharacter();
    const two: Character = { ...c, classes: [{ id: 'ranger', level: 1, skillChoices: ['perception', 'survival'] }] };
    const item = pendingSetupChoices(two).find((i) => i.kind === 'class-skills');
    expect(item).toMatchObject({ have: 2, need: 3 });
    expect(item?.note).toMatch(/can be any skill/);
    const three: Character = { ...c, classes: [{ id: 'ranger', level: 1, skillChoices: ['perception', 'survival', 'arcana'] }] };
    expect(pendingSetupChoices(three).find((i) => i.kind === 'class-skills')).toBeUndefined();
    // A replacement beyond the allowed one does not count.
    const stray: Character = { ...c, classes: [{ id: 'ranger', level: 1, skillChoices: ['perception', 'arcana', 'history'] }] };
    expect(pendingSetupChoices(stray).find((i) => i.kind === 'class-skills')).toMatchObject({ have: 2, need: 3 });
  });

  it('with the rule off the owed count drops to what can be picked, so Finish is not blocked', () => {
    const c = rangerCharacter({ houseRules: { replacementProficiency: false } });
    const two: Character = { ...c, classes: [{ id: 'ranger', level: 1, skillChoices: ['perception', 'survival'] }] };
    expect(pendingSetupChoices(two).find((i) => i.kind === 'class-skills')).toBeUndefined();
    const items = characterCompleteness(two, { mode: 'wizard' }).filter((i) => i.severity === 'required' && i.id.startsWith('class-skills'));
    expect(items).toEqual([]);
  });

  it('completeness never owes more class skills than can be picked', () => {
    for (const houseRules of [undefined, { replacementProficiency: false }]) {
      const c = { ...rangerCharacter({ houseRules }), classes: [{ id: 'ranger' as const, level: 1, skillChoices: ['perception'] }] } as Character;
      const item = characterCompleteness(c, { mode: 'wizard' }).find((i) => i.id === 'class-skills:ranger');
      const pool = pickOptions(c, 'skill', RANGER_LIST, 3, ['class-skills:ranger']);
      expect(item?.need ?? 0).toBeLessThanOrEqual(pool.options.length + pool.replacementOptions.length);
      expect(item?.need).toBe(pool.effectiveNeed);
    }
  });

  it('multiclass skill: a replacement is accepted only when the class list is exhausted', () => {
    // Ranger as a second class takes one Ranger skill; every Ranger skill is held, so the pick opens to any skill.
    const c: Character = {
      ...build('fighter', 'farmer'),
      classes: [{ id: 'fighter', level: 1, skillChoices: ['athletics', 'insight'] }, { id: 'ranger', level: 1 }],
      advancement: { feats: [{ featId: 'skilled', level: 4, choices: { skills: ['investigation', 'perception', 'stealth', 'survival'] } } as FeatSelection] } as never,
    };
    const pick = multiclassPickStatus(c).find((p) => p.classId === 'ranger' && p.kind === 'skill')!;
    expect(pick.options).toEqual([]);
    expect(pick.replacementOptions).toContain('arcana');
    expect(pick.owed).toBe(1);
    expect(setMulticlassSkill(c, 'ranger', 'arcana', true)).not.toBe(c);
    expect(setMulticlassSkill(c, 'ranger', 'stealth', true)).toBe(c); // held
    const fresh: Character = { ...c, advancement: undefined };
    expect(setMulticlassSkill(fresh, 'ranger', 'arcana', true)).toBe(fresh); // list not exhausted
  });
});

describe('tools', () => {
  const every = MUSICAL_INSTRUMENTS.map((t) => t.name);
  /** A Bard whose later Skilled feats already hold every Musical Instrument, so the Bard list is exhausted. */
  function exhaustedBard(extra: Partial<Character> = {}): Character {
    return build('bard', 'entertainer', {
      advancement: { feats: [featWith(4, every.slice(0, 5)), featWith(8, every.slice(5))] } as never,
      ...extra,
    });
  }

  it('pickOptions for tools offers the full tool list once the instruments are used up', () => {
    const c = exhaustedBard();
    const r = pickOptions(c, 'tool', every, 3, ['class-choice:bard.instruments'], [...ARTISANS_TOOLS, ...MUSICAL_INSTRUMENTS].map((t) => t.name));
    expect(r.options).toEqual([]);
    expect(r.replacementOptions).toContain("Smith's Tools");
    expect(r.effectiveNeed).toBe(3);
    expect(r.replacementsAllowed).toBe(3);
  });

  it('Bard instruments: the class choice is owed 3 and accepts Artisan\'s Tools as replacements', () => {
    const c = { ...exhaustedBard(), classes: [{ id: 'bard' as const, level: 1 }] } as Character;
    const pool = choicePool(c, 'bard.instruments', 3)!;
    expect(pool.ownFree).toEqual([]);
    expect(pool.replacementIds).toContain('smiths-tools');
    expect(pool.effectiveNeed).toBe(3);
    const one = setClassChoice(c, 'bard.instruments', ['smiths-tools']);
    expect(one).not.toBe(c);
    expect(setClassChoice(c, 'bard.instruments', ['lute'])).toBe(c); // held by the Skilled feat
    const three = setClassChoice(setClassChoice(one, 'bard.instruments', ['smiths-tools', 'masons-tools']), 'bard.instruments', ['smiths-tools', 'masons-tools', 'potters-tools']);
    expect(choiceStatus(three).find((s) => s.key === 'bard.instruments')).toMatchObject({ owed: 3, chosen: 3, remaining: 0 });
    // A fourth is refused.
    expect(setClassChoice(three, 'bard.instruments', ['smiths-tools', 'masons-tools', 'potters-tools', 'cobblers-tools'])).toBe(three);
  });

  it('Entertainer Bard with Musician and Bard instruments: own list suffices, no replacement is offered', () => {
    const c = {
      ...build('bard', 'entertainer', {}),
      classes: [{ id: 'bard' as const, level: 1 }],
    } as Character;
    const pool = choicePool(c, 'bard.instruments', 3)!;
    expect(pool.ownFree.length).toBeGreaterThanOrEqual(3);
    expect(pool.replacementIds).toEqual([]);
    expect(setClassChoice(c, 'bard.instruments', ['smiths-tools'])).toBe(c); // not exhausted
  });

  it('with the rule off the Bard instrument requirement is lowered with a note', () => {
    const c = { ...exhaustedBard({ houseRules: { replacementProficiency: false } }), classes: [{ id: 'bard' as const, level: 1 }] } as Character;
    const status = choiceStatus(c).find((s) => s.key === 'bard.instruments')!;
    expect(status.owed).toBe(0);
    expect(status.remaining).toBe(0);
    expect(status.note).toMatch(/lowered/);
  });

  it('class choice tool kinds: Student of War, Monk, multiclass instrument share the pool', () => {
    const everyTool = [...ARTISANS_TOOLS, ...MUSICAL_INSTRUMENTS].map((t) => t.name);
    const c = build('monk', 'entertainer', { advancement: { feats: [featWith(4, everyTool.slice(0, 12)), featWith(8, everyTool.slice(12))] } as never });
    const monk = choicePool(c, 'monk.tool', 1)!;
    expect(monk.ownFree).toEqual([]);
    expect(monk.replacementIds).toEqual([]); // every tool is held: nothing to replace with
    expect(monk.effectiveNeed).toBe(0);
  });
});

describe('languages', () => {
  it('pickOptions for languages: the Standard Languages table is the list; nothing is left to replace with', () => {
    const c: Character = { ...build('rogue', 'criminal'), languages: { chosen: [...LANGUAGES], granted: [] } };
    const r = pickOptions(c, 'language', LANGUAGES, 1, ['feature-languages']);
    expect(r.options).toEqual([]);
    expect(r.effectiveNeed).toBe(0);
    expect(r.note).toMatch(/lowered/);
  });

  it('the Rogue feature language is never owed when no standard language is left', () => {
    const c: Character = { ...build('rogue', 'criminal'), languages: { chosen: [...LANGUAGES], granted: [] } };
    const s = languagePicksStatus(c);
    expect(s.owed).toBe(0);
    expect(s.remaining).toBe(0);
    expect(s.note).toBeDefined();
    const fresh = languagePicksStatus({ ...build('rogue', 'criminal'), languages: { chosen: ['elvish', 'dwarvish'], granted: [] } });
    expect(fresh).toMatchObject({ owed: 1, remaining: 1 });
    expect(fresh.note).toBeUndefined();
  });
});

describe('spells and cantrips', () => {
  it('never open to another list: a spell pool has no replacements, and a short list lowers the requirement', () => {
    const c = build('wizard', 'sage');
    const list = ['fire-bolt', 'light'];
    const r = pickOptions(c, 'spell', list, 3, ['class-spells:wizard']);
    expect(r.replacementOptions).toEqual([]);
    expect(r.effectiveNeed).toBeLessThanOrEqual(2);
    expect(r.note).toMatch(/lowered/);
  });
});

describe('Expertise', () => {
  it('lowers the owed count when fewer proficient skills exist than Expertise picks, with a note', () => {
    // Fighter 1 (two skills) then Bard 9 (Expertise 2 + 2): only two proficient skills exist.
    const c: Character = {
      ...createCharacter('Pip'),
      level: 10,
      classes: [{ id: 'fighter', level: 1, skillChoices: ['athletics', 'perception'] }, { id: 'bard', level: 9 }],
    } as Character;
    const s = expertiseStatus(c);
    expect(s.owed).toBeLessThanOrEqual(s.chosen + s.eligible.length);
    expect(s.remaining).toBeLessThanOrEqual(s.eligible.length);
    if (s.note) expect(s.note).toMatch(/lowered/);
  });

  it('does not lower the count while class skills are still being picked', () => {
    const c: Character = { ...createCharacter('Pip'), level: 1, classes: [{ id: 'rogue', level: 1 }] } as Character;
    expect(expertiseStatus(c).owed).toBe(2);
    expect(expertiseStatus(c).note).toBeUndefined();
  });
});

describe('backward compatibility', () => {
  it('an old save without the flag behaves as before when the lists suffice, and the rule is on by default', () => {
    const c = build('fighter', 'soldier');
    expect(c.houseRules?.replacementProficiency).toBeUndefined();
    expect(replacementRuleOn(c)).toBe(true);
    const r = pickOptions(c, 'skill', getClass('fighter')!.skillChoices.from as string[], 2, ['class-skills:fighter']);
    expect(r).toMatchObject({ effectiveNeed: 2, replacementOptions: [] });
    expect(r.note).toBeUndefined();
  });
});
