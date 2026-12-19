import { describe, it, expect } from 'vitest';
import { createCharacter } from '../../storage/character-store';
import type { Character, ClassEntry, FeatSelection, SkillId } from '../../types/character';
import { SPELL_CATALOG } from '../../data/spells';
import type { SpellId } from '../../data/spells';
import { characterCompleteness } from '../completeness';
import type { CompletenessItem, CompletenessOptions } from '../completeness';
import { choiceOptionIds } from '../class-choices';
import { pactTomeCantripPool, pactTomeRitualPool } from '../pact-tome';
import { COMPLETE_ORIGIN } from '../../test-utils/complete-origin';

/**
 * The 22 golden rows of the assistant audit (report.md section 6). Each row builds a
 * character with createCharacter plus overrides and names the items it expects.
 * Rows 9 (Blessed Warrior) and 22 (dangling state) are FEAT-005.
 */

function make(classes: ClassEntry[], over: Partial<Character> = {}): Character {
  return {
    ...createCharacter('T'),
    level: classes.reduce((sum, c) => sum + c.level, 0),
    classes,
    ...COMPLETE_ORIGIN,
    ...over,
  };
}

const items = (c: Character, opts?: CompletenessOptions): CompletenessItem[] => characterCompleteness(c, opts);
const find = (list: CompletenessItem[], id: string): CompletenessItem | undefined => list.find((i) => i.id === id);
const idsOf = (list: CompletenessItem[]): string[] => list.map((i) => i.id);

const FIGHTER_SKILLS: SkillId[] = ['athletics', 'perception'];
const archery = { featId: 'archery', level: 0, grantedBy: 'fighter' };

/** A legal wizard-list spell of the given levels, for filling a spellbook. */
const wizardSpells = (min: number, max: number) =>
  SPELL_CATALOG.filter((s) => s.level >= min && s.level <= max && (s.classes as readonly string[]).includes('wizard')).map(
    (s) => s.id,
  );

describe('completeness golden rows', () => {
  it('1: level 1 Fighter with 2 skills, a style and 3 masteries owes nothing', () => {
    const c = make([{ id: 'fighter', level: 1, skillChoices: FIGHTER_SKILLS }], {
      weaponMasteries: ['greatsword', 'longsword', 'handaxe'],
      advancement: { feats: [archery] },
    });
    expect(items(c)).toEqual([]);
  });

  it('2: Fighter with 1 of 2 skills, no style and no masteries owes three required items', () => {
    const c = make([{ id: 'fighter', level: 1, skillChoices: ['athletics'] }]);
    const list = items(c);
    expect(find(list, 'class-skills:fighter')).toMatchObject({ have: 1, need: 2, severity: 'required', countsInBadge: true });
    expect(find(list, 'fighting-style:fighter')).toMatchObject({ have: 0, need: 1, severity: 'required' });
    expect(find(list, 'mastery')).toMatchObject({ have: 0, need: 3, severity: 'required' });
    expect(list.filter((i) => i.severity === 'required')).toHaveLength(3);
  });

  it('3: level 1 Cleric with no Divine Order, cantrips or prepared spells', () => {
    const list = items(make([{ id: 'cleric', level: 1, skillChoices: ['insight', 'religion'] }]));
    expect(find(list, 'choice:cleric.divineOrder')).toMatchObject({ have: 0, need: 1 });
    expect(find(list, 'spells:cantrips:cleric')).toMatchObject({ have: 0, need: 3, severity: 'required', area: 'spells' });
    expect(find(list, 'spells:prepared:cleric')).toMatchObject({ have: 0, need: 4 });
  });

  it('4: level 3 Fighter in milestone mode owes a subclass and no level-up item', () => {
    const list = items(make([{ id: 'fighter', level: 3, skillChoices: FIGHTER_SKILLS }]));
    expect(find(list, 'subclass:fighter')).toMatchObject({ severity: 'required', area: 'level', classId: 'fighter' });
    expect(idsOf(list).some((id) => id.startsWith('level-up:'))).toBe(false);
  });

  it('5: Fighter 1 / Wizard 2 (character level 3) owes no subclass', () => {
    const list = items(make([{ id: 'fighter', level: 1 }, { id: 'wizard', level: 2 }]));
    expect(idsOf(list).some((id) => id.startsWith('subclass:'))).toBe(false);
  });

  it('6: Fighter 2 / Wizard 3 without a Wizard subclass owes only the Wizard subclass', () => {
    const list = items(make([{ id: 'fighter', level: 2 }, { id: 'wizard', level: 3 }]));
    expect(idsOf(list).filter((id) => id.startsWith('subclass:'))).toEqual(['subclass:wizard']);
  });

  it('7: Fighter 4 / Rogue 4 with one feat stored for level 4 owes the Rogue slot', () => {
    const c = make([{ id: 'fighter', level: 4 }, { id: 'rogue', level: 4 }], {
      advancement: { feats: [{ featId: 'ability-score-improvement', level: 4 }] },
    });
    const slots = idsOf(items(c)).filter((id) => id.startsWith('slot:feat:'));
    expect(slots).toEqual(['slot:feat:4:rogue']);
  });

  it('8: Fighter 4 with no ASI taken owes the feat slot, and mastery is 0 of 4', () => {
    const c = make([{ id: 'fighter', level: 4, skillChoices: FIGHTER_SKILLS }], {
      weaponMasteries: ['greatsword', 'longsword', 'handaxe'],
      advancement: { feats: [archery] },
    });
    const list = items(c);
    expect(find(list, 'slot:feat:4:fighter')).toMatchObject({ severity: 'required' });
    expect(find(list, 'mastery')).toMatchObject({ have: 3, need: 4 });
  });

  it('9: Blessed Warrior Paladin owes no Fighting Style and two Cleric cantrips (AS-10)', () => {
    const paladin = (alt?: { kind: 'blessed-warrior'; cantrips: SpellId[] }): Character =>
      make([{ id: 'paladin', level: 2, skillChoices: ['athletics', 'insight'] }], {
        weaponMasteries: ['longsword', 'greatsword'],
        ...(alt ? { fightingStyleAlternatives: { paladin: alt } } : {}),
      });
    // No choice: the Fighting Style is owed.
    expect(find(items(paladin()), 'fighting-style:paladin')).toMatchObject({ severity: 'required' });
    // Blessed Warrior chosen, no cantrips yet: no style item, two cantrips owed.
    const none = items(paladin({ kind: 'blessed-warrior', cantrips: [] }));
    expect(find(none, 'fighting-style:paladin')).toBeUndefined();
    expect(find(none, 'fighting-style-cantrips:paladin')).toMatchObject({ have: 0, need: 2, severity: 'required', countsInBadge: true });
    // One cantrip: one more owed.
    const one = items(paladin({ kind: 'blessed-warrior', cantrips: ['guidance'] }));
    expect(find(one, 'fighting-style-cantrips:paladin')).toMatchObject({ have: 1, need: 2 });
    // A cantrip that is not on the Cleric list does not count.
    const wrong = items(paladin({ kind: 'blessed-warrior', cantrips: ['guidance', 'fire-bolt'] }));
    expect(find(wrong, 'fighting-style-cantrips:paladin')).toMatchObject({ have: 1, need: 2 });
    // Both Cleric cantrips: nothing owed for the style.
    const done = items(paladin({ kind: 'blessed-warrior', cantrips: ['guidance', 'sacred-flame'] }));
    expect(find(done, 'fighting-style:paladin')).toBeUndefined();
    expect(find(done, 'fighting-style-cantrips:paladin')).toBeUndefined();
  });

  it('10: Wizard 5 with 12 spellbook spells owes 14', () => {
    const c = make([{ id: 'wizard', level: 5, skillChoices: ['arcana', 'history'] }], {
      spellcasting: { byClass: { wizard: { spellbook: wizardSpells(1, 3).slice(0, 12) } } },
    });
    expect(find(items(c), 'spells:spellbook:wizard')).toMatchObject({ have: 12, need: 14 });
  });

  it('11: Warlock 11 without a Mystic Arcanum owes the level 6 pick', () => {
    const list = items(make([{ id: 'warlock', level: 11 }]));
    expect(find(list, 'mystic-arcanum:6')).toMatchObject({ have: 0, need: 1, area: 'spells' });
  });

  it('12: Warlock 5 with Pact of the Tome and 3 of 5 picks sends the player to Spells', () => {
    const cantrips = pactTomeCantripPool().slice(0, 2).map((s) => s.id);
    const rituals = pactTomeRitualPool().slice(0, 1).map((s) => s.id);
    const c = make([{ id: 'warlock', level: 5 }], {
      classChoices: { 'warlock.invocations': ['pact-of-the-tome'] },
      spellcasting: { pactTome: { cantrips, rituals } },
    });
    expect(find(items(c), 'pact-of-the-tome')).toMatchObject({ have: 3, need: 5, fix: { page: 'spells' } });
  });

  it('13: Barbarian 3 without Primal Knowledge', () => {
    const list = items(make([{ id: 'barbarian', level: 3 }]));
    expect(find(list, 'choice:barbarian.primalKnowledge')).toMatchObject({ have: 0, need: 1 });
  });

  it('14: Bard 2 and Bard 9 with no Expertise owe 2 and 4', () => {
    expect(find(items(make([{ id: 'bard', level: 2 }])), 'expertise')).toMatchObject({ have: 0, need: 2 });
    expect(find(items(make([{ id: 'bard', level: 9 }])), 'expertise')).toMatchObject({ have: 0, need: 4 });
  });

  it('15: Rogue 6 with the level 1 Expertise done owes 2 more', () => {
    const skills: SkillId[] = ['stealth', 'acrobatics', 'perception', 'athletics'];
    const c = make([{ id: 'rogue', level: 6, skillChoices: skills }], {
      skills: { stealth: { proficient: true, expertise: true }, acrobatics: { proficient: true, expertise: true } },
    });
    expect(find(items(c), 'expertise')).toMatchObject({ have: 2, need: 4 });
  });

  it('16: Sorcerer 10 with 2 Metamagic options owes 4', () => {
    const picks = (choiceOptionIds('sorcerer.metamagic') ?? []).slice(0, 2) as string[];
    const c = make([{ id: 'sorcerer', level: 10 }], { classChoices: { 'sorcerer.metamagic': picks } });
    expect(find(items(c), 'choice:sorcerer.metamagic')).toMatchObject({ have: 2, need: 4 });
  });

  it('17: Wizard 18 and 20 with Spell Mastery and Signature Spells unchosen owe 2 each', () => {
    const at18 = items(make([{ id: 'wizard', level: 18 }]));
    expect(find(at18, 'choice:wizard.spellMastery')).toMatchObject({ have: 0, need: 2 });
    expect(find(at18, 'choice:wizard.signatureSpells')).toBeUndefined();
    const at20 = items(make([{ id: 'wizard', level: 20 }]));
    expect(find(at20, 'choice:wizard.spellMastery')).toMatchObject({ have: 0, need: 2 });
    expect(find(at20, 'choice:wizard.signatureSpells')).toMatchObject({ have: 0, need: 2 });
  });

  it('18: an imported level 5 Fighter with fixed HP gets an info line, not a badge item', () => {
    const list = items(make([{ id: 'fighter', level: 5, skillChoices: FIGHTER_SKILLS }]));
    const hp = list.filter((i) => i.id.startsWith('hp-unrecorded'));
    expect(hp).toHaveLength(1);
    expect(hp[0]).toMatchObject({ severity: 'info', countsInBadge: false });
  });

  it('19: a complete milestone level 1 Barbarian owes nothing', () => {
    const c = make([{ id: 'barbarian', level: 1, skillChoices: ['athletics', 'perception'] }], {
      weaponMasteries: ['greataxe', 'handaxe'],
      advancement: { leveling: { mode: 'milestone' } },
    });
    expect(items(c)).toEqual([]);
  });

  it('20: an XP-mode level 2 character with XP above the level 3 threshold gets one level-up item', () => {
    const c = make([{ id: 'barbarian', level: 2, skillChoices: ['athletics', 'perception'] }], {
      weaponMasteries: ['greataxe', 'handaxe'],
      advancement: { leveling: { mode: 'xp', xp: 1000 } },
    });
    const levelUps = items(c).filter((i) => i.id.startsWith('level-up:'));
    expect(levelUps).toHaveLength(1);
    expect(levelUps[0]).toMatchObject({ id: 'level-up:3', area: 'level' });
  });

  it('21: an imported Human with no Versatile feat is recommended on the sheet (mode sheet) and required in the wizard', () => {
    const c = make([{ id: 'barbarian', level: 1, skillChoices: ['athletics', 'perception'] }], {
      species: { id: 'human' },
    });
    const sheet = find(items(c, { mode: 'sheet' }), 'species-versatile');
    expect(sheet).toMatchObject({
      severity: 'recommended',
      blocksWizardFinish: false,
      countsInBadge: true,
      fix: { page: 'character', subTab: 'identity' },
    });
    const wizard = find(items(c, { mode: 'wizard' }), 'species-versatile');
    expect(wizard).toMatchObject({ severity: 'required', blocksWizardFinish: true });
  });

  it('22: four attuned items, Heavy armour and a Shield without training give info items (AS-16)', () => {
    const ring = (n: number) => ({ id: `ring${n}`, kind: 'equipment' as const, name: `Ring ${n}`, quantity: 1, attuned: true });
    const base = make([{ id: 'wizard', level: 1, skillChoices: ['arcana', 'history'] }], {
      inventory: [
        ring(1),
        ring(2),
        ring(3),
        ring(4),
        { id: 'plate', kind: 'armor', catalogId: 'plate-armor', quantity: 1 },
        { id: 'shield', kind: 'armor', catalogId: 'shield', quantity: 1 },
      ],
      equipped: { armorItemId: 'plate', shieldItemId: 'shield' },
    });
    const list = items(base);
    const info = list.filter((i) => i.id.startsWith('dangling:'));
    expect(idsOf(info)).toEqual(['dangling:attunement-over-limit', 'dangling:armor-untrained', 'dangling:shield-untrained']);
    for (const i of info) expect(i).toMatchObject({ severity: 'info', countsInBadge: false, area: 'equipment' });
    expect(find(list, 'dangling:attunement-over-limit')?.reason).toContain('4 magic items and the limit is 3');
    expect(find(list, 'dangling:armor-untrained')?.reason).toContain('Plate Armor without heavy armor training');
    expect(find(list, 'dangling:attunement-over-limit')?.fix).toEqual({ page: 'inventory', anchor: 'attunement' });
    // Three attuned items and trained armour give nothing.
    const fine = make([{ id: 'fighter', level: 1, skillChoices: FIGHTER_SKILLS }], {
      weaponMasteries: ['greatsword', 'longsword', 'handaxe'],
      advancement: { feats: [archery] },
      inventory: [ring(1), ring(2), ring(3), { id: 'plate', kind: 'armor', catalogId: 'plate-armor', quantity: 1 }, { id: 'shield', kind: 'armor', catalogId: 'shield', quantity: 1 }],
      equipped: { armorItemId: 'plate', shieldItemId: 'shield' },
    });
    expect(items(fine)).toEqual([]);
  });
});

/**
 * FEAT-004 4.4: the class-feature matrix sweep (assistant-audit class-*.md and non-class.md).
 * Every class feature choice the matrix marked "Not in A" or "Not in B or A" is an item of the
 * model, so the Level Up badge, the Overview card and the Assistant all list it. One row per
 * class choice key, at the first level it is owed, with the subclass it needs.
 */
describe('class feature matrix sweep', () => {
  const CHOICES: ReadonlyArray<readonly [string, number, string | undefined, string]> = [
    ['barbarian', 3, undefined, 'barbarian.primalKnowledge'],
    ['barbarian', 6, 'wildHeart', 'barbarian.aspectOfTheWilds'],
    ['bard', 1, undefined, 'bard.instruments'],
    ['bard', 3, 'lore', 'bard.loreSkills'],
    ['cleric', 1, undefined, 'cleric.divineOrder'],
    ['cleric', 7, undefined, 'cleric.blessedStrikes'],
    ['druid', 1, undefined, 'druid.primalOrder'],
    ['druid', 3, 'land', 'druid.landType'],
    ['druid', 7, undefined, 'druid.elementalFury'],
    ['fighter', 3, 'battleMaster', 'fighter.maneuvers'],
    ['fighter', 3, 'battleMaster', 'fighter.studentOfWarSkill'],
    ['fighter', 3, 'battleMaster', 'fighter.studentOfWarTool'],
    ['monk', 1, undefined, 'monk.tool'],
    ['ranger', 3, 'feyWanderer', 'ranger.glamourSkill'],
    ['ranger', 3, 'hunter', 'ranger.huntersPrey'],
    ['ranger', 7, 'hunter', 'ranger.defensiveTactics'],
    ['ranger', 3, 'beastMaster', 'ranger.primalCompanion'],
    ['sorcerer', 2, undefined, 'sorcerer.metamagic'],
    ['sorcerer', 6, 'draconic', 'sorcerer.elementalAffinity'],
    ['warlock', 1, undefined, 'warlock.invocations'],
  ];

  it.each(CHOICES)('%s %i (%s) owes choice:%s', (classId, level, subclassId, key) => {
    const entry = { id: classId, level, ...(subclassId ? { subclassId } : {}) } as ClassEntry;
    const item = find(items(make([entry])), `choice:${key}`);
    expect(item, key).toMatchObject({ severity: 'required', countsInBadge: true, have: 0 });
    expect(item?.need).toBeGreaterThan(0);
  });

  it('Expertise and feature languages owed from level 1 or 2 are items (Rogue, Bard, Ranger Deft Explorer, Wizard Scholar)', () => {
    expect(find(items(make([{ id: 'rogue', level: 1 }])), 'expertise')).toMatchObject({ have: 0, need: 2 });
    expect(find(items(make([{ id: 'rogue', level: 1 }])), 'feature-languages')).toBeDefined();
    expect(find(items(make([{ id: 'ranger', level: 2 }])), 'expertise')).toMatchObject({ have: 0, need: 1 });
    expect(find(items(make([{ id: 'ranger', level: 2 }])), 'feature-languages')).toBeDefined();
    expect(find(items(make([{ id: 'wizard', level: 2 }])), 'expertise')).toMatchObject({ have: 0, need: 1 });
  });

  it('Weapon Master feat without a weapon kind owes one required item, for a class with no Weapon Mastery too', () => {
    const feats = [{ featId: 'weapon-master', level: 4, abilityIncreases: { str: 1 } }];
    const wizard = make([{ id: 'wizard', level: 4, skillChoices: ['arcana', 'history'] }], { advancement: { feats } });
    expect(find(items(wizard), 'weapon-master:4')).toMatchObject({ area: 'class', severity: 'required', have: 0, need: 1, countsInBadge: true });
    const chosen = make([{ id: 'wizard', level: 4, skillChoices: ['arcana', 'history'] }], {
      advancement: { feats: [{ ...feats[0], choices: { weaponMastery: 'quarterstaff' } }] },
    });
    expect(find(items(chosen), 'weapon-master:4')).toBeUndefined();
  });
  it('Elemental Adept without a damage type owes one required item per copy, none once chosen', () => {
    const feats = [{ featId: 'elemental-adept', level: 4, abilityIncreases: { int: 1 } }];
    const owedCopy = make([{ id: 'wizard', level: 4, skillChoices: ['arcana', 'history'] }], { advancement: { feats } });
    expect(find(items(owedCopy), 'elemental-adept:4')).toMatchObject({ area: 'class', severity: 'required', have: 0, need: 1, countsInBadge: true });
    const chosen = make([{ id: 'wizard', level: 4, skillChoices: ['arcana', 'history'] }], {
      advancement: { feats: [{ ...feats[0], choices: { damageType: 'fire' } }] },
    });
    expect(find(items(chosen), 'elemental-adept:4')).toBeUndefined();
  });
  it('Boon of Energy Resistance owes two types and a Fiend Warlock owes Fiendish Resilience, none once chosen', () => {
    const feats = [{ featId: 'boon-of-energy-resistance', level: 19, abilityIncreases: { int: 1 } }];
    const owedChar = make([{ id: 'warlock', level: 19, subclassId: 'fiend' }], { advancement: { feats } });
    expect(find(items(owedChar), 'boon-resistance:19')).toMatchObject({ area: 'class', severity: 'required', have: 0, need: 2, countsInBadge: true });
    expect(find(items(owedChar), 'fiendish-resilience')).toMatchObject({ area: 'class', severity: 'required', have: 0, need: 1 });
    const done = make([{ id: 'warlock', level: 19, subclassId: 'fiend' }], {
      advancement: { feats: [{ ...feats[0], choices: { resistanceTypes: ['Fire', 'Cold'] } }] },
      fiendishResilience: 'Acid',
    });
    expect(find(items(done), 'boon-resistance:19')).toBeUndefined();
    expect(find(items(done), 'fiendish-resilience')).toBeUndefined();
  });
  it('a cantrip invocation without a known Warlock cantrip owes one required item, none once chosen', () => {
    const spellcasting = { byClass: { warlock: { cantrips: ['eldritch-blast'] } } };
    const owedChar = make([{ id: 'warlock', level: 5 }], { classChoices: { 'warlock.invocations': ['agonizing-blast'] }, spellcasting } as never);
    expect(find(items(owedChar), 'invocation-cantrip:agonizing-blast')).toMatchObject({ area: 'class', severity: 'required', have: 0, need: 1, countsInBadge: true });
    const done = make([{ id: 'warlock', level: 5 }], { classChoices: { 'warlock.invocations': ['agonizing-blast#eldritch-blast'] }, spellcasting } as never);
    expect(find(items(done), 'invocation-cantrip:agonizing-blast#eldritch-blast')).toBeUndefined();
  });
  it('Lessons of the First Ones without an Origin feat owes one required item, none once recorded', () => {
    const owedChar = make([{ id: 'warlock', level: 5 }], { classChoices: { 'warlock.invocations': ['lessons-of-the-first-ones'] } });
    expect(find(items(owedChar), 'lessons-feat:lessons-of-the-first-ones')).toMatchObject({ area: 'class', severity: 'required', have: 0, need: 1, countsInBadge: true });
    const done = make([{ id: 'warlock', level: 5 }], {
      classChoices: { 'warlock.invocations': ['lessons-of-the-first-ones#alert'] },
      advancement: { invocationFeats: [{ featId: 'alert', level: 0, abilityIncreases: {} }] },
    });
    expect(find(items(done), 'lessons-feat:lessons-of-the-first-ones#alert')).toBeUndefined();
  });
  it('Wizard Savant owes 2 at Wizard 3 and 3 at Wizard 5, none once chosen or without a Savant subclass', () => {
    const evo = (lvl: number) => wizardSpells(lvl, lvl).filter((id) => SPELL_CATALOG.find((s) => s.id === id)?.school === 'evocation');
    const evoker = (level: number, savantSpells: SpellId[] = []) =>
      make([{ id: 'wizard', level, subclassId: 'evoker' } as ClassEntry], { spellcasting: { savantSpells } as never });
    expect(find(items(evoker(3)), 'savant-spells')).toMatchObject({ area: 'spells', severity: 'required', have: 0, need: 2, countsInBadge: true });
    expect(find(items(evoker(5)), 'savant-spells')).toMatchObject({ have: 0, need: 3 });
    expect(find(items(evoker(3, [evo(1)[0], evo(1)[1]])), 'savant-spells')).toBeUndefined();
    expect(find(items(evoker(5, [evo(1)[0], evo(1)[1], evo(3)[0]])), 'savant-spells')).toBeUndefined();
    expect(find(items(make([{ id: 'wizard', level: 5 }])), 'savant-spells')).toBeUndefined();
    expect(find(items(make([{ id: 'wizard', level: 3, subclassId: 'evoker' } as ClassEntry])), 'savant-spells')?.fix.anchor).toBe('savant-spells');
  });
  it('Lore Bard Magical Discoveries owes 2 at Bard 6, none once chosen, at Bard 5 or for other colleges', () => {
    const pool = SPELL_CATALOG.filter((s) => s.level === 1 && (s.classes as readonly string[]).includes('cleric') && !(s.classes as readonly string[]).includes('bard')).map((s) => s.id);
    const bard = (level: number, subclassId: string, magicalDiscoveries: SpellId[] = []) =>
      make([{ id: 'bard', level, subclassId } as ClassEntry], { spellcasting: { magicalDiscoveries, magicalDiscoveriesAt: level } as never });
    expect(find(items(bard(6, 'lore')), 'magical-discoveries')).toMatchObject({ area: 'spells', severity: 'required', have: 0, need: 2, countsInBadge: true });
    expect(find(items(bard(6, 'lore', [pool[0], pool[1]])), 'magical-discoveries')).toBeUndefined();
    expect(find(items(bard(5, 'lore')), 'magical-discoveries')).toBeUndefined();
    expect(find(items(bard(6, 'dance')), 'magical-discoveries')).toBeUndefined();
  });
  it('Fey Wanderer Ranger 3 has an info-only Feywild Gift item: not counted, gone once chosen, absent otherwise', () => {
    const ranger = (level: number, subclassId: string, feywildGift?: number) =>
      make([{ id: 'ranger', level, subclassId } as ClassEntry], feywildGift === undefined ? {} : { feywildGift });
    expect(find(items(ranger(3, 'feyWanderer')), 'class-flavor:feywild-gift')).toMatchObject({
      area: 'class',
      severity: 'info',
      countsInBadge: false,
      blocksWizardFinish: false,
      fix: { page: 'character', subTab: 'identity', anchor: 'class-flavor' },
    });
    expect(find(items(ranger(3, 'feyWanderer', 4)), 'class-flavor:feywild-gift')).toBeUndefined();
    expect(find(items(ranger(3, 'feyWanderer', 9)), 'class-flavor:feywild-gift')).toBeDefined();
    expect(find(items(ranger(2, 'feyWanderer')), 'class-flavor:feywild-gift')).toBeUndefined();
    expect(find(items(ranger(3, 'hunter')), 'class-flavor:feywild-gift')).toBeUndefined();
  });
  it('Clockwork Soul Sorcerer 3 has an info-only Manifestation of Order item, gone once chosen', () => {
    const sorcerer = (level: number, subclassId: string, manifestationOfOrder?: number) =>
      make([{ id: 'sorcerer', level, subclassId } as ClassEntry], manifestationOfOrder === undefined ? {} : { manifestationOfOrder });
    expect(find(items(sorcerer(3, 'clockwork')), 'class-flavor:manifestation-of-order')).toMatchObject({
      area: 'class',
      severity: 'info',
      countsInBadge: false,
      fix: { page: 'character', subTab: 'identity', anchor: 'class-flavor' },
    });
    expect(find(items(sorcerer(3, 'clockwork', 2)), 'class-flavor:manifestation-of-order')).toBeUndefined();
    expect(find(items(sorcerer(2, 'clockwork')), 'class-flavor:manifestation-of-order')).toBeUndefined();
    expect(find(items(sorcerer(3, 'wild')), 'class-flavor:manifestation-of-order')).toBeUndefined();
  });
  it('Mystic Arcanum, Spell Mastery and Signature Spells keep their rows (covered by rows 11 and 17)', () => {
    expect(find(items(make([{ id: 'warlock', level: 11 }])), 'mystic-arcanum:6')).toBeDefined();
  });
});

describe('completeness golden rows: assistant nudge audit, group 1', () => {
  it('G-15: an imported Fighter 1 / Wizard 1 below 13 in the primary abilities gets an informational prerequisite item, off with the house rule', () => {
    const abilities = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
    const multi = (over: Partial<Character> = {}) =>
      make([{ id: 'fighter', level: 1, skillChoices: FIGHTER_SKILLS }, { id: 'wizard', level: 1 }], { abilities, ...over });
    const item = find(items(multi()), 'multiclass-prerequisites');
    expect(item).toMatchObject({ severity: 'info', countsInBadge: false, area: 'class', fix: { page: 'character', subTab: 'identity' } });
    expect(item?.reason).toContain('Intelligence');
    // Meeting both primary abilities (Fighter: Strength or Dexterity, Wizard: Intelligence) clears it.
    expect(find(items(multi({ abilities: { ...abilities, str: 13, int: 13 } })), 'multiclass-prerequisites')).toBeUndefined();
    // The allowIllegalMulticlass house rule turns it off, and a single class never has it.
    expect(find(items(multi({ houseRules: { allowIllegalMulticlass: true } })), 'multiclass-prerequisites')).toBeUndefined();
    expect(find(items(make([{ id: 'wizard', level: 1 }], { abilities })), 'multiclass-prerequisites')).toBeUndefined();
  });  it('G-11: a doubled class skill is a recommended duplicate:skill item naming both sources, and a doubled feat is informational', () => {
    // Criminal already grants Stealth, so a Fighter pick of Stealth is a duplicate and no longer counts toward the two skills.
    const fighter = make([{ id: 'fighter', level: 1, skillChoices: ['stealth', 'athletics'] }], { advancement: { feats: [archery] } });
    const skill = find(items(fighter), 'duplicate:skill');
    expect(skill).toMatchObject({ area: 'proficiency', severity: 'recommended', countsInBadge: true, fix: { page: 'character', subTab: 'build', anchor: 'class-skills' } });
    expect(skill?.label).toBe('Duplicate skill picks');
    expect(skill?.reason).toContain('Stealth is picked in your Fighter skill picks but your Criminal background already grants it');
    expect(find(items(fighter), 'class-skills:fighter')).toMatchObject({ have: 1, need: 2 });
    const fixed = make([{ id: 'fighter', level: 1, skillChoices: ['perception', 'athletics'] }], { advancement: { feats: [archery] } });
    expect(idsOf(items(fixed)).filter((id) => id.startsWith('duplicate:'))).toEqual([]);
    // Alert taken twice is not Repeatable: informational, one tap to the feat slots, never counted.
    const twice = make([{ id: 'fighter', level: 8, skillChoices: FIGHTER_SKILLS }], {
      advancement: { feats: [archery, { featId: 'alert', level: 4, abilityIncreases: {} }, { featId: 'alert', level: 8, abilityIncreases: {} }] },
    });
    const feat = find(items(twice), 'duplicate:feat');
    expect(feat).toMatchObject({ severity: 'info', countsInBadge: false, fix: { page: 'advancement', anchor: 'feat-slots' }, stateKey: 'Alert' });
    expect(feat?.reason).toContain('Alert is taken 2 times');
  });  it('G-04: Wizard 1 with 9 prepared spells owes "remove 5" and the surplus spellbook and cantrip picks are nudged too', () => {
    const book = wizardSpells(1, 1).slice(0, 9);
    const c = make([{ id: 'wizard', level: 1, skillChoices: ['arcana', 'history'] }], {
      spellcasting: { byClass: { wizard: { spellbook: book, prepared: book, cantrips: SPELL_CATALOG.filter((s) => s.level === 0 && (s.classes as readonly string[]).includes('wizard')).slice(0, 4).map((s) => s.id) } } },
    });
    const list = items(c);
    const prepared = find(list, 'over:spells:prepared:wizard');
    expect(prepared).toMatchObject({ area: 'spells', severity: 'recommended', countsInBadge: true, blocksWizardFinish: false, have: 9, need: 4 });
    expect(prepared?.reason).toBe('you have 5 more Wizard prepared spells than your class allows; remove 5');
    expect(prepared?.fix).toEqual({ page: 'spells', subTab: 'prepared', anchor: 'spell-picks-wizard-prepared' });
    expect(find(list, 'over:spells:spellbook:wizard')).toMatchObject({ have: 9, need: 6 });
    expect(find(list, 'over:spells:cantrips:wizard')).toMatchObject({ have: 4, need: 3 });
    // Nothing is owed under the cap, and the surplus never counts as an under-pick.
    expect(find(list, 'spells:prepared:wizard')).toBeUndefined();
    // Removing the extras clears it; the model never changes the character.
    const trimmed = { ...c, spellcasting: { byClass: { wizard: { spellbook: book.slice(0, 6), prepared: book.slice(0, 4), cantrips: [] } } } } as Character;
    expect(idsOf(items(trimmed)).filter((id) => id.startsWith('over:'))).toEqual([]);
    expect(c.spellcasting?.byClass?.wizard?.prepared).toHaveLength(9);
  });
  it('G-04: Sorcerer 2 with 4 Metamagic options, Fighter 1 with 5 masteries and Rogue 1 with 3 Expertise skills each owe their surplus', () => {
    const metamagic = (choiceOptionIds('sorcerer.metamagic') ?? []).slice(0, 4) as string[];
    const sorcerer = make([{ id: 'sorcerer', level: 2, skillChoices: ['arcana', 'deception'] }], { classChoices: { 'sorcerer.metamagic': metamagic } });
    expect(find(items(sorcerer), 'over:choice:sorcerer.metamagic')).toMatchObject({ have: 4, need: 2, severity: 'recommended' });
    expect(find(items(sorcerer), 'over:choice:sorcerer.metamagic')?.reason).toContain('2 more Metamagic options than your class allows; remove 2');
    expect(find(items(sorcerer), 'choice:sorcerer.metamagic')).toBeUndefined();
    const fighter = make([{ id: 'fighter', level: 1, skillChoices: FIGHTER_SKILLS }], {
      advancement: { feats: [archery] },
      weaponMasteries: ['greatsword', 'longsword', 'handaxe', 'dagger', 'shortsword'],
    });
    expect(find(items(fighter), 'over:mastery')).toMatchObject({ have: 5, need: 3, fix: { page: 'character', subTab: 'build', anchor: 'weapon-mastery' } });
    const rogue = make([{ id: 'rogue', level: 1, skillChoices: ['stealth', 'acrobatics', 'perception', 'athletics'] }], {
      skills: { stealth: { proficient: true, expertise: true }, acrobatics: { proficient: true, expertise: true }, perception: { proficient: true, expertise: true } },
    });
    expect(find(items(rogue), 'over:expertise')).toMatchObject({ have: 3, need: 2, fix: { page: 'advancement', anchor: 'choices-pending' } });
  });  it('G-02: a slot feat stored without its own picks owes them (recommended, anchored on the feat slots)', () => {
    const fighter4 = (feat: FeatSelection) =>
      make([{ id: 'fighter', level: 4, skillChoices: FIGHTER_SKILLS }], {
        weaponMasteries: ['greatsword', 'longsword', 'handaxe', 'dagger'],
        advancement: { feats: [archery, feat] },
      });
    const owed = (feat: FeatSelection, id: string) => find(items(fighter4(feat)), id);
    // The Ability Score Improvement feat with no allocation, then +2, then +1/+1.
    const asi = owed({ featId: 'ability-score-improvement', level: 4 }, 'feat-picks:4:ability-score-improvement');
    expect(asi).toMatchObject({ area: 'level', severity: 'recommended', countsInBadge: true, have: 0, need: 1, fix: { page: 'advancement', anchor: 'feat-slots' } });
    expect(owed({ featId: 'ability-score-improvement', level: 4, abilityIncreases: { str: 2 } }, 'feat-picks:4:ability-score-improvement')).toBeUndefined();
    expect(owed({ featId: 'ability-score-improvement', level: 4, abilityIncreases: { str: 1, dex: 1 } }, 'feat-picks:4:ability-score-improvement')).toBeUndefined();
    expect(owed({ featId: 'ability-score-improvement', level: 4, abilityIncreases: { str: 1 } }, 'feat-picks:4:ability-score-improvement')).toBeDefined();
    // An "increase one of" feat: Resilient names its ability, and an ability it does not list is no pick.
    expect(owed({ featId: 'resilient', level: 4 }, 'feat-picks:4:resilient')).toBeDefined();
    expect(owed({ featId: 'resilient', level: 4, abilityIncreases: { con: 1 } }, 'feat-picks:4:resilient')).toBeUndefined();
    // Skill Expert: one skill and one Expertise (2 picks), cleared when both are stored.
    const expert = owed({ featId: 'skill-expert', level: 4, abilityIncreases: { dex: 1 }, choices: { skills: ['stealth'] } }, 'feat-picks:4:skill-expert');
    expect(expert).toMatchObject({ have: 2, need: 3 });
    expect(expert?.reason).toContain('1 skill for Expertise');
    expect(owed({ featId: 'skill-expert', level: 4, abilityIncreases: { dex: 1 }, choices: { skills: ['stealth'], expertise: ['stealth'] } }, 'feat-picks:4:skill-expert')).toBeUndefined();
    // Keen Mind: one skill, stored as a proficiency or as Expertise.
    expect(owed({ featId: 'keen-mind', level: 4, abilityIncreases: { int: 1 } }, 'feat-picks:4:keen-mind')).toMatchObject({ have: 0, need: 1 });
    expect(owed({ featId: 'keen-mind', level: 4, abilityIncreases: { int: 1 }, choices: { skills: ['arcana'] } }, 'feat-picks:4:keen-mind')).toBeUndefined();
    // A feat with a fixed increase and no picks (Actor) owes nothing.
    expect(items(fighter4({ featId: 'actor', level: 4, abilityIncreases: { cha: 1 } })).some((i) => i.id.startsWith('feat-picks:'))).toBe(false);
  });  it('G-03: a background with no or an invalid ability split owes it (recommended on the sheet, not judged by the wizard)', () => {
    const bg = (abilities: { ability: 'dex' | 'con' | 'int'; amount: number }[]) =>
      make([{ id: 'fighter', level: 1, skillChoices: FIGHTER_SKILLS }], {
        backgroundSelection: { id: 'criminal', abilities, equipmentChoice: 'B' },
      });
    const none = find(items(bg([])), 'background-abilities');
    expect(none).toMatchObject({ area: 'origin', severity: 'recommended', countsInBadge: true, blocksWizardFinish: false, sheetEditable: true });
    expect(none?.fix).toEqual({ page: 'character', subTab: 'identity', anchor: 'background-abilities' });
    expect(none?.reason).toContain('Dexterity, Constitution, Intelligence');
    // +2 and +2 is not a legal split; one +1 is not complete.
    expect(find(items(bg([{ ability: 'dex', amount: 2 }, { ability: 'con', amount: 2 }])), 'background-abilities')).toBeDefined();
    expect(find(items(bg([{ ability: 'dex', amount: 1 }])), 'background-abilities')).toBeDefined();
    // +2/+1 and +1/+1/+1 clear it.
    expect(find(items(bg([{ ability: 'dex', amount: 2 }, { ability: 'int', amount: 1 }])), 'background-abilities')).toBeUndefined();
    expect(find(items(bg([{ ability: 'dex', amount: 1 }, { ability: 'con', amount: 1 }, { ability: 'int', amount: 1 }])), 'background-abilities')).toBeUndefined();
    expect(find(items(bg([]), { mode: 'wizard' }), 'background-abilities')).toBeUndefined();
  });  it('G-01: a blank sheet owes the class, species and background as recommended, counted, snooze-only items', () => {
    const blank = createCharacter('Blank');
    const list = items(blank);
    expect(idsOf(list)).toEqual(['foundation:class', 'foundation:species', 'foundation:background']);
    for (const item of list) expect(item).toMatchObject({ severity: 'recommended', countsInBadge: true, blocksWizardFinish: false });
    expect(find(list, 'foundation:class')?.fix).toEqual({ page: 'character', subTab: 'build', anchor: 'foundation-class' });
    expect(find(list, 'foundation:species')?.fix).toEqual({ page: 'character', subTab: 'identity', anchor: 'foundation-species' });
    expect(find(list, 'foundation:background')?.fix).toEqual({ page: 'character', subTab: 'identity', anchor: 'foundation-background' });
    // The wizard owns these steps, so a wizard-mode judgement does not repeat them.
    expect(idsOf(items(blank, { mode: 'wizard' }))).toEqual([]);
  });
  it('G-01: each foundation clears when it is chosen, and a chosen class then owes its normal picks', () => {
    const withClass = items({ ...createCharacter('T'), level: 1, classes: [{ id: 'fighter', level: 1 }] });
    expect(idsOf(withClass)).not.toContain('foundation:class');
    expect(idsOf(withClass)).toEqual(expect.arrayContaining(['foundation:species', 'foundation:background', 'class-skills:fighter']));
    expect(idsOf(items(make([], { level: 1 })))).toEqual(['foundation:class']);
    expect(idsOf(items({ ...createCharacter('T'), ...COMPLETE_ORIGIN, species: undefined }))).toEqual(['foundation:class', 'foundation:species']);
  });  it('G-16: the Pact of the Tome item is editable on the sheet (the Pact card is on the Spells page)', () => {
    const c = make([{ id: 'warlock', level: 5 }], { classChoices: { 'warlock.invocations': ['pact-of-the-tome'] } });
    expect(find(items(c), 'pact-of-the-tome')).toMatchObject({ sheetEditable: true });
  });
});