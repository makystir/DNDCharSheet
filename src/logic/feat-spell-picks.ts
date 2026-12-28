/**
 * Spell picks for feats taken in a later feat slot (Magic Initiate, Fey-Touched, Shadow-Touched, Ritual Caster).
 * The rules live in feat-spell-rules.ts (PHB 2024 chapter 5 "Feat List"); this module adds what is still owed and
 * the pure apply function the Spells page picker writes through.
 *
 * Stored in `FeatSelection.choices.spells` (the shape the Origin Magic Initiate picker already writes), so the
 * granted spell sources, the Spells page, the free-cast trackers and the duplicate checks read them without a new
 * field. Old saves have no `choices.spells` on these feats; the picks are then simply owed.
 *
 * Replacing a saved pick: Magic Initiate's "Spell Change" (PHB 2024 p.201) lets the player replace one on gaining a
 * level. The other three feats print no replacement, so a complete set is locked unless the opt-in retraining house
 * rule is on (Tasha's 2020 "Character Options", 5e / 2014 rules; the same switch as the other retraining).
 *
 * Pure: no React, no storage.
 */
import type { Character, FeatSelection } from '../types/character';
import { getFeat } from '../data/feats';
import { characterFeats, storedFeats } from './feats';
import { featSpellProgress, featSpellRule, invalidFeatSpellPicks, legalFeatSpellPicks, featNeedsSpellPicks } from './feat-spell-rules';
import type { FeatSpellPicks } from './feat-spell-rules';
import { featPickSource, proficienciesAlreadyGranted } from './proficiency-granted';
import { retrainingEnabled } from './retraining';

/** A feat in a feat slot that takes spell picks, with how many are made and owed. */
export interface FeatSpellOwed {
  selection: FeatSelection;
  /** The pick source id (`feat:<level>:<featId>`), used to exclude its own picks from the duplicate check. */
  key: string;
  featName: string;
  have: number;
  need: number;
}

/** Every feat taken in a slot that takes spell picks (picks made or not), in the order taken. */
export function featSpellSelections(character: Character): FeatSpellOwed[] {
  return storedFeats(character)
    .filter((s) => s.level > 0 && s.grantedBy === undefined && featNeedsSpellPicks(s.featId))
    .map((selection) => ({
      selection,
      key: featPickSource(selection),
      featName: getFeat(selection.featId)?.name ?? selection.featId,
      ...featSpellProgress(selection, character.level),
    }));
}

/** The slot feats whose spell picks are still owed (Ritual Caster owes one more when the Proficiency Bonus rises). */
export function pendingFeatSpellPicks(character: Character): FeatSpellOwed[] {
  return featSpellSelections(character).filter((f) => f.have < f.need);
}

/** Whether a feat's saved picks are locked: complete, not Magic Initiate (Spell Change), and no retraining house rule. */
export function featSpellPicksLocked(character: Character, selection: FeatSelection): boolean {
  if (featSpellRule(selection.featId)?.list) return false;
  const { have, need } = featSpellProgress(selection, character.level);
  return have >= need && !retrainingEnabled(character);
}

/**
 * Save the spell picks of the feat taken at `ref.level`. Returns the character unchanged (same reference) when the
 * feat is not in that slot, a pick is not legal for the feat (wrong spell level, list, school or Ritual tag, too
 * many, a repeat), a spell is already granted by another source (the same spell under two abilities is not allowed),
 * or a locked pick would be replaced.
 */
export function applyFeatSpellPicks(character: Character, ref: { featId: string; level: number }, picks: FeatSpellPicks): Character {
  const feats = storedFeats(character);
  const index = feats.findIndex((f) => f.featId === ref.featId && f.level === ref.level && f.grantedBy === undefined);
  if (ref.level <= 0 || index < 0 || !featNeedsSpellPicks(ref.featId)) return character;
  const selection = feats[index];
  const spells: NonNullable<NonNullable<FeatSelection['choices']>['spells']> = {
    cantrips: [...picks.cantrips],
    level1: [...picks.level1],
    ...(picks.ability ? { ability: picks.ability } : {}),
  };
  const next: FeatSelection = { ...selection, choices: { ...selection.choices, spells } };
  if (invalidFeatSpellPicks(character, next) !== undefined) return character;
  const held = proficienciesAlreadyGranted(character, 'spell', [featPickSource(selection)]);
  if ([...spells.cantrips, ...spells.level1].some((id) => held[id] !== undefined)) return character;
  const before = legalFeatSpellPicks(selection);
  const kept = new Set<string>([...spells.cantrips, ...spells.level1]);
  const dropsPick = [...before.cantrips, ...before.level1].some((id) => !kept.has(id));
  if (dropsPick && featSpellPicksLocked(character, selection)) return character;
  const updated = [...feats];
  updated[index] = next;
  return { ...character, advancement: { ...character.advancement, feats: updated } };
}

/** A Magic Initiate feat the character holds, and where its spell picks are changed. */
export interface MagicInitiateHeld {
  featId: string;
  featName: string;
  /** 0 for a background or Versatile (Origin) feat, otherwise the level the feat was taken at. */
  level: number;
}

/**
 * Every Magic Initiate feat the character holds (background, Human Versatile or a feat slot), for the Level Up
 * Spell Change reminder. PHB 2024 p.201 "Magic Initiate": "Spell Change. Whenever you gain a new level, you can
 * replace one of the spells you chose for this feat with a different spell of the same level from the chosen
 * spell list." The sheet pickers already allow the replacement; this only lists the feats so the page can say so.
 */
export function magicInitiateHeld(character: Character): MagicInitiateHeld[] {
  return characterFeats(character)
    .filter((s) => s.grantedBy === undefined && s.featId.startsWith('magic-initiate'))
    .map((s) => ({ featId: s.featId, featName: getFeat(s.featId)?.name ?? s.featId, level: s.level }));
}