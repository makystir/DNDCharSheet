import { describe, it, expect } from 'vitest';
import { CLASS_LIST } from '../../data/classes';
import { pendingChoices } from '../pending-choices';
import { generateRandomCharacter } from '../personal-details-generation';
import { createSeededRng } from '../random';
import { masteryChoices } from '../weapon-mastery';
import { characterFeats } from '../feats';
import { featureLanguageGrants } from '../languages';
import type { Character } from '../../types/character';
import {
  applyWizardFeatures,
  autoPickFeatures,
  creationFeatureNeeds,
  extractWizardFeatures,
  hasCreationFeatures,
  pruneExpertise,
} from '../creation-features';

/**
 * The creation wizard must leave a new character with nothing owed at level 1:
 * the Class Features step collects the level 1 feature picks the other steps
 * do not (PHB 2024 class feature tables).
 */
describe('level 1 class feature picks (Class Features step)', () => {
  it('knows which level 1 picks each class makes', () => {
    const table = Object.fromEntries(CLASS_LIST.map((c) => [c.id, creationFeatureNeeds(c.id)]));
    expect(table.fighter).toMatchObject({ fightingStyle: true, weaponMastery: 3 });
    expect(table.cleric.choiceKeys).toEqual(['cleric.divineOrder']);
    expect(table.druid.choiceKeys).toEqual(['druid.primalOrder']);
    expect(table.warlock.choiceKeys).toEqual(['warlock.invocations']);
    expect(table.rogue).toMatchObject({ expertise: 2, weaponMastery: 2 });
    for (const id of ['barbarian', 'paladin', 'ranger']) expect(table[id].weaponMastery, id).toBe(2);
    // Paladin and Ranger get Fighting Style at level 2, not 1.
    expect(table.paladin.fightingStyle).toBe(false);
    expect(table.ranger.fightingStyle).toBe(false);
    // Bard (3 instruments) and Monk (one tool) pick a tool at level 1 (PHB 2024 Core Bard / Monk Traits).
    expect(table.bard.choiceKeys).toEqual(['bard.instruments']);
    expect(table.monk.choiceKeys).toEqual(['monk.tool']);
    for (const id of ['bard', 'monk']) expect(hasCreationFeatures(id), id).toBe(true);
    for (const id of ['sorcerer', 'wizard']) expect(hasCreationFeatures(id), id).toBe(false);
  });

  it('leaves every class with nothing owed once the picks are made', () => {
    for (const cls of CLASS_LIST) {
      for (let seed = 1; seed <= 5; seed++) {
        const c = generateRandomCharacter(createSeededRng(seed), { classId: cls.id as never });
        expect(pendingChoices(c).total, `${cls.id} seed ${seed}`).toBe(0);
        const m = masteryChoices(c);
        expect(m.chosen.length, `${cls.id} mastery`).toBe(m.cap);
      }
    }
  });

  it('round-trips the picks through a built character', () => {
    const base = generateRandomCharacter(createSeededRng(9), { classId: 'fighter' as never });
    // Strip the random picks, then apply a known set.
    const bare = { ...base, advancement: { ...base.advancement, feats: [] }, weaponMasteries: undefined };
    const picks = autoPickFeatures(bare, 'fighter', () => 0);
    const built = applyWizardFeatures(bare, 'fighter', picks, 1);
    expect(characterFeats(built).find((f) => f.grantedBy === 'fighter')?.featId).toBe(picks.fightingStyle);
    expect(extractWizardFeatures(built, 'fighter')).toEqual(picks);
  });
});

describe('feature languages need a Class Features step', () => {
  it('every class with a level 1 feature-language grant has a Class Features step to show it on', () => {
    for (const c of CLASS_LIST) {
      const grant = featureLanguageGrants({ classes: [{ id: c.id, level: 1 }] } as Character);
      if (grant.fixed.length > 0 || grant.chooseCount > 0) expect(hasCreationFeatures(c.id), c.id).toBe(true);
    }
  });
});

describe('pruneExpertise (FLOW-18)', () => {
  const rogue = (skillChoices: string[]) =>
    ({
      level: 1,
      classes: [{ id: 'rogue', level: 1, skillChoices }],
      species: { id: 'human' },
    }) as unknown as Character;

  it('keeps Expertise in proficient skills and returns the same object', () => {
    const f = { expertise: ['stealth' as const] };
    expect(pruneExpertise(rogue(['stealth', 'acrobatics']), f)).toBe(f);
  });

  it('drops an Expertise entry whose proficiency went away, keeping the other picks', () => {
    const f = { fightingStyle: 'x', expertise: ['stealth' as const, 'acrobatics' as const] };
    expect(pruneExpertise(rogue(['acrobatics']), f)).toEqual({ fightingStyle: 'x', expertise: ['acrobatics'] });
  });

  it('removes the field when no Expertise entry is left', () => {
    expect(pruneExpertise(rogue([]), { expertise: ['stealth'] })).toEqual({});
  });

  it('applyWizardFeatures never writes Expertise on a non-proficient skill', () => {
    const built = applyWizardFeatures(rogue(['acrobatics']), 'rogue', { expertise: ['stealth', 'acrobatics'] }, 1);
    expect(built.skills?.stealth?.expertise).not.toBe(true);
    expect(built.skills?.acrobatics?.expertise).toBe(true);
  });
});
