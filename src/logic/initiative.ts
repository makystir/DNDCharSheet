/**
 * Initiative rules (D&D 5.5e / 2024).
 *
 * PHB 2024 "Initiative": Initiative is a Dexterity check, so the modifier is
 * the Dexterity modifier plus any bonuses from features (a single generic
 * manual bonus for now; feature sources arrive in a later stage).
 *
 * Pure function returning a Breakdown (calculated-totals steering).
 */

import type { AbilityScores, Character } from '../types/character';
import { getFeat } from '../data/feats';
import { abilityModifier, proficiencyBonus } from './abilities';
import type { Breakdown } from './breakdown';
import { withExhaustion } from './conditions';
import { characterFeats } from './feats';

/** The Initiative modifier with a breakdown: Dex mod + bonus (default 0). */
export function initiativeBreakdown(
  scores: AbilityScores,
  initiativeBonus?: number,
  exhaustionLevel?: number,
  alertBonus?: number,
): Breakdown {
  const dexMod = abilityModifier(scores.dex);
  const bonus =
    initiativeBonus !== undefined && Number.isFinite(initiativeBonus)
      ? initiativeBonus
      : 0;
  const base: Breakdown = {
    total: dexMod + bonus + (alertBonus ?? 0),
    components: [
      { label: 'Dex mod', value: dexMod },
      { label: 'Bonus', value: bonus },
      ...(alertBonus !== undefined
        ? [{ label: 'Alert (Proficiency Bonus)', value: alertBonus }]
        : []),
    ],
  };
  // Exhaustion (PHB 2024 L21024) is added ONLY for the static display total
  // (pass the level). The roll path omits it and adds the penalty itself.
  return exhaustionLevel === undefined ? base : withExhaustion(base, exhaustionLevel);
}

/**
 * The Alert feat's Initiative rider: the character's Proficiency Bonus when the
 * feat is held (PHB 2024 "Alert" Origin feat: "When you roll Initiative, you
 * can add your Proficiency Bonus to the roll"), else undefined. The Initiative
 * Swap half of the feat stays descriptive text.
 */
export function alertInitiativeBonus(character: Character): number | undefined {
  const held = characterFeats(character).some((f) =>
    getFeat(f.featId)?.mechanics.fixed?.includes('initiative:+proficiency-bonus'),
  );
  return held ? proficiencyBonus(character.level) : undefined;
}
