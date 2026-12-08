import { describe, it, expect } from 'vitest';
import type { Character, FeatSelection } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { exportToJSON, importFromJSON } from '../../storage/export-import';
import { ARTISANS_TOOLS } from '../../data/class-options';
import { applyBackground } from '../backgrounds';
import { applyFeat, applyFightingStyleAlternative, canTakeFeat, characterFeats } from '../feats';
import { setClassChoice, toggleClassChoice } from '../class-choices';
import { setSkillExpertise } from '../expertise';
import { setFeatureLanguage } from '../language-picks';
import { setMulticlassSkill } from '../multiclass-picks';
import { applySkillSwap, skillSwapOptions } from '../retraining';
import {
  characterDuplicateFlags,
  expertiseAlreadyGranted,
  featSelectionConflicts,
  featTakenFrom,
  grantedReason,
  proficienciesAlreadyGranted,
} from '../proficiency-granted';

// Later pickers (Level Up, feat slots, class choices, retraining, multiclass): the same shared lists the wizard
// uses disable what is already granted, the pure apply functions refuse a duplicate, and a saved character that
// already has one is flagged, never changed (wizard audit Q2 and the "later pickers" decision).

const ts = 1;
const smith = ARTISANS_TOOLS[0];

function build(classId: string, backgroundId: string, over: Partial<Character> = {}): Character {
  const base: Character = { ...createCharacter('Pip'), level: 4, classes: [{ id: classId as never, level: 4 }], species: { id: 'dwarf' } as never, ...over };
  return applyBackground(base, backgroundId as never, { abilityAllocation: [{ ability: 'str', amount: 2 }, { ability: 'con', amount: 1 }], equipmentChoice: 'A' }, ts);
}

const slot = (featId: string, level: number, choices?: FeatSelection['choices']): FeatSelection => ({ featId, level, ...(choices ? { choices } : {}) });
const featIds = (c: Character) => characterFeats(c).map((f) => `${f.level}:${f.featId}`);

describe('feat slots: a feat is taken once unless Repeatable (PHB 2024 "Parts of a Feat")', () => {
  it('refuses a non-repeatable feat a second time and names where it came from', () => {
    const once = applyFeat(build('fighter', 'soldier'), slot('alert', 4), ts);
    expect(canTakeFeat(once, 'alert')).toEqual({ ok: false, reason: 'already-taken' });
    expect(featTakenFrom(once, 'alert')).toBe('your level 4 feat');
    expect(applyFeat(once, slot('alert', 8), ts)).toBe(once);
  });

  it('allows Skilled twice with different picks and refuses a repeated pick', () => {
    const first = applyFeat(build('fighter', 'soldier'), slot('skilled', 4, { skills: ['arcana', 'history', 'nature'] }), ts);
    const second = applyFeat(first, slot('skilled', 8, { skills: ['religion', 'medicine', 'survival'] }), ts);
    expect(featIds(second)).toEqual(expect.arrayContaining(['4:skilled', '8:skilled']));
    const repeated = applyFeat(first, slot('skilled', 8, { skills: ['arcana', 'medicine', 'survival'] }), ts);
    expect(repeated).toBe(first);
    expect(featSelectionConflicts(first, slot('skilled', 8, { skills: ['arcana'] }))[0]).toMatchObject({ kind: 'skill', item: 'arcana' });
  });

  it('refuses a skill the background already grants and names the background', () => {
    const c = build('fighter', 'soldier');
    const conflicts = featSelectionConflicts(c, slot('skilled', 4, { skills: ['athletics'] }));
    expect(conflicts).toEqual([{ kind: 'skill', item: 'athletics', source: 'your Soldier background' }]);
    expect(applyFeat(c, slot('skilled', 4, { skills: ['athletics'] }), ts)).toBe(c);
  });

  it('allows Magic Initiate again only with a different list, and refuses the same spell across lists', () => {
    const cleric = applyFeat(build('fighter', 'soldier'), slot('magic-initiate-cleric', 4, { spells: { cantrips: ['guidance', 'light'], level1: ['bless'], ability: 'wis' } }), ts);
    expect(canTakeFeat(cleric, 'magic-initiate-cleric')).toEqual({ ok: false, reason: 'already-taken' });
    expect(applyFeat(cleric, slot('magic-initiate-cleric', 8, { spells: { cantrips: ['sacred-flame', 'spare-the-dying'], level1: ['cure-wounds'], ability: 'wis' } }), ts)).toBe(cleric);
    expect(canTakeFeat(cleric, 'magic-initiate-wizard').ok).toBe(true);
    // Light is on both lists: the second feat may not hold it again, even with another spellcasting ability.
    const sameSpell = slot('magic-initiate-wizard', 8, { spells: { cantrips: ['light', 'mage-hand'], level1: ['shield'], ability: 'int' } });
    expect(featSelectionConflicts(cleric, sameSpell)).toEqual([{ kind: 'spell', item: 'light', source: 'your Magic Initiate (Cleric) feat' }]);
    expect(applyFeat(cleric, sameSpell, ts)).toBe(cleric);
    const different = slot('magic-initiate-wizard', 8, { spells: { cantrips: ['fire-bolt', 'mage-hand'], level1: ['shield'], ability: 'int' } });
    expect(featIds(applyFeat(cleric, different, ts))).toContain('8:magic-initiate-wizard');
  });

  it('refuses Expertise in a skill that already has it, and names the feat', () => {
    const c = applyFeat(build('fighter', 'soldier'), slot('skill-expert', 4, { skills: ['arcana'], expertise: ['arcana'] }), ts);
    expect(expertiseAlreadyGranted(c).arcana).toBe('your Skill Expert feat');
    expect(featSelectionConflicts(c, slot('observant', 8, { expertise: ['arcana'] }))).toEqual([{ kind: 'expertise', item: 'arcana', source: 'your Skill Expert feat' }]);
    expect(setSkillExpertise(c, 'arcana', true)).toBe(c);
  });

  it('names the tool another source grants in a Crafter pick (Monk tool pick first)', () => {
    const c = build('monk', 'soldier', { classChoices: { 'monk.tool': [smith.id] } });
    expect(grantedReason(proficienciesAlreadyGranted(c, 'tool'), smith.name)).toBe('your Monk tool pick');
    expect(applyFeat(c, slot('crafter', 4, { tools: [smith.name, ARTISANS_TOOLS[1].name, ARTISANS_TOOLS[2].name] }), ts)).toBe(c);
  });
});

describe('Level Up class choices, reverse order', () => {
  it('feat first, class choice second: the Bard Lore skill is refused, then the other way round', () => {
    const bard = build('bard', 'sage', { classes: [{ id: 'bard', level: 4, subclassId: 'lore' } as never] });
    const withFeat = applyFeat(bard, slot('skilled', 4, { skills: ['stealth', 'persuasion', 'deception'] }), ts);
    expect(setClassChoice(withFeat, 'bard.loreSkills', ['stealth'])).toBe(withFeat);
    expect(toggleClassChoice(withFeat, 'bard.loreSkills', 'deception')).toBe(withFeat);
    expect(setClassChoice(withFeat, 'bard.loreSkills', ['acrobatics']).classChoices?.['bard.loreSkills']).toEqual(['acrobatics']);

    const withChoice = setClassChoice(bard, 'bard.loreSkills', ['stealth']);
    expect(withChoice.classChoices?.['bard.loreSkills']).toEqual(['stealth']);
    expect(applyFeat(withChoice, slot('skilled', 8, { skills: ['stealth', 'persuasion', 'deception'] }), ts)).toBe(withChoice);
  });

  it('feat first, class choice second for tools, and the other way round', () => {
    const monk = build('monk', 'soldier');
    const withFeat = applyFeat(monk, slot('crafter', 4, { tools: [smith.name, ARTISANS_TOOLS[1].name, ARTISANS_TOOLS[2].name] }), ts);
    expect(setClassChoice(withFeat, 'monk.tool', [smith.id])).toBe(withFeat);
    const withChoice = setClassChoice(monk, 'monk.tool', [smith.id]);
    expect(withChoice.classChoices?.['monk.tool']).toEqual([smith.id]);
    expect(applyFeat(withChoice, slot('crafter', 4, { tools: [smith.name, ARTISANS_TOOLS[1].name, ARTISANS_TOOLS[2].name] }), ts)).toBe(withChoice);
  });

  it('keeps a pick the character already holds when the same list is saved again', () => {
    const c = build('bard', 'sage', { classes: [{ id: 'bard', level: 4, subclassId: 'lore' } as never], classChoices: { 'bard.loreSkills': ['arcana'] } });
    // Arcana is also a Sage skill: an existing duplicate stays editable, it is not refused or removed.
    expect(setClassChoice(c, 'bard.loreSkills', ['arcana', 'stealth']).classChoices?.['bard.loreSkills']).toEqual(['arcana', 'stealth']);
  });
});

describe('other pure apply functions', () => {
  it('refuses a feature language that a creation language already holds, and the reverse', () => {
    const rogue = build('rogue', 'soldier', { languages: { chosen: ['elvish', 'dwarvish'] } });
    expect(setFeatureLanguage(rogue, 'elvish', true)).toBe(rogue);
    expect(setFeatureLanguage(rogue, 'goblin', true).languages?.granted).toEqual(['goblin']);
    const granted = build('rogue', 'soldier', { languages: { chosen: [], granted: ['goblin'] } });
    expect(proficienciesAlreadyGranted(granted, 'language', ['creation-languages']).goblin).toBe('your class feature language picks');
  });

  it('refuses a multiclass skill that the background already grants', () => {
    const c: Character = build('fighter', 'soldier', { classes: [{ id: 'fighter', level: 3 }, { id: 'rogue', level: 1 }] });
    expect(setMulticlassSkill(c, 'rogue', 'athletics', true)).toBe(c);
    const picked = setMulticlassSkill(c, 'rogue', 'stealth', true);
    expect(picked.classes?.find((e) => e.id === 'rogue')?.skillChoices).toEqual(['stealth']);
  });

  it('keeps retraining from swapping into a skill another source grants, and lists why', () => {
    const c = build('fighter', 'soldier', {
      houseRules: { retraining: true } as never,
      classes: [{ id: 'fighter', level: 4, skillChoices: ['acrobatics', 'history'] }],
    });
    const option = skillSwapOptions(c).find((o) => o.current === 'acrobatics');
    expect(option?.blocked.find((b) => b.id === 'athletics')?.source).toBe('your Soldier background');
    expect(option?.replacements).not.toContain('athletics');
    expect(applySkillSwap(c, 0, 'acrobatics', 'athletics')).toBe(c);
  });
});

describe('a lineage spell from a later level blocks a class pick from level 1', () => {
  it('names the Elf lineage for Detect Magic (level 3) on a level 1 character', () => {
    const c = build('wizard', 'sage', {
      level: 1,
      classes: [{ id: 'wizard', level: 1 }],
      species: { id: 'elf', elvenLineage: 'highElf', spellcastingAbility: 'int' } as never,
    });
    const held = proficienciesAlreadyGranted(c, 'spell', ['class-spells:wizard']);
    expect(held['detect-magic']).toMatch(/Elf/);
    expect(held['misty-step']).toMatch(/Elf/);
  });
});

describe('an existing duplicate in a saved character', () => {
  const duplicate = (): Character =>
    build('fighter', 'soldier', {
      classes: [{ id: 'fighter', level: 4, skillChoices: ['athletics', 'history'] }],
      advancement: { feats: [slot('alert', 4), slot('alert', 8)] } as never,
    });

  it('loads unchanged and is flagged, with both sources named', () => {
    const c = duplicate();
    const loaded = importFromJSON(exportToJSON(c));
    expect(loaded.success).toBe(true);
    expect(loaded.character?.classes?.[0].skillChoices).toEqual(['athletics', 'history']);
    expect(loaded.character?.advancement?.feats?.filter((f) => f.level > 0).map((f) => f.featId)).toEqual(['alert', 'alert']);
    const before = JSON.stringify(loaded.character);
    const flags = characterDuplicateFlags(loaded.character!);
    expect(JSON.stringify(loaded.character)).toBe(before);
    const skill = flags.find((f) => f.kind === 'skill');
    expect(skill?.text).toMatch(/Athletics is picked in your Fighter skill picks but your Soldier background already grants it/);
    expect(flags.find((f) => f.kind === 'feat')?.text).toMatch(/Alert is taken 2 times but it is not Repeatable/);
  });

  it('flags nothing on a clean character and on a bare old save', () => {
    expect(characterDuplicateFlags(build('fighter', 'soldier'))).toEqual([]);
    expect(characterDuplicateFlags(createCharacter('Old'))).toEqual([]);
  });

  it('flags a spell held by two sources once', () => {
    const c = build('wizard', 'sage', {
      level: 1,
      classes: [{ id: 'wizard', level: 1 }],
      species: { id: 'dwarf' } as never,
      spellcasting: { byClass: { wizard: { cantrips: ['light'] } } } as never,
      advancement: { feats: [slot('magic-initiate-cleric', 0, { spells: { cantrips: ['light', 'guidance'], level1: ['bless'], ability: 'wis' } })] } as never,
    });
    const flags = characterDuplicateFlags(c).filter((f) => f.kind === 'spell');
    expect(flags).toHaveLength(1);
    expect(flags[0].text).toMatch(/Light is picked in .* but .* already grants it/);
  });
});

describe('Blessed Warrior cantrips', () => {
  it('drops a cantrip that Magic Initiate already grants', () => {
    const base: Character = { ...createCharacter('Pal'), level: 2, classes: [{ id: 'paladin', level: 2 }], species: { id: 'dwarf' } as never };
    const c = applyBackground(
      base,
      'acolyte' as never,
      { abilityAllocation: [{ ability: 'str', amount: 2 }, { ability: 'con', amount: 1 }], equipmentChoice: 'A', featChoices: { spells: { cantrips: ['guidance', 'light'], level1: ['bless'], ability: 'wis' } } },
      ts,
    );
    expect(proficienciesAlreadyGranted(c, 'spell', ['fighting-style-alt:paladin']).guidance).toMatch(/Magic Initiate/);
    const alt = applyFightingStyleAlternative(c, 'paladin', ['guidance', 'sacred-flame'], 1);
    expect(alt.fightingStyleAlternatives?.paladin.cantrips).toEqual(['sacred-flame']);
  });
});