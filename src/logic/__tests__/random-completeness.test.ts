import { describe, it, expect } from 'vitest';
import { CLASS_LIST } from '../../data/classes';
import { SPECIES_LIST } from '../../data/species';
import { BACKGROUND_LIST } from '../../data/backgrounds';
import { createCharacter } from '../../storage/character-store';
import { characterCompleteness } from '../completeness';
import { pendingChoiceCount } from '../pending-choices';
import { createSeededRng } from '../random';
import { generateRandomCharacter } from '../personal-details-generation';
import { choiceGrantedProficiencies } from '../class-choice-effects';
import { armorTrainings } from '../feats';
import { classEquipmentOptions, grantStartingEquipment, resolveOptionItems } from '../starting-equipment';
import { getArmor } from '../../data/armor';

/**
 * Decision 6 of the assistant-fixes program: a character from the random generator (the Welcome
 * screen's "Fully Random" path, `generateRandomCharacter`) has no open required item, in the
 * wizard's judgement and on the sheet.
 */

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

describe('random generator completeness', () => {
  for (const cls of CLASS_LIST) {
    it(`${cls.id}: no required item for any sampled species and background`, () => {
      SEEDS.forEach((seed, i) => {
        const species = SPECIES_LIST[(seed * 3 + i) % SPECIES_LIST.length].id;
        const background = BACKGROUND_LIST[(seed * 5 + i) % BACKGROUND_LIST.length].id;
        const c = generateRandomCharacter(createSeededRng(seed * 7919 + cls.id.length), {
          classId: cls.id,
          speciesId: species,
          backgroundId: background,
        });
        for (const mode of ['sheet', 'wizard'] as const) {
          const required = characterCompleteness(c, { mode }).filter((item) => item.severity === 'required');
          expect(
            required.map((r) => `${r.id}: ${r.reason}`),
            `${cls.id} ${species} ${background} seed ${seed} (${mode})`,
          ).toEqual([]);
        }
        // Nothing owed at all in the Level Up badge either.
        expect(pendingChoiceCount(c), `${cls.id} ${species} ${background} seed ${seed}`).toBe(0);
      });
    });
  }

  it('the fully random path (no options) is complete for many seeds', () => {
    for (let seed = 100; seed < 160; seed += 1) {
      const c = generateRandomCharacter(createSeededRng(seed));
      const required = characterCompleteness(c).filter((item) => item.severity === 'required');
      expect(required.map((r) => r.id), `seed ${seed} ${c.classes?.[0]?.id} ${c.species?.id}`).toEqual([]);
    }
  });

  it('a random Protector Cleric wears the armor the wizard would give', () => {
    let seen = 0;
    for (let seed = 1; seed < 400 && seen < 6; seed += 1) {
      const c = generateRandomCharacter(createSeededRng(seed), { classId: 'cleric' });
      if (!(c.classChoices?.['cleric.divineOrder'] ?? []).includes('protector')) continue;
      seen += 1;
      // The wizard applies the Order first, then grants the gear. Rebuild that order from the same items.
      const gearOnly = (c.inventory ?? []).filter((i) => i.kind === 'armor' || i.kind === 'weapon');
      const wizardLike = grantStartingEquipment(
        { ...createCharacter('W'), level: 1, classes: [{ id: 'cleric', level: 1 }], classChoices: { 'cleric.divineOrder': ['protector'] } },
        { items: gearOnly, goldGp: 0, spentCopper: 0 },
      );
      expect(c.equipped?.armorItemId, `seed ${seed}`).toBe(wizardLike.equipped?.armorItemId);
      expect(c.equipped?.shieldItemId, `seed ${seed}`).toBe(wizardLike.equipped?.shieldItemId);
      // And no dangling untrained-armor note.
      expect(characterCompleteness(c).filter((i) => i.id.startsWith('dangling:')).map((i) => i.id)).toEqual([]);
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('a Protector is trained for Heavy armor and wears the heaviest trained piece in option A', () => {
    const option = classEquipmentOptions('cleric').find((o) => o.id === 'A')!;
    const items = resolveOptionItems(option, {}, createSeededRng(1)).items;
    const base = { ...createCharacter('P'), level: 1, classes: [{ id: 'cleric' as const, level: 1 }] };
    const protector = { ...base, classChoices: { 'cleric.divineOrder': ['protector'] } };
    expect(choiceGrantedProficiencies(protector).armor).toContain('Heavy armor');
    expect(armorTrainings(protector).has('heavy')).toBe(true);
    const worn = grantStartingEquipment(protector, { items, goldGp: 0, spentCopper: 0 }).equipped?.armorItemId;
    const plain = grantStartingEquipment(base, { items, goldGp: 0, spentCopper: 0 }).equipped?.armorItemId;
    const ac = (id: string | undefined) => getArmor(items.find((i) => i.id === id)?.catalogId ?? '')?.baseAc ?? 0;
    expect(ac(worn)).toBeGreaterThanOrEqual(ac(plain));
  });

  it('a random Warden Druid wears the Medium armor the Order allows when its gear has any', () => {
    let seen = 0;
    for (let seed = 1; seed < 400 && seen < 6; seed += 1) {
      const c = generateRandomCharacter(createSeededRng(seed), { classId: 'druid' });
      if (!(c.classChoices?.['druid.primalOrder'] ?? []).includes('warden')) continue;
      seen += 1;
      const trainings = armorTrainings(c);
      const worn = c.inventory?.find((i) => i.id === c.equipped?.armorItemId);
      const armor = worn?.catalogId ? getArmor(worn.catalogId) : undefined;
      if (armor) expect(trainings.has(armor.category), `seed ${seed}`).toBe(true);
    }
    expect(seen).toBeGreaterThan(0);
  });
});
