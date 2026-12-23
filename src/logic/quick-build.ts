/**
 * Quick build: the defaults the creation wizard fills in once the player has chosen a class, a
 * background and a species (simplicity pass 2, item 31; design in
 * .agents/tasks/simplicity-pass-2/quick-build-design.md).
 *
 * Pure logic, no React and no storage. Every default is one of three tiers:
 *  - A: the Player's Handbook prints the recommendation (cite the page).
 *  - B: a legal option picked by logic the wizard already uses for its "Use suggestions" buttons.
 *       The PHB gives no recommendation, so the UI calls it "Suggested", never "Recommended".
 *  - C: no documented default. Quick leaves it empty and Review lists it as an open item.
 * Nothing here is a rule of its own: counts and pools come from the logic that owns them
 * (starting-choices, starting-spells, creation-features, weapon-mastery).
 */
import type { Ability, Character, SkillId } from '../types/character';
import { ABILITIES } from '../types/character';
import { allFeats } from '../data/feats';
import { getWeapon } from '../data/weapons';
import { recommendedSpellsFor } from '../data/recommended-spells';
import type { WizardSpellPicks } from './pact-tome';
import { standardArray } from './ability-score-generation';
import { recommendedArray } from './class-guidance';
import { skillsUsingPrimaryAbility } from './creation-guidance';
import { creationFeatureNeeds } from './creation-features';
import type { WizardFeatures } from './creation-features';
import { effectiveSkillTraining } from './skills';
import { proficienciesAlreadyGranted } from './proficiency-granted';
import { classEquipmentOptions, entryItem } from './starting-equipment';
import { classSkillPickState, startingChoicesFor } from './starting-choices';
import { capCantripPicks, startingSpellPools } from './starting-spells';
import { masteryEligibleForCharacter } from './weapon-mastery';

/** The three choices a Quick build still asks the player for. */
export interface QuickTriple {
  classId: string;
  backgroundId: string;
  speciesId: string;
}

/** What Quick fills in for the Skills, Ability Scores and Spells steps. */
export interface QuickPlan {
  /** Pool index of the Standard Array (15, 14, 13, 12, 10, 8) per ability. */
  arrayAssignment: Partial<Record<Ability, number>>;
  /** Class skills, never one another source already grants, never a replacement pick. */
  skillChoices: SkillId[];
  /** Recommended starting spells; a Wizard's prepared spells are left for the player. */
  spellPicks: WizardSpellPicks;
}

/** True when two triples name the same class, background and species. */
export const sameQuickTriple = (a: QuickTriple | null, b: QuickTriple): boolean =>
  a !== null && a.classId === b.classId && a.backgroundId === b.backgroundId && a.speciesId === b.speciesId;

/**
 * Places a recommended score table on the Standard Array: each ability gets the pool index of its
 * value, each index used once. The table is a permutation of the array, so every ability is filled.
 */
export function arrayAssignmentFor(recommended: Record<Ability, number>): Partial<Record<Ability, number>> {
  const pool = standardArray();
  const assignment: Partial<Record<Ability, number>> = {};
  const taken = new Set<number>();
  for (const ability of ABILITIES) {
    const idx = pool.findIndex((v, i) => v === recommended[ability] && !taken.has(i));
    if (idx !== -1) {
      assignment[ability] = idx;
      taken.add(idx);
    }
  }
  return assignment;
}

/** Weapons of the class's starting package A that the character may take Weapon Mastery in, minus `chosen`. */
export function packageAMasteryCandidates(preview: Character, classId: string, chosen: readonly string[]): string[] {
  const packageA = classEquipmentOptions(classId).find((o) => o.id === 'A');
  const ids = (packageA?.entries ?? [])
    .map((entry) => entryItem(entry))
    .filter((i) => i?.kind === 'weapon' && i.catalogId)
    .map((i) => i?.catalogId as string);
  return [...new Set(ids)].filter((id) => {
    const w = getWeapon(id);
    return w !== undefined && !chosen.includes(id) && masteryEligibleForCharacter(preview, w);
  });
}

/**
 * The plan for a character built from the wizard's current choices (`preview` has the class, background and
 * species). Undefined for a class without a recommended array (unknown id).
 */
export function quickPlan(preview: Character): QuickPlan | undefined {
  const entry = preview.classes?.[0];
  if (!entry) return undefined;
  const classId = entry.id;
  // D1, tier A. PHB 2024 "Standard Array by Class" (p.38).
  const recommended = recommendedArray(classId);
  if (!recommended) return undefined;

  // D3, tier B. Class skills that use the class's main ability. The PHB lists the options and the count only.
  // Picks already made are ignored so a re-apply never counts them against itself.
  const fresh: Character = { ...preview, classes: [{ ...entry, skillChoices: [] }, ...(preview.classes ?? []).slice(1)] };
  const state = classSkillPickState(fresh);
  const skillChoices = state ? skillsUsingPrimaryAbility(classId, state.options).slice(0, state.need) : [];

  return { arrayAssignment: arrayAssignmentFor(recommended), skillChoices, spellPicks: quickSpellPicks(fresh, classId) };
}

/**
 * D5, tier A. The starting spells the PHB recommends in the class description (recommended-spells.ts), kept to
 * what the class can pick, never a spell another source already grants, never above the class's counts.
 */
function quickSpellPicks(preview: Character, classId: string): WizardSpellPicks {
  const choices = startingChoicesFor(classId)?.spells;
  const pools = startingSpellPools(classId);
  const rec = recommendedSpellsFor(classId);
  if (!choices || !pools || !rec) return {};
  const held = proficienciesAlreadyGranted(preview, 'spell', [`class-spells:${classId}`]);
  const free = (id: string) => held[id] === undefined;
  const cantripIds = new Set<string>(pools.cantrips.map((s) => s.id));
  const leveledIds = new Set<string>(pools.leveled.map((s) => s.id));
  const picks: WizardSpellPicks = {};
  if (choices.cantrips > 0) {
    const wanted = rec.cantrips.filter((id) => cantripIds.has(id) && free(id));
    picks.cantrips = capCantripPicks(wanted, pools.required, choices.cantrips);
  }
  const leveled = rec.level1.filter((id) => leveledIds.has(id) && !pools.alwaysPrepared.includes(id) && free(id));
  if (choices.spellbook !== null) {
    // Wizard: PHB 2024 Wizard "Spellbook" gives six spells; which four to prepare is the player's choice.
    picks.spellbook = leveled.slice(0, choices.spellbook);
  } else if (choices.prepared > 0) {
    picks.prepared = leveled.slice(0, choices.prepared);
  }
  return picks;
}

/**
 * The Class Features defaults, read from a preview that already has the Quick skills and package A gear:
 *  - D6, tier A: Fighter Fighting Style Defense (PHB 2024 Fighter, "Fighting Style": "Defense is recommended").
 *  - D7, tier A: Rogue Expertise in Sleight of Hand and Stealth, only the ones the Rogue is proficient in
 *    (PHB 2024 Rogue, "Expertise").
 *  - D8, tier B: Weapon Mastery in package A weapons the class can use (the PHB gives the count, no list).
 * It never sets a Divine / Primal Order or an invocation: the PHB recommends none.
 */
export function quickFeaturePicks(preview: Character, classId: string): WizardFeatures {
  const needs = creationFeatureNeeds(classId);
  const out: WizardFeatures = {};
  if (needs.fightingStyle && allFeats().some((f) => f.id === 'defense' && f.category === 'fighting-style')) {
    out.fightingStyle = 'defense';
  }
  if (needs.expertise > 0) {
    const recommendedSkills: SkillId[] = ['sleightOfHand', 'stealth'];
    const expertise = recommendedSkills.filter((id) => effectiveSkillTraining(preview, id).proficient).slice(0, needs.expertise);
    if (expertise.length > 0) out.expertise = expertise;
  }
  if (needs.weaponMastery > 0) {
    const weapons = packageAMasteryCandidates(preview, classId, []).slice(0, needs.weaponMastery);
    if (weapons.length > 0) out.weaponMasteries = weapons;
  }
  return out;
}
