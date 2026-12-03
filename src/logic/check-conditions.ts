/**
 * How the character's conditions change an ability check or a skill check, for the
 * one-tap check rolls. Read straight from the condition catalog's machine-checkable
 * flags (data/conditions.ts `mechanics`), so no rule is restated here. A skill check
 * is an ability check, so one function covers both.
 *
 * PHB 2024 (Docs/PlayersHandbook.md):
 *  - Poisoned [Condition] (L21388-21394): Disadvantage on attack rolls and ability checks.
 *  - Frightened [Condition] (L21062-21068): Disadvantage on ability checks and attack
 *    rolls while the source of fear is within line of sight. The app cannot know that,
 *    so the caller passes what the player ticked.
 *  - Blinded [Condition] (L20675-20681): you automatically fail any ability check that
 *    requires sight. Deafened [Condition] (L20939-20943): the same for hearing. Which
 *    checks need a sense is the DM's call, so these are notes, never a suggestion.
 * Conditions come from `effectiveConditionIds`, which includes those implied by others
 * and by 0 HP. Saving throws are not ability checks and are handled by save-conditions.ts.
 */

import type { Character } from '../types/character';
import type { D20Mode } from './dice';
import { getCondition } from '../data/conditions';
import { effectiveConditionIds } from './hit-points-state';

export interface CheckConditionEffects {
  /** Names of the conditions that always give Disadvantage on ability checks (Poisoned). */
  disadvantageFrom: string[];
  /** Names of the conditions that give Disadvantage while the source of fear is in sight (Frightened). */
  disadvantageWhileInSightFrom: string[];
  /** Conditions that make a check requiring a sense an automatic failure. */
  autoFailNotes: { condition: string; sense: 'sight' | 'hearing' }[];
}

export function checkConditionEffects(character: Character): CheckConditionEffects {
  const out: CheckConditionEffects = { disadvantageFrom: [], disadvantageWhileInSightFrom: [], autoFailNotes: [] };
  for (const id of effectiveConditionIds(character)) {
    const cond = getCondition(id);
    if (!cond) continue;
    const m = cond.mechanics;
    if (m.abilityChecks === 'disadvantage') out.disadvantageFrom.push(cond.name);
    if (m.abilityChecks === 'disadvantage-while-source-in-sight') out.disadvantageWhileInSightFrom.push(cond.name);
    if (m.autoFailChecksRequiring) out.autoFailNotes.push({ condition: cond.name, sense: m.autoFailChecksRequiring });
  }
  return out;
}

export interface CheckAdvice {
  mode: D20Mode;
  /** One line for the roll dialog, or undefined when no condition applies. */
  hint?: string;
}

/**
 * The suggested roll mode and a short note for an ability or skill check.
 * `sourceInSight` is the player's answer to "Is the source of your fear in line of sight?".
 * This only suggests; the player can switch mode with the Normal / Adv / Dis chips.
 */
export function checkAdvice(character: Character, sourceInSight: boolean): CheckAdvice {
  const fx = checkConditionEffects(character);
  const sources = [...fx.disadvantageFrom, ...(sourceInSight ? fx.disadvantageWhileInSightFrom : [])];
  const notes: string[] = [];
  if (sources.length > 0) notes.push(`${sources.join(', ')}: Disadvantage on ability checks.`);
  for (const n of fx.autoFailNotes) {
    notes.push(`${n.condition}: you automatically fail any ability check that requires ${n.sense}.`);
  }
  return {
    mode: sources.length > 0 ? 'disadvantage' : 'normal',
    ...(notes.length > 0 ? { hint: notes.join(' ') } : {}),
  };
}
