import { describe, it, expect } from 'vitest';
import { createCharacter } from '../../storage/character-store';
import type { Character } from '../../types/character';
import { CLASS_LIST } from '../../data/classes';
import type { ClassId } from '../../data/classes';
import { SPECIES_LIST } from '../../data/species';
import { applyBackground } from '../backgrounds';
import { choiceOptions } from '../../components/pages/sheet-helpers';
import { backgroundOpenItems, creationOpenItems, speciesOpenItems } from '../creation-open-items';

const fresh = (classId: ClassId): Character => ({
  ...createCharacter('T'),
  level: 1,
  classes: [{ id: classId, level: 1, skillChoices: [] }],
});

const required = (c: Character) => creationOpenItems(c).filter((i) => i.kind === 'required');
const ids = (c: Character) => required(c).map((i) => i.id);

// What a level 1 character of each class still owes before it has made any pick
// (PHB 2024 Core <Class> Traits and level 1 features).
const EXPECTED: Record<string, string[]> = {
  barbarian: ['class-skills-', 'weapon-mastery'],
  bard: ['class-skills-', 'choice-bard.instruments'],
  cleric: ['class-skills-', 'choice-cleric.divineOrder'],
  druid: ['class-skills-', 'choice-druid.primalOrder'],
  fighter: ['class-skills-', 'fighting-style-fighter', 'weapon-mastery'],
  monk: ['class-skills-', 'choice-monk.tool'],
  paladin: ['class-skills-', 'weapon-mastery'],
  ranger: ['class-skills-', 'weapon-mastery'],
  rogue: ['class-skills-', 'weapon-mastery', 'feature-expertise-', 'feature-languages-'],
  sorcerer: ['class-skills-'],
  warlock: ['class-skills-', 'choice-warlock.invocations'],
  wizard: ['class-skills-'],
};

describe('creationOpenItems: required class choices', () => {
  it('covers all 12 classes', () => {
    expect(Object.keys(EXPECTED).sort()).toEqual(CLASS_LIST.map((c) => c.id).sort());
  });
  for (const cls of CLASS_LIST) {
    it(`${cls.name}: lists the level 1 picks still owed, each with an edit target`, () => {
      const items = required(fresh(cls.id));
      // The species and background are not chosen here, so only class items appear.
      expect(items.map((i) => i.id).sort()).toEqual([...EXPECTED[cls.id]].sort());
      for (const item of items) {
        expect(item.editTarget).toMatch(/^(skills|features)$/);
        expect(item.reason.length).toBeGreaterThan(0);
      }
    });
  }

  it('drops a pick once it is made', () => {
    const c = fresh('fighter');
    const done: Character = {
      ...c,
      classes: [{ id: 'fighter', level: 1, skillChoices: ['athletics', 'perception'] }],
      weaponMasteries: ['greatsword', 'longsword', 'handaxe'],
    };
    expect(ids(done)).toEqual(['fighting-style-fighter']);
  });

  it('puts spell shortfalls in warnings, never in required', () => {
    const wizard = fresh('wizard');
    const all = creationOpenItems(wizard);
    const warnings = all.filter((i) => i.kind === 'warning');
    expect(warnings.map((w) => w.editTarget)).toEqual(['spells', 'spells', 'spells']);
    expect(required(wizard).some((i) => i.editTarget === 'spells')).toBe(false);
    // Required items are listed before warnings.
    expect(all.findIndex((i) => i.kind === 'warning')).toBeGreaterThan(all.findLastIndex((i) => i.kind === 'required'));
  });

  it('warns about an unpicked equipment choice of the chosen option, and clears it when picked', () => {
    const bard = fresh('bard');
    const open = creationOpenItems(bard, { classOption: 'A', classPicks: {} }).filter((i) => i.editTarget === 'equipment');
    expect(open.length).toBeGreaterThan(0);
    expect(open.every((i) => i.kind === 'warning')).toBe(true);
    const picks = Object.fromEntries(open.map((i) => [i.label, 'Lute']));
    const after = creationOpenItems(bard, { classOption: 'A', classPicks: picks }).filter((i) => i.editTarget === 'equipment');
    expect(after).toEqual([]);
  });

  it('adds no equipment warning when the wizard state is not supplied (a saved character)', () => {
    expect(creationOpenItems(fresh('bard')).some((i) => i.editTarget === 'equipment')).toBe(false);
  });

  it('only the weapon mastery and species items can be fixed on the sheet', () => {
    const withHref = creationOpenItems(fresh('fighter')).filter((i) => i.sheetHref);
    expect(withHref.map((i) => i.id)).toEqual(['weapon-mastery']);
  });
});

describe('speciesOpenItems', () => {
  for (const species of SPECIES_LIST) {
    const specs = species.choices ?? [];
    it(`${species.name}: needs ${specs.length} sub-choice(s) and two languages`, () => {
      const open = speciesOpenItems(species.id, {}, []);
      // A Human also owes the Versatile Origin feat (PHB 2024 Human).
      const versatile = species.id === 'human' ? ['species-versatile'] : [];
      expect(open.map((i) => i.id)).toEqual([...specs.map((s) => `species-${s.field}`), 'creation-languages', ...versatile]);
      expect(open.every((i) => i.kind === 'required' && i.editTarget === 'species')).toBe(true);

      const chosen = Object.fromEntries(specs.map((s) => [s.field, choiceOptions(s)[0].id]));
      const feat = { featId: 'alert' };
      expect(speciesOpenItems(species.id, chosen, ['elvish'], feat).map((i) => i.id)).toEqual(['creation-languages']);
      expect(speciesOpenItems(species.id, chosen, ['elvish', 'dwarvish'], feat)).toEqual([]);
    });
  }

  it('counts a repeated language once', () => {
    expect(speciesOpenItems('dwarf', {}, ['elvish', 'elvish']).map((i) => i.id)).toEqual(['creation-languages']);
  });

  it('has nothing to ask before a species is chosen', () => {
    expect(speciesOpenItems(undefined, {}, [])).toEqual([]);
  });

  it('includes the size choice for Human, Aasimar and Tiefling', () => {
    for (const id of ['human', 'aasimar', 'tiefling']) {
      expect(speciesOpenItems(id, {}, ['a', 'b']).map((i) => i.id)).toContain('species-size');
    }
  });
});

describe('backgroundOpenItems', () => {
  it('requires a tool for the five backgrounds that let the player choose its kind', () => {
    for (const id of ['artisan', 'entertainer', 'guard', 'noble', 'soldier']) {
      const open = backgroundOpenItems(id, undefined).filter((i) => i.id === 'background-tool');
      expect(open.map((i) => i.id)).toEqual(['background-tool']);
      expect(open[0].editTarget).toBe('background');
      expect(backgroundOpenItems(id, 'Dice Set').filter((i) => i.id === 'background-tool')).toEqual([]);
    }
  });

  it('asks nothing of a background with a fixed tool', () => {
    // Acolyte owes only its Magic Initiate picks (PHB 2024 p.201), never a tool.
    expect(backgroundOpenItems('acolyte', undefined).map((i) => i.id)).toEqual(['background-feat-picks']);
  });

  it('is read from a built character: the tool is missing until applyBackground stores it', () => {
    const base = fresh('fighter');
    const noTool = applyBackground(base, 'soldier', { abilityAllocation: [{ ability: 'str', amount: 2 }, { ability: 'con', amount: 1 }], equipmentChoice: 'B' }, 0);
    expect(creationOpenItems(noTool).some((i) => i.id === 'background-tool')).toBe(true);
    const withTool = applyBackground(base, 'soldier', { abilityAllocation: [{ ability: 'str', amount: 2 }, { ability: 'con', amount: 1 }], toolProficiency: 'Dice Set', equipmentChoice: 'B' }, 0);
    expect(creationOpenItems(withTool).some((i) => i.id === 'background-tool')).toBe(false);
  });
});

describe('creationOpenItems: species and languages on a character', () => {
  it('reads species sub-choices and creation languages from the built character', () => {
    const elf: Character = { ...fresh('wizard'), species: { id: 'elf' } };
    expect(ids(elf)).toEqual(expect.arrayContaining(['species-elvenLineage', 'species-spellcastingAbility', 'species-keenSensesSkill', 'creation-languages']));
    const done: Character = {
      ...elf,
      species: { id: 'elf', elvenLineage: 'highElf', spellcastingAbility: 'int', keenSensesSkill: 'perception' },
      languages: { chosen: ['elvish', 'dwarvish'] },
    };
    expect(ids(done).some((i) => i.startsWith('species-') || i === 'creation-languages')).toBe(false);
  });
});
describe('origin feat picks as open items (FEAT-13)', () => {
  const tools3 = ["Smith's Tools", "Mason's Tools", "Potter's Tools"];
  it('asks Artisan (Crafter), Entertainer (Musician), Charlatan, Noble and Scribe (Skilled) for their picks', () => {
    for (const [id, tool] of [['artisan', "Smith's Tools"], ['entertainer', 'Lute'], ['charlatan', undefined], ['noble', 'Dice Set'], ['scribe', undefined]] as const) {
      const open = backgroundOpenItems(id, tool).filter((i) => i.id === 'background-feat-picks');
      expect(open, id).toHaveLength(1);
      expect(open[0]).toMatchObject({ kind: 'required', editTarget: 'background', have: 0, need: 3 });
      expect(open[0].reason).toMatch(/pick 3 more/);
      expect(open[0].sheetHref).toBeUndefined();
    }
  });
  it('is satisfied by the right picks and by nothing else', () => {
    expect(backgroundOpenItems('artisan', "Smith's Tools", { tools: tools3 }).map((i) => i.id)).toEqual([]);
    // A tool outside the Fast Crafting table does not count for Crafter.
    expect(backgroundOpenItems('artisan', "Smith's Tools", { tools: ["Thieves' Tools", 'x', 'y'] }).map((i) => i.id)).toEqual(['background-feat-picks']);
    expect(backgroundOpenItems('scribe', undefined, { skills: ['stealth'], tools: ["Thieves' Tools", 'Dice Set'] })).toEqual([]);
    expect(backgroundOpenItems('scribe', undefined, { skills: ['stealth'] })[0]).toMatchObject({ have: 1, need: 3 });
  });
  it('requires the Magic Initiate spells and ability (FEAT-05, PHB 2024 p.201)', () => {
    const item = (spells?: { cantrips: string[]; level1: string[]; ability?: 'int' | 'wis' | 'cha' }) =>
      backgroundOpenItems('sage', undefined, spells ? ({ spells } as never) : undefined);
    expect(item()[0]).toMatchObject({ id: 'background-feat-picks', kind: 'required', have: 0, need: 4 });
    expect(item()[0].reason).toBe('pick 2 wizard cantrips, 1 level 1 wizard spell, the spellcasting ability for Magic Initiate (Wizard)');
    expect(item({ cantrips: ['fire-bolt'], level1: ['magic-missile'] })[0].reason).toBe('pick 1 wizard cantrip, the spellcasting ability for Magic Initiate (Wizard)');
    expect(item({ cantrips: ['fire-bolt', 'light'], level1: ['magic-missile'], ability: 'int' })).toEqual([]);
  });
  it('asks nothing of a background whose feat has no picks', () => {
    expect(backgroundOpenItems('farmer', undefined).map((i) => i.id)).toEqual([]);
    expect(backgroundOpenItems('soldier', 'Dice Set').map((i) => i.id)).toEqual([]);
  });
  it('requires a Versatile feat of a Human, a different one than the background gives, and its picks', () => {
    const base = (v = {}) => speciesOpenItems('human', { size: 'medium', skillfulSkill: 'stealth' }, ['a', 'b'], v).map((i) => i.id);
    expect(base()).toEqual(['species-versatile']);
    expect(base({ featId: 'grappler' })).toEqual(['species-versatile']);
    expect(base({ featId: 'alert', backgroundFeatId: 'alert' })).toEqual(['species-versatile']);
    expect(base({ featId: 'alert', backgroundFeatId: 'tough' })).toEqual([]);
    // Skilled is Repeatable (PHB 2024 L8536), so a Skilled background and Versatile Skilled is allowed.
    expect(base({ featId: 'skilled', backgroundFeatId: 'skilled' })).toEqual(['species-versatile-picks']);
    expect(base({ featId: 'musician', backgroundFeatId: 'tough', picks: { tools: ['Lute', 'Drum', 'Flute'] } })).toEqual([]);
  });
  it('is read from a built character: the picks sit on the level 0 feat and on the species', () => {
    const base = fresh('fighter');
    const alloc = [{ ability: 'dex' as const, amount: 2 }, { ability: 'int' as const, amount: 1 }];
    const noPicks = applyBackground(base, 'scribe', { abilityAllocation: alloc, equipmentChoice: 'B' }, 0);
    expect(creationOpenItems(noPicks).some((i) => i.id === 'background-feat-picks')).toBe(true);
    const picked = applyBackground(
      base,
      'scribe',
      { abilityAllocation: alloc, equipmentChoice: 'B', featChoices: { skills: ['stealth'], tools: ['Dice Set', "Smith's Tools"] } },
      0,
    );
    expect(creationOpenItems(picked).some((i) => i.id === 'background-feat-picks')).toBe(false);
    const human = { ...picked, species: { id: 'human', versatileFeat: 'crafter' } } as Character;
    expect(creationOpenItems(human).map((i) => i.id)).toContain('species-versatile-picks');
  });
});
