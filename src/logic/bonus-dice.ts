/**
 * Bonus dice added to the next d20 roll by hand (improvement program A2).
 *
 * A convenience for dice the table already adds: Bless (PHB 2024 spell, Docs/PlayersHandbook.md L11439: the target
 * adds 1d4 to an attack roll or saving throw), Guidance (L13773: 1d4 to an ability check using the chosen skill)
 * and Bardic Inspiration (L2735: the creature rolls the die and adds the number to the d20; the die is a d6, d8,
 * d10 or d12 by Bard level). The app tracks no duration, no uses and no target: the player adds a die when
 * the table grants one, and it is rolled and spent with the next d20 roll. Which rolls a die may be added to
 * stays the player's call. This reverses the earlier "no control" decision (in-session program, open point 7).
 */
import type { BreakdownComponent } from './breakdown';
import { rollDie } from './dice';
import type { RNG } from './random';
/** The die sizes offered: the sizes Bless, Guidance and Bardic Inspiration use. */
export const BONUS_DIE_SIDES = [4, 6, 8, 10, 12] as const;
/** Suggested sources; any label is allowed. */
export const BONUS_DIE_SOURCES = ['Bless', 'Guidance', 'Bardic Inspiration'] as const;
const DEFAULT_LABEL = 'Bonus die';
const MAX_LABEL_CHARS = 30;
/** One bonus die waiting for the next roll. */
export interface BonusDie {
  id: string;
  /** Faces: one of {@link BONUS_DIE_SIDES}. */
  sides: number;
  /** Where it came from, e.g. 'Bless'. */
  label: string;
}
/** A trimmed, length-limited label; 'Bonus die' when empty. */
export function cleanBonusLabel(raw: string): string {
  const text = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL_CHARS);
  return text === '' ? DEFAULT_LABEL : text;
}
/** "Bless +1d4" */
export function bonusDieText(die: Pick<BonusDie, 'sides' | 'label'>): string {
  return `${die.label} +1d${die.sides}`;
}
/** Roll every die once. The component label names the source and the die, e.g. "Bless (1d4)"; the value is the face. */
export function rollBonusDice(dice: readonly BonusDie[], rng: RNG): BreakdownComponent[] {
  return dice.map((die) => ({ label: `${die.label} (1d${die.sides})`, value: rollDie(rng, die.sides) }));
}
/** Log detail for the dice rolled with a roll, e.g. 'Bless (1d4) +3'; undefined when there are none. */
export function bonusDetail(bonus: readonly BreakdownComponent[]): string | undefined {
  return bonus.length > 0 ? bonus.map((b) => `${b.label} +${b.value}`).join(', ') : undefined;
}
