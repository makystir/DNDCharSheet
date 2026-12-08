/**
 * Everything the character still owes at the current level, in one place.
 *
 * The Advancement page renders these as its "Choices Pending" list, and the
 * navigation reads `total` for the badge on the Advancement tab, so both always
 * agree. Nothing here is a game rule: each part comes from the logic module that
 * owns it (feat slots, expertise, class choices, spell picks, ...).
 */

import type { Character } from '../types/character';
import { characterCompleteness, unrecordedHpLevels as unrecordedHp } from './completeness';
import type { CompletenessArea } from './completeness';
import type { Breakdown } from './breakdown';
import type { CompletenessItem } from './completeness';
import { subclassOwedEntries } from './classes';
import { featSlotAssignments, fightingStyleSlotOpen, fightingStyleSlots } from './feats';
import { featSlotLevels } from './advancement';
import { expertiseStatus } from './expertise';
import { languagePicksStatus } from './language-picks';
import { choiceStatus } from './class-choices';
import { pendingMulticlassPicks } from './multiclass-picks';
import { pendingSpellPicks } from './spell-picks-pending';
import { illegalSpellSelections } from './spellcasting';

export interface PendingChoices {
  /** Fighting Style feats not yet chosen (one per class with the feature). */
  unfilledFightingStyles: ReturnType<typeof fightingStyleSlots>;
  /** Levels with an open feat / Ability Score Improvement slot. */
  unfilledFeatLevels: number[];
  /** Ids of the classes that owe a subclass (that class's own level reached, none chosen). */
  subclassDue: string[];
  /** Levels 2+ with no recorded Hit Point choice. */
  unrecordedHpLevels: number[];
  /**
   * Whether unrecorded HP levels count as owed (in `total`). Only with the rolled
   * HP house rule on: otherwise an unrecorded level simply uses the fixed value,
   * which PHB 2024 "Gaining a Level" allows ("Instead of rolling, you can use the
   * fixed value"), so nothing is owed.
   */
  hpCountsAsOwed: boolean;
  expertise: ReturnType<typeof expertiseStatus>;
  languagePicks: ReturnType<typeof languagePicksStatus>;
  classChoices: ReturnType<typeof choiceStatus>;
  pendingClassChoiceCount: number;
  pendingMulticlassCount: number;
  spellPicks: ReturnType<typeof pendingSpellPicks>;
  illegalSpells: ReturnType<typeof illegalSpellSelections>;
  /**
   * Badge items of the completeness model that have no dedicated row on the Level Up page (class
   * skills, Weapon Mastery, Pact of the Tome, origin items, an earned level, a Primal Companion).
   * The page lists them as link rows so its heading count matches the nav badge.
   */
  otherItems: CompletenessItem[];
  /** The number of badge items of the completeness model (what the nav badge shows). */
  total: number;
}

/** Ids (exact or prefix) of the model items the Level Up page already shows with their own pickers or rows. */
const ROWS_ON_LEVEL_UP: readonly string[] = [
  'subclass:',
  'fighting-style:',
  'slot:feat:',
  'hp-unrecorded:',
  'expertise',
  'feature-languages',
  'choice:',
  'multiclass:',
  'spells:',
  'mystic-arcanum:',
  'illegal-spells',
];

/** Collects every owed choice for a character. */
export function pendingChoices(character: Character): PendingChoices {
  const unfilledFeatLevels = featSlotAssignments(character, featSlotLevels(character))
    .filter((a) => a.filled === undefined)
    .map((a) => a.level);
  // PHB 2024 "Multiclassing": each class gains its subclass at its OWN level.
  const subclassDue = subclassOwedEntries(character).map(({ data }) => data.id);
  const unrecordedHpLevels = unrecordedHp(character);
  const hpCountsAsOwed = character.houseRules?.rolledHp === true;
  // Expertise owed by class features counts as one item (the picker is inline).
  const expertise = expertiseStatus(character);
  // Feature languages owed (Rogue L1 Thieves' Cant, Ranger L2 Deft Explorer): one item.
  const languagePicks = languagePicksStatus(character);
  // Class-feature choices (Metamagic, Invocations, Maneuvers, ...) and multiclass
  // skill / instrument picks: one item per group.
  const classChoices = choiceStatus(character);
  const pendingClassChoiceCount = classChoices.filter((s) => s.remaining > 0).length;
  const pendingMulticlassCount = pendingMulticlassPicks(character).length;
  // Owed spell picks, made on the Spells page.
  const spellPicks = pendingSpellPicks(character);
  // Stored spells that are not on the class's spell list (import / class change).
  const illegalSpells = illegalSpellSelections(character);
  // A class with the Fighting Style feature that has not picked its feat yet.
  const unfilledFightingStyles = fightingStyleSlots(character).filter(fightingStyleSlotOpen);

  const badgeItems = characterCompleteness(character).filter((item) => item.countsInBadge);
  const total = badgeItems.length;
  const otherItems = badgeItems.filter((item) => !ROWS_ON_LEVEL_UP.some((prefix) => item.id === prefix || item.id.startsWith(prefix)));

  return {
    unfilledFightingStyles,
    unfilledFeatLevels,
    subclassDue,
    unrecordedHpLevels,
    hpCountsAsOwed,
    expertise,
    languagePicks,
    classChoices,
    pendingClassChoiceCount,
    pendingMulticlassCount,
    spellPicks,
    illegalSpells,
    otherItems,
    total,
  };
}

/** Just the count of owed items, for the navigation badge. */
export function pendingChoiceCount(character: Character): number {
  return characterCompleteness(character).filter((item) => item.countsInBadge).length;
}
const AREA_LABELS: Record<CompletenessArea, string> = {
  origin: 'Species and background',
  class: 'Class',
  level: 'Level up',
  spells: 'Spells',
  proficiency: 'Proficiencies',
  equipment: 'Equipment',
};

/** How the badge count is made up: one component per area, zero areas included (calculated-totals rule). */
export function choiceCountBreakdown(character: Character): Breakdown {
  const items = characterCompleteness(character).filter((item) => item.countsInBadge);
  const components = (Object.keys(AREA_LABELS) as CompletenessArea[]).map((area) => ({
    label: AREA_LABELS[area],
    value: items.filter((item) => item.area === area).length,
  }));
  return { total: items.length, components };
}
