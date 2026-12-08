/**
 * Elemental Adept feat: the damage type of Energy Mastery.
 *
 * PHB 2024 "Elemental Adept" (Docs/PlayersHandbook.md L8678-8688, General feat, Prerequisite: Level 4+, Spellcasting
 * or Pact Magic Feature): "Energy Mastery. Choose one of the following damage types: Acid, Cold, Fire, Lightning, or
 * Thunder ... Repeatable. You can take this feat more than once, but you must choose a different damage type each
 * time for Energy Mastery."
 *
 * The type is stored on the feat selection as `choices.damageType`. A type another copy already holds is refused.
 * The feat prints no way to change the type, so a type is chosen once (the retraining house rule replaces the feat).
 *
 * Pure: no React, no storage.
 */
import type { Character, FeatSelection } from '../types/character';
import { storedFeats } from './feats';
export const ELEMENTAL_ADEPT_FEAT_ID = 'elemental-adept';
/** The feat's Prerequisite: Level 4+ (PHB 2024 L8680). */
export const ELEMENTAL_ADEPT_MIN_LEVEL = 4;
/** The five damage types the feat offers (PHB 2024 L8685). */
export const ELEMENTAL_ADEPT_TYPES = ['acid', 'cold', 'fire', 'lightning', 'thunder'] as const;
export type ElementalAdeptType = (typeof ELEMENTAL_ADEPT_TYPES)[number];
export const isElementalAdeptType = (value: unknown): value is ElementalAdeptType =>
  typeof value === 'string' && (ELEMENTAL_ADEPT_TYPES as readonly string[]).includes(value);
/** Elemental Adept copies taken in a feat slot. */
export function elementalAdeptSelections(character: Character): FeatSelection[] {
  return storedFeats(character).filter((f) => f.featId === ELEMENTAL_ADEPT_FEAT_ID && f.level > 0 && f.grantedBy === undefined);
}
/** The saved damage type of a selection, when it is one of the five. */
export function elementalAdeptTypeOf(selection: FeatSelection | undefined): ElementalAdeptType | undefined {
  const type = selection?.choices?.damageType;
  return isElementalAdeptType(type) ? type : undefined;
}
/** Damage types other copies of the feat already hold (excluding the copy at `exceptLevel`), with the source in words. */
export function elementalAdeptTaken(character: Character, exceptLevel?: number): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of elementalAdeptSelections(character)) {
    if (f.level === exceptLevel) continue;
    const type = elementalAdeptTypeOf(f);
    if (type !== undefined) out[type] = `your Elemental Adept feat (level ${f.level})`;
  }
  return out;
}
export interface ElementalAdeptOption {
  type: ElementalAdeptType;
  /** Why the type cannot be picked (the source named), when it cannot. */
  blockedBy?: string;
}
/** The five types, those another copy holds marked with the source. */
export function elementalAdeptOptions(character: Character, exceptLevel?: number): ElementalAdeptOption[] {
  const taken = elementalAdeptTaken(character, exceptLevel);
  return ELEMENTAL_ADEPT_TYPES.map((type) => ({ type, ...(taken[type] !== undefined ? { blockedBy: taken[type] } : {}) }));
}
/** The reason a not-yet-stored selection's damage type is illegal, or undefined. */
export function invalidElementalAdeptPick(character: Character, selection: FeatSelection): string | undefined {
  if (selection.featId !== ELEMENTAL_ADEPT_FEAT_ID) return undefined;
  const type = selection.choices?.damageType;
  if (type === undefined) return undefined;
  if (!isElementalAdeptType(type)) return 'Choose Acid, Cold, Fire, Lightning or Thunder.';
  const taken = elementalAdeptTaken(character, selection.level)[type];
  if (taken !== undefined) return `${type} is already chosen by ${taken}.`;
  return undefined;
}
/**
 * Choose the damage type of the Elemental Adept feat taken at `ref.level`. Returns the character unchanged (same
 * reference) when the feat is not in that slot, the slot is below level 4, the type is not one of the five, another
 * copy already holds it, or this copy already has a type.
 */
export function applyElementalAdeptType(character: Character, ref: { level: number }, type: string): Character {
  const feats = storedFeats(character);
  const index = feats.findIndex((f) => f.featId === ELEMENTAL_ADEPT_FEAT_ID && f.level === ref.level && f.grantedBy === undefined);
  if (index < 0 || ref.level < ELEMENTAL_ADEPT_MIN_LEVEL) return character;
  const selection = feats[index];
  if (elementalAdeptTypeOf(selection) !== undefined) return character;
  const next: FeatSelection = { ...selection, choices: { ...selection.choices, damageType: type } };
  if (!isElementalAdeptType(type) || invalidElementalAdeptPick(character, next) !== undefined) return character;
  const updated = [...feats];
  updated[index] = next;
  return { ...character, advancement: { ...character.advancement, feats: updated } };
}
