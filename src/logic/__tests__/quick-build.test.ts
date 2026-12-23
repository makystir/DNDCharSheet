import { describe, it, expect } from 'vitest';
import type { Ability, Character, SkillId } from '../../types/character';
import { ABILITIES, SKILLS } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { CLASS_LIST, getClass } from '../../data/classes';
import { getSpell } from '../../data/spells';
import { standardArray } from '../ability-score-generation';
import { applyBackground } from '../backgrounds';
import { skillsUsingPrimaryAbility } from '../creation-guidance';
import { classSkillPickState, startingChoicesFor } from '../starting-choices';
import { startingSpellPools } from '../starting-spells';
import { effectiveSkillTraining } from '../skills';
import { applyWizardFeatures } from '../creation-features';
import { arrayAssignmentFor, packageAMasteryCandidates, quickFeaturePicks, quickPlan, sameQuickTriple } from '../quick-build';

/**
 * Quick build defaults (item 31). The expected values below are typed from the book, not imported from the
 * module under test:
 *  - PHB 2024 "Standard Array by Class" (p.38, Docs/PlayersHandbook.md L1701-1716; the Fighter's Wis is OCR "lO" = 10).
 *  - PHB 2024 class descriptions, "Spellcasting" (Bard p.59, Cleric p.69, Druid p.79, Paladin p.109, Ranger p.119,
 *    Sorcerer p.139, Warlock pp.153-154, Wizard p.165).
 *  - PHB 2024 Fighter "Fighting Style" (p.91: "Defense is recommended"), Rogue "Expertise" (p.129: "Sleight of Hand and
 *    Stealth are recommended if you have proficiency in them").
 */
const PHB_ARRAY: Record<string, [number, number, number, number, number, number]> = {
  barbarian: [15, 13, 14, 10, 12, 8],
  bard: [8, 14, 12, 13, 10, 15],
  cleric: [14, 8, 13, 10, 15, 12],
  druid: [8, 12, 14, 13, 15, 10],
  fighter: [15, 14, 13, 8, 10, 12],
  monk: [12, 15, 13, 10, 14, 8],
  paladin: [15, 10, 13, 8, 12, 14],
  ranger: [12, 15, 13, 8, 14, 10],
  rogue: [12, 15, 13, 14, 10, 8],
  sorcerer: [10, 13, 14, 8, 12, 15],
  warlock: [8, 14, 13, 12, 10, 15],
  wizard: [8, 12, 13, 15, 14, 10],
};
/** Cantrips, then level 1 spells, each class's description recommends. */
const PHB_SPELLS: Record<string, { cantrips: string[]; level1: string[] }> = {
  bard: { cantrips: ['dancing-lights', 'vicious-mockery'], level1: ['charm-person', 'color-spray', 'dissonant-whispers', 'healing-word'] },
  cleric: { cantrips: ['guidance', 'sacred-flame', 'thaumaturgy'], level1: ['bless', 'cure-wounds', 'guiding-bolt', 'shield-of-faith'] },
  druid: { cantrips: ['druidcraft', 'produce-flame'], level1: ['animal-friendship', 'cure-wounds', 'faerie-fire', 'thunderwave'] },
  paladin: { cantrips: [], level1: ['heroism', 'searing-smite'] },
  ranger: { cantrips: [], level1: ['cure-wounds', 'ensnaring-strike'] },
  sorcerer: { cantrips: ['light', 'prestidigitation', 'shocking-grasp', 'sorcerous-burst'], level1: ['burning-hands', 'detect-magic'] },
  warlock: { cantrips: ['eldritch-blast', 'prestidigitation'], level1: ['charm-person', 'hex'] },
  wizard: { cantrips: ['light', 'mage-hand', 'ray-of-frost'], level1: ['detect-magic', 'feather-fall', 'mage-armor', 'magic-missile', 'sleep', 'thunderwave'] },
};
/** A simple background per class (fixed tool, no feat picks): its two skills. */
const BACKGROUND_FOR: Record<string, string> = {
  barbarian: 'sailor',
  bard: 'wayfarer',
  cleric: 'sailor',
  druid: 'hermit',
  fighter: 'criminal',
  monk: 'sailor',
  paladin: 'sailor',
  ranger: 'wayfarer',
  rogue: 'merchant',
  sorcerer: 'wayfarer',
  warlock: 'wayfarer',
  wizard: 'merchant',
};
const ALLOCATION = [{ ability: 'con' as Ability, amount: 2 }, { ability: 'wis' as Ability, amount: 1 }];

function preview(classId: string, backgroundId: string, over: Partial<Character> = {}): Character {
  const base: Character = {
    ...createCharacter('Pip'),
    level: 1,
    classes: [{ id: classId as never, level: 1, skillChoices: [] }],
    species: { id: 'halfling' } as never,
    ...over,
  };
  return applyBackground(base, backgroundId as never, { abilityAllocation: ALLOCATION, equipmentChoice: 'A' }, 1);
}

describe('quick build plan, per class (all 12)', () => {
  it('covers every class in the catalog', () => {
    expect(CLASS_LIST.map((c) => c.id).sort()).toEqual(Object.keys(PHB_ARRAY).sort());
  });

  describe.each(Object.keys(PHB_ARRAY))('%s', (classId) => {
    const character = preview(classId, BACKGROUND_FOR[classId]);
    const plan = quickPlan(character)!;

    it('places the Standard Array by class (tier A, PHB p.38), each value once', () => {
      expect(plan).toBeDefined();
      const pool = standardArray();
      const scores = ABILITIES.map((a) => pool[plan.arrayAssignment[a] as number]);
      expect(scores).toEqual(PHB_ARRAY[classId]);
      const used = ABILITIES.map((a) => plan.arrayAssignment[a]);
      expect(new Set(used).size).toBe(6);
    });

    it('suggests only class-list skills that use the main ability and no skill another source grants (tier B)', () => {
      const state = classSkillPickState(character)!;
      const classList = getClass(classId)!.skillChoices.from;
      const granted = new Set(SKILLS.map((s) => s.id).filter((id) => effectiveSkillTraining(character, id).proficient));
      expect(plan.skillChoices.length).toBeLessThanOrEqual(state.need);
      expect(new Set(plan.skillChoices).size).toBe(plan.skillChoices.length);
      for (const skill of plan.skillChoices) {
        expect(classList === 'any' || classList.includes(skill)).toBe(true);
        expect(granted.has(skill)).toBe(false);
        expect(skillsUsingPrimaryAbility(classId, [skill])).toEqual([skill]);
      }
    });

    it('picks the recommended starting spells within the class counts (tier A)', () => {
      const choices = startingChoicesFor(classId)!.spells;
      const rec = PHB_SPELLS[classId];
      if (!choices || !rec) {
        expect(plan.spellPicks).toEqual({});
        return;
      }
      const pools = startingSpellPools(classId)!;
      const cantrips = plan.spellPicks.cantrips ?? [];
      expect(cantrips.length).toBe(choices.cantrips);
      for (const id of cantrips) expect(rec.cantrips.concat(pools.required)).toContain(id);
      const leveled = choices.spellbook !== null ? (plan.spellPicks.spellbook ?? []) : (plan.spellPicks.prepared ?? []);
      expect(leveled.length).toBe(choices.spellbook ?? choices.prepared);
      for (const id of leveled) {
        expect(rec.level1).toContain(id);
        expect(pools.alwaysPrepared).not.toContain(id);
        expect(getSpell(id)).toBeDefined();
      }
      // A Wizard's four prepared spells are the player's choice (no documented default).
      if (choices.spellbook !== null) expect(plan.spellPicks.prepared ?? []).toEqual([]);
      else expect(plan.spellPicks.spellbook ?? []).toEqual([]);
    });

    it('is deterministic', () => {
      expect(quickPlan(preview(classId, BACKGROUND_FOR[classId]))).toEqual(plan);
    });
  });

  it('arrayAssignmentFor gives the same placement for the same table and fills six distinct slots', () => {
    for (const [classId, row] of Object.entries(PHB_ARRAY)) {
      const table = Object.fromEntries(ABILITIES.map((a, i) => [a, row[i]])) as Record<Ability, number>;
      const assignment = arrayAssignmentFor(table);
      expect(Object.keys(assignment)).toHaveLength(6);
      expect(new Set(Object.values(assignment)).size, classId).toBe(6);
    }
  });

  it('returns undefined for an unknown class and never throws', () => {
    const c = preview('wizard', 'merchant', { classes: [{ id: 'artificer' as never, level: 1, skillChoices: [] }] });
    expect(quickPlan(c)).toBeUndefined();
    expect(quickPlan({ ...createCharacter('x'), classes: [] })).toBeUndefined();
  });
});

describe('quick build skills: duplicate prevention and the replacement rule', () => {
  it('never offers a skill the background grants (Sailor gives Acrobatics and Perception)', () => {
    const plan = quickPlan(preview('fighter', 'sailor'))!;
    expect(plan.skillChoices).toEqual(['athletics']);
    expect(plan.skillChoices).not.toContain('acrobatics');
  });
  it('Ranger + Wayfarer drops Insight and Stealth from the suggestion', () => {
    const plan = quickPlan(preview('ranger', 'wayfarer'))!;
    expect(plan.skillChoices).not.toContain('insight');
    expect(plan.skillChoices).not.toContain('stealth');
    for (const s of plan.skillChoices) expect(['acrobatics', 'sleightOfHand', 'animalHandling', 'perception', 'survival', 'nature', 'athletics', 'investigation']).toContain(s);
  });
  it('re-applying ignores picks already stored on the character', () => {
    const base = preview('wizard', 'merchant');
    const stored = quickPlan(base)!;
    const withPicks: Character = { ...base, classes: [{ id: 'wizard' as never, level: 1, skillChoices: stored.skillChoices }] };
    expect(quickPlan(withPicks)!.skillChoices).toEqual(stored.skillChoices);
  });
  it('when the class list has no suggestible skill left, nothing is filled in by replacement and the pick stays open', () => {
    // Barbarian suggests Athletics only (the one Str skill on its list). A background that grants Athletics leaves none.
    const c = preview('barbarian', 'soldier');
    const plan = quickPlan(c)!;
    expect(plan.skillChoices).toEqual([]);
    const state = classSkillPickState({ ...c, classes: [{ id: 'barbarian' as never, level: 1, skillChoices: plan.skillChoices }] })!;
    expect(state.have).toBe(0);
    expect(state.need).toBeGreaterThan(0);
  });
});

describe('quick build class features (tiers A and B)', () => {
  it('Fighter: Defense (PHB p.91), and masteries only from package A weapons', () => {
    const c = preview('fighter', 'criminal');
    const f = quickFeaturePicks(c, 'fighter');
    expect(f.fightingStyle).toBe('defense');
    expect(f.weaponMasteries).toHaveLength(3);
    const allowed = packageAMasteryCandidates(c, 'fighter', []);
    for (const id of f.weaponMasteries ?? []) expect(allowed).toContain(id);
  });
  it('Rogue: Expertise in Sleight of Hand and Stealth only when proficient (PHB p.129)', () => {
    const c = preview('rogue', 'merchant');
    const withSkills: Character = { ...c, classes: [{ id: 'rogue' as never, level: 1, skillChoices: ['sleightOfHand', 'stealth', 'acrobatics'] as SkillId[] }] };
    expect(quickFeaturePicks(withSkills, 'rogue').expertise).toEqual(['sleightOfHand', 'stealth']);
    const onlyStealth: Character = { ...c, classes: [{ id: 'rogue' as never, level: 1, skillChoices: ['stealth'] as SkillId[] }] };
    expect(quickFeaturePicks(onlyStealth, 'rogue').expertise).toEqual(['stealth']);
    expect(quickFeaturePicks(c, 'rogue').expertise).toBeUndefined();
  });
  it('never chooses a Divine Order, Primal Order or invocation (no documented default)', () => {
    for (const classId of ['cleric', 'druid', 'warlock', 'bard', 'monk']) {
      expect(quickFeaturePicks(preview(classId, 'merchant'), classId).classChoices).toBeUndefined();
    }
  });
  it('classes without a level 1 feature pick get nothing', () => {
    for (const classId of ['sorcerer', 'wizard']) expect(quickFeaturePicks(preview(classId, 'merchant'), classId)).toEqual({});
  });
  it('picks the features onto a built character without error', () => {
    const c = preview('fighter', 'criminal');
    const f = quickFeaturePicks(c, 'fighter');
    const built = applyWizardFeatures(c, 'fighter', f, 1);
    expect(built.weaponMasteries).toEqual(f.weaponMasteries);
  });
});

describe('sameQuickTriple', () => {
  const t = { classId: 'fighter', backgroundId: 'sailor', speciesId: 'human' };
  it('is true only for an identical marker', () => {
    expect(sameQuickTriple(t, { ...t })).toBe(true);
    expect(sameQuickTriple(t, { ...t, speciesId: 'elf' })).toBe(false);
    expect(sameQuickTriple(null, t)).toBe(false);
  });
});
