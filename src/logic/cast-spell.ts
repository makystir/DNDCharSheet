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
import { wizardBookIds } from './savant-core';
import { getSpell, type SpellId } from '../data/spells';
import type { Character } from '../types/character';
import { addEffect } from './combat-effects';
import { setConcentrating } from './concentration';
import { appendEvent } from './event-log';
import { grantedSpellSources } from './granted-spells';
import { knownSpellsByClass } from './known-spells';
import { parseSpellDuration } from './spell-duration';
import { planCast, spendForCast, type CastPlan, type SlotCastPlan } from './spell-slot-spend';
import { characterResources, spendResource } from './resources';

export interface CastOutcome {
  character: Character;
  message: string;
  /** Set when the spell has a duration the Effects tracker can count (see trackOfferFor). */
  track?: TrackOffer;
}

/** What the "Track N rounds" toast action adds to the Effects list. */
export interface TrackOffer {
  spellId: string;
  name: string;
  rounds: number;
  concentration: boolean;
}

/** The Track offer for a spell: only a duration that parses to a round count (spell-duration.ts). */
export function trackOfferFor(spellId: string): TrackOffer | undefined {
  const spell = getSpell(spellId);
  if (!spell) return undefined;
  const parsed = parseSpellDuration(spell.duration);
  if (parsed.kind !== 'rounds' || parsed.rounds === undefined) return undefined;
  return { spellId, name: spell.name, rounds: parsed.rounds, concentration: spell.concentration };
}

/** Add the effect a Track offer describes (Bless: 10 rounds, linked to its Concentration). */
export function trackSpellEffect(character: Character, offer: TrackOffer, id: string): Character {
  return addEffect(
    character,
    { name: offer.name, rounds: offer.rounds, spellId: offer.spellId, concentration: offer.concentration },
    id,
  );
}

/**
 * PHB 2024 "Casting Without Slots" > "Rituals" (p.235): a spell with the Ritual tag can be cast as a Ritual, which
 * takes 10 minutes longer and expends no slot (so it can't be cast at a higher level), and "to cast a spell as a
 * Ritual, a spellcaster must have it prepared". The rule is general: any caster of any class (Bard, Cleric, Druid,
 * Paladin, Ranger, Sorcerer, Warlock, Wizard) with a Ritual-tagged spell prepared can use it, so there is no per-class
 * flag. The Warlock's Pact of the Tome rituals count as prepared (known-spells.ts). Wizard "Ritual Adept" (level 1):
 * a Ritual-tagged spell in the spellbook can be cast as a Ritual without being prepared.
 * The always-prepared spells of a feat (Ritual Caster, Magic Initiate, Fey-Touched, Shadow-Touched; PHB 2024 chapter 5)
 * count as prepared too.
 */
export function canCastAsRitual(character: Character, spellId: string): boolean {
  if (isPreparedRitual(character, spellId)) return true;
  const spell = getSpell(spellId);
  if (!spell || !spell.ritual) return false;
  return wizardBookIds(character, 'wizard', character.spellcasting?.byClass?.wizard?.spellbook ?? []).some((id) => id === spellId);
}

/** A Ritual-tagged spell the character has prepared (class list, Pact of the Tome or an always-prepared feat spell). */
function isPreparedRitual(character: Character, spellId: string): boolean {
  const spell = getSpell(spellId);
  if (!spell || !spell.ritual) return false;
  if (knownSpellsByClass(character).some((c) => c.prepared.includes(spellId as SpellId))) return true;
  return grantedSpellSources(character).some((s) => s.origin === 'feat' && s.alwaysPrepared && s.spells.includes(spellId as SpellId));
}
/** The Ritual Caster feat's Quick Ritual tracker that still has its use (feat:ritual-caster[@n].quick-ritual), if any. */
function quickRitualTracker(character: Character): string | undefined {
  return characterResources(character).find((s) => /^feat:ritual-caster(@\d+)?\.quick-ritual$/.test(s.id) && s.remaining > 0)?.id;
}
/** True when Quick Ritual can cast this spell now: a prepared Ritual spell and an unspent Quick Ritual use. */
export function canCastQuickRitual(character: Character, spellId: string): boolean {
  return isPreparedRitual(character, spellId) && quickRitualTracker(character) !== undefined;
}
/**
 * PHB 2024 "Ritual Caster" feat (p.206), Quick Ritual: cast a prepared Ritual spell at its regular casting time
 * rather than the extended time, with no spell slot, once until a Long Rest. Unlike the Wizard's Ritual Adept the
 * spell must be prepared. Returns null when the spell or the unspent use is missing.
 */
export function castSpellAsQuickRitual(character: Character, spellId: string): CastOutcome | null {
  const spell = getSpell(spellId);
  const tracker = quickRitualTracker(character);
  if (!spell || !tracker || !isPreparedRitual(character, spellId)) return null;
  let next = spendResource(character, tracker);
  let message = `Cast ${spell.name} with Quick Ritual (regular casting time, no spell slot; used until a Long Rest).`;
  if (spell.concentration) {
    const out = setConcentrating(next, spellId as SpellId, true);
    next = out.character;
    message = `${message} ${out.message}`;
  }
  next = appendEvent(next, {
    category: 'combat',
    type: 'spell-quick-ritual',
    summary: `Cast ${spell.name} with Quick Ritual (no spell slot).`,
    payload: { spellId, resourceId: tracker },
  });
  return { character: next, message, track: trackOfferFor(spellId) };
}
/**
 * Cast a spell as a Ritual: no slot, no upcast, 10 minutes longer. A spell that needs Concentration still
 * starts it, and the cast is written to the combat log. Returns null when the spell is not castable so.
 */
export function castSpellAsRitual(character: Character, spellId: string): CastOutcome | null {
  const spell = getSpell(spellId);
  if (!spell || !canCastAsRitual(character, spellId)) return null;
  let next = character;
  let message = `Cast ${spell.name} as a Ritual (+10 minutes, no spell slot).`;
  if (spell.concentration) {
    const out = setConcentrating(next, spellId as SpellId, true);
    next = out.character;
    message = `${message} ${out.message}`;
  }
  next = appendEvent(next, {
    category: 'combat',
    type: 'spell-ritual',
    summary: `Cast ${spell.name} as a Ritual (+10 minutes, no spell slot).`,
    payload: { spellId },
  });
  return { character: next, message, track: trackOfferFor(spellId) };
}

/**
 * Cast a species or feat spell without a spell slot, spending one use of its tracker
 * (`resourceId`, see resources.ts). PHB 2024 p.190 / p.197 (lineage and legacy spells: once per
 * Long Rest), p.191 (Forest Gnome Speak with Animals: Proficiency Bonus times) and p.201 (Magic
 * Initiate level 1 spell: once per Long Rest). Starts Concentration like any cast and logs it.
 * Returns null when the spell is unknown or no use is left.
 */
export function castSpellWithoutSlot(character: Character, spellId: string, resourceId: string): CastOutcome | null {
  const spell = getSpell(spellId);
  if (!spell) return null;
  const state = characterResources(character).find((s) => s.id === resourceId);
  if (!state || state.remaining <= 0) return null;
  let next = spendResource(character, resourceId);
  let message = `Cast ${spell.name} without a spell slot (${state.remaining - 1} of ${state.max} left until a Long Rest).`;
  if (spell.concentration) {
    const out = setConcentrating(next, spellId as SpellId, true);
    next = out.character;
    message = `${message} ${out.message}`;
  }
  next = appendEvent(next, {
    category: 'combat',
    type: 'spell-free-cast',
    summary: `Cast ${spell.name} without a spell slot.`,
    payload: { spellId, resourceId },
  });
  return { character: next, message, track: trackOfferFor(spellId) };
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
  return { character: next, message, track: trackOfferFor(spellId) };
}
