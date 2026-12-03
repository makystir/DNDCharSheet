/**
 * Cast a spell from the sheet (Combat card and Spells page). Spends a slot with the same setters the
 * slot pips use, starts Concentration through the shared logic, and builds the toast text.
 *
 * Rules: PHB 2024 "Spell Slots" (a slot of the spell's level or higher), "Casting Without Slots"
 * (a cantrip needs none) and "Concentration" (casting a Concentration spell ends the previous one),
 * all applied by spell-slot-spend.ts and concentration.ts. The one-slot-per-turn reminder is the
 * PHB 2024 "Casting Time" rule "One Spell with a Spell Slot per Turn" (Docs/PlayersHandbook.md,
 * Spellcasting chapter). The app does not apply what a higher slot does to the spell.
 */
import { getSpell, type SpellId } from '../data/spells';
import type { Character } from '../types/character';
import { setConcentrating } from './concentration';
import { planCast, spendForCast, type CastPlan, type SlotCastPlan } from './spell-slot-spend';

export interface CastOutcome {
  character: Character;
  message: string;
}

/** PHB 2024 "One Spell with a Spell Slot per Turn": shown after a Bonus Action spell uses a slot. */
export const ONE_SLOT_PER_TURN_REMINDER =
  'Reminder: on a turn you can expend only one spell slot to cast a spell (PHB, Casting Time).';

/** True when casting this spell uses a Bonus Action (its Casting Time starts with "Bonus Action"). */
export function isBonusActionSpell(castingTime: string): boolean {
  return /^bonus action/i.test(castingTime.trim());
}

/**
 * Cast `spellId`. With no `plan` the lowest valid slot is used (what the Cast button did before the slot
 * picker). Returns null for an unknown spell or when no slot can cast it.
 */
export function castSpell(character: Character, spellId: string, chosen?: SlotCastPlan): CastOutcome | null {
  const spell = getSpell(spellId);
  if (!spell) return null;
  const plan: CastPlan = chosen ?? planCast(character, spell.level);
  if (plan.kind === 'none') return null;
  let next = spendForCast(character, plan);
  let message = plan.kind === 'slot' ? `Cast ${spell.name} with a level ${plan.level} slot.` : `Cast ${spell.name}.`;
  if (spell.concentration) {
    const out = setConcentrating(next, spellId as SpellId, true);
    next = out.character;
    message = `${message} ${out.message}`;
  }
  if (plan.kind === 'slot' && isBonusActionSpell(spell.castingTime)) {
    message = `${message} ${ONE_SLOT_PER_TURN_REMINDER}`;
  }
  return { character: next, message };
}
