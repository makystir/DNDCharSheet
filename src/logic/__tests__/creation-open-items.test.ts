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
      expect(open.map((i) => i.id)).toEqual([...specs.map((s) => `species-${s.field}`), 'creation-languages']);
      expect(open.every((i) => i.kind === 'required' && i.editTarget === 'species')).toBe(true);

      const chosen = Object.fromEntries(specs.map((s) => [s.field, choiceOptions(s)[0].id]));
      expect(speciesOpenItems(species.id, chosen, ['elvish']).map((i) => i.id)).toEqual(['creation-languages']);
      expect(speciesOpenItems(species.id, chosen, ['elvish', 'dwarvish'])).toEqual([]);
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
      const open = backgroundOpenItems(id, undefined);
      expect(open.map((i) => i.id)).toEqual(['background-tool']);
      expect(open[0].editTarget).toBe('background');
      expect(backgroundOpenItems(id, 'Dice Set')).toEqual([]);
    }
  });

  it('asks nothing of a background with a fixed tool', () => {
    expect(backgroundOpenItems('acolyte', undefined)).toEqual([]);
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
