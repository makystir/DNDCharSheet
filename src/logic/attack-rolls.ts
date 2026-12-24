/**
 * Attack and damage rolls for the Combat page's weapon cards. The player resolves
 * the fight at the table, so an attack roll is a d20 + bonus total for the DM; the
 * app never compares it to an Armor Class.
 *
 * - The attack roll's default Advantage / Disadvantage comes from the character's
 *   OWN conditions that always apply (logic/attacks.ts `attackerConditionSuggestions`,
 *   read from the condition catalog). Situational ones are listed for the player to
 *   decide. Any Advantage with any Disadvantage cancels (PHB 2024 "Advantage and
 *   Disadvantage").
 * - A natural 20 on an attack roll is a Critical Hit and a natural 1 always misses,
 *   judged on the die (PHB 2024 "Rolling 20 or 1", L466-471).
 * - A Critical Hit doubles the damage dice, not the flat bonus (PHB 2024 "Critical
 *   Hits"); the roll itself is logic/attacks.ts `rollWeaponDamage`.
 */

import type { Character } from '../types/character';
import type { Breakdown } from './breakdown';
import type { D20Mode } from './dice';
import { combineD20Mode } from './dice';
import { attackerConditionSuggestions } from './attacks';
import { getCondition } from '../data/conditions';
import { entrySubclass, resolveClasses } from './classes';

export interface AttackModeAdvice {
  /** The roll mode to start with (from conditions that always apply). */
  mode: D20Mode;
  /** One line per source, for the roll dialog. */
  notes: string[];
}

export function attackModeAdvice(character: Character): AttackModeAdvice {
  const suggestions = attackerConditionSuggestions(character);
  const fixed = suggestions.filter((s) => !s.situational);
  const mode = combineD20Mode(
    fixed.some((s) => s.side === 'advantage'),
    fixed.some((s) => s.side === 'disadvantage'),
  );
  const notes = suggestions.map((s) => {
    const name = getCondition(s.conditionId as never)?.name ?? s.conditionId;
    const side = s.side === 'advantage' ? 'Advantage' : 'Disadvantage';
    return s.situational ? `${name}: ${side}. ${s.situational}` : `${name}: ${side}.`;
  });
  return { mode, notes };
}

/** The lowest d20 face that is a Critical Hit on a weapon or Unarmed Strike attack roll, and where it comes from. */
export interface CriticalRange {
  /** 20 normally; 19 with Improved Critical; 18 with Superior Critical. */
  min: number;
  /** The feature that lowers it, or null for the natural-20-only default. */
  source: string | null;
}

/**
 * Critical Hit range for attack rolls with weapons and Unarmed Strikes.
 * PHB 2024 "Fighter: Champion" (L4319): Improved Critical, "Your attack rolls with weapons and
 * Unarmed Strikes can score a Critical Hit on a roll of 19 or 20 on the d20". Superior Critical
 * (L4329): "can now score a Critical Hit on a roll of 18-20". Read from the subclass feature
 * data (`mechanics.critRangeMin`) at the class level reached; the lowest value wins (the
 * features do not stack, the later one replaces the earlier). Spell attack rolls are not
 * covered by the wording, so they are not read here.
 */
export function criticalRange(character: Character): CriticalRange {
  let best: CriticalRange = { min: 20, source: null };
  for (const { entry } of resolveClasses(character)) {
    const subclass = entrySubclass(entry);
    for (const f of subclass?.features ?? []) {
      const min = f.mechanics?.critRangeMin;
      if (typeof min === 'number' && f.level <= entry.level && min < best.min) best = { min, source: f.name };
    }
  }
  return best;
}

/** True when a natural d20 face is a Critical Hit for this range. */
export function isCriticalFace(natural: number, range: CriticalRange | number): boolean {
  return natural >= (typeof range === 'number' ? range : range.min);
}

/** "Critical on 19-20 (Improved Critical)" for the attack tooltip, or null when only a natural 20 counts. */
export function criticalRangeNote(range: CriticalRange): string | null {
  return range.source === null ? null : `Critical on ${range.min}-20 (${range.source})`;
}

/** The attack breakdown with the Critical range added to its note (unchanged when only a natural 20 counts). */
export function withCriticalNote(breakdown: Breakdown, range: CriticalRange): Breakdown {
  const line = criticalRangeNote(range);
  if (line === null) return breakdown;
  return { ...breakdown, note: breakdown.note ? `${breakdown.note}. ${line}` : line };
}

/** What a natural die means on an attack roll. */
export function attackNaturalNote(natural: number, critMin = 20): string | null {
  if (natural >= critMin) {
    return natural === 20
      ? 'Natural 20: a Critical Hit (double the damage dice).'
      : `Natural ${natural}: a Critical Hit (double the damage dice), because you crit on ${critMin}-20.`;
  }
  if (natural === 1) return 'Natural 1: the attack misses.';
  return null;
}