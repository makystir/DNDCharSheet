/**
 * One-tap d20 rolls (UX report P6, P7). Presentation helpers only: the d20 itself
 * is rolled by rollD20 and totalled by d20TestBreakdown in dice.ts (PHB 2024
 * "D20 Tests" and "Advantage and Disadvantage"); nothing here adds a rule.
 */
import type { Breakdown, BreakdownComponent } from './breakdown';
import { d20TestBreakdown, rollD20, type D20Mode } from './dice';
import type { RNG } from './random';

/** What a finished one-tap roll hands back (same shape as the dialog's RollPromptResult). */
export interface OneTapRoll {
  /** The raw die kept; natural 1 and 20 are judged on this, never on the total. */
  natural: number;
  /** Every face rolled (two for Advantage or Disadvantage). */
  rolls: number[];
  mode: D20Mode;
  /** d20 + modifiers + Exhaustion. */
  total: number;
  breakdown: Breakdown;
  /** Bonus dice added by hand to this roll (Bless, Guidance, Bardic Inspiration), already inside the total. */
  bonus?: BreakdownComponent[];
}

/** Roll once in `mode` and total it with the modifiers and the Exhaustion line. */
export function oneTapRoll(
  rng: RNG,
  mode: D20Mode,
  exhaustionLevel: number,
  modifiers: BreakdownComponent[] = [],
): OneTapRoll {
  const rolled = rollD20(rng, mode);
  const breakdown = d20TestBreakdown(rolled.natural, exhaustionLevel, modifiers);
  return { natural: rolled.natural, rolls: rolled.rolls, mode, total: breakdown.total, breakdown };
}

const MODE_TEXT: Record<D20Mode, string> = {
  normal: '',
  advantage: ', Advantage',
  disadvantage: ', Disadvantage',
};

/** "17 (rolled 12, Advantage)" style text for a finished roll. */
export function describeRoll(roll: Pick<OneTapRoll, 'total' | 'natural' | 'mode' | 'rolls' | 'bonus'>): string {
  const faces = roll.rolls.length > 1 ? ` of ${roll.rolls.join(' and ')}` : '';
  return `${roll.total} (rolled ${roll.natural}${faces}${MODE_TEXT[roll.mode]}${bonusText(roll.bonus)})`;
}
/** ", Bless (1d4) +3, Guidance (1d4) +2" for the bonus dice added to a roll; '' when there are none. */
export function bonusText(bonus: BreakdownComponent[] | undefined): string {
  return bonus && bonus.length > 0 ? bonus.map((b) => `, ${b.label} +${b.value}`).join('') : '';
}
