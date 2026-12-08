/**
 * Chosen damage Resistances: Boon of Energy Resistance and the Fiend Warlock's Fiendish Resilience.
 *
 * PHB 2024 "Boon of Energy Resistance" (Docs/PlayersHandbook.md L9156-9158, Epic Boon, Prerequisite: Level 19+):
 * "You gain Resistance to two of the following damage types of your choice: Acid, Cold, Fire, Lightning, Necrotic,
 * Poison, Psychic, Radiant, or Thunder. Whenever you finish a Long Rest, you can change your choices."
 *
 * PHB 2024 "Fiend Patron: Fiendish Resilience" (L7299-7301, Warlock level 10): "Choose one damage type, other than
 * Force, whenever you finish a Short or Long Rest. You have Resistance to that damage type until you choose a
 * different one with this feature."
 *
 * The picks are stored (Boon: `FeatSelection.choices.resistanceTypes` and `resistanceRestAt`; Fiendish Resilience:
 * `Character.fiendishResilience`) and shown read-only on the sheet and in the Take Damage hint. They are NOT written
 * into the free-text `resistances` field (owner decision). A type another source already resists (species, the
 * other pick) is refused, so no pick is wasted on a Resistance that does not stack.
 *
 * The Boon's change is allowed once a Long Rest has finished since the pick (`lastLongRestAt`, as Weapon Master).
 * The app records no Short Rest time, so Fiendish Resilience can be changed whenever the player says a rest was
 * finished (flagged ambiguity); the card says so.
 *
 * Pure: no React, no storage. Reads feats from `advancement.feats` directly to avoid an import cycle with feats.ts.
 */
import type { Character, FeatSelection } from '../types/character';
import { BOON_RESISTANCE_TYPES, DAMAGE_TYPES, type DamageType } from '../data/damage-types';
import { allClasses } from './classes';
import { speciesResistances, type SpeciesResistance } from './species';
export const BOON_ENERGY_RESISTANCE_FEAT_ID = 'boon-of-energy-resistance';
/** Boon of Energy Resistance: Prerequisite Level 19+ (PHB 2024 L9150). */
export const BOON_MIN_LEVEL = 19;
/** Fiendish Resilience is a Warlock level 10 feature (PHB 2024 L7299). */
export const FIENDISH_RESILIENCE_LEVEL = 10;

/** Fiendish Resilience: any damage type other than Force (PHB 2024 L7300). */
export const FIENDISH_RESILIENCE_TYPES: readonly DamageType[] = DAMAGE_TYPES.filter((t) => t !== 'Force');
const asType = (value: unknown, from: readonly DamageType[]): DamageType | undefined => from.find((t) => t === value);
export interface ResistanceOption {
  type: DamageType;
  /** Why the type cannot be picked (the source named), when it cannot. */
  blockedBy?: string;
}
// ── Boon of Energy Resistance ───────────────────────────────────────────────────────────────────────────────
/** The Boon taken in a feat slot, if any (not repeatable, so at most one). */
export function boonSelection(character: Character): FeatSelection | undefined {
  return (character.advancement?.feats ?? []).find((f) => f.featId === BOON_ENERGY_RESISTANCE_FEAT_ID && f.level > 0 && f.grantedBy === undefined);
}
/** The saved Boon types: valid, distinct, at most two. */
export function boonTypesOf(selection: FeatSelection | undefined): DamageType[] {
  const out: DamageType[] = [];
  for (const raw of selection?.choices?.resistanceTypes ?? []) {
    const t = asType(raw, BOON_RESISTANCE_TYPES);
    if (t !== undefined && !out.includes(t)) out.push(t);
  }
  return out.slice(0, 2);
}
/** The Boon's two types are saved. */
export const boonComplete = (selection: FeatSelection | undefined): boolean => boonTypesOf(selection).length === 2;
/** Whether the Boon types can change now: a Long Rest has finished since they were chosen (PHB 2024 L9158). */
export function boonCanChange(character: Character, selection: FeatSelection | undefined = boonSelection(character)): boolean {
  if (!selection) return false;
  return (character.lastLongRestAt ?? 0) > (selection.choices?.resistanceRestAt ?? 0);
}
/** Resistances other sources give, with the source in words (species traits and Fiendish Resilience). */
export function resistanceHeldElsewhere(character: Character, except: 'boon' | 'fiend'): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of speciesResistances(character)) out[r.type] = `${r.speciesName} ${r.traitName}`;
  if (except !== 'fiend') {
    const f = fiendishResilienceType(character);
    if (f !== undefined) out[f] = 'Fiendish Resilience';
  }
  if (except !== 'boon') {
    for (const t of boonTypesOf(boonSelection(character))) out[t] = 'Boon of Energy Resistance';
  }
  return out;
}
/** The Boon types with the source that blocks each, if any. `exceptBoon` ignores the Boon's own saved picks. */
export function boonOptions(character: Character): ResistanceOption[] {
  const held = resistanceHeldElsewhere(character, 'boon');
  return BOON_RESISTANCE_TYPES.map((type) => ({ type, ...(held[type] !== undefined ? { blockedBy: held[type] } : {}) }));
}
/** The reason a not-yet-stored Boon selection's types are illegal, or undefined. */
export function invalidBoonPick(character: Character, selection: FeatSelection): string | undefined {
  if (selection.featId !== BOON_ENERGY_RESISTANCE_FEAT_ID) return undefined;
  const raw = selection.choices?.resistanceTypes;
  if (raw === undefined) return undefined;
  if (raw.length !== 2) return 'Choose two damage types.';
  const types = raw.map((t) => asType(t, BOON_RESISTANCE_TYPES));
  if (types.some((t) => t === undefined)) return 'Choose from Acid, Cold, Fire, Lightning, Necrotic, Poison, Psychic, Radiant or Thunder.';
  if (types[0] === types[1]) return 'Choose two different damage types.';
  const held = resistanceHeldElsewhere(character, 'boon');
  const clash = types.find((t) => t !== undefined && held[t] !== undefined);
  if (clash !== undefined) return `${clash} is already resisted through ${held[clash]}.`;
  return undefined;
}
/**
 * Choose, or change, the two types of the Boon taken at `ref.level`. Returns the character unchanged (same
 * reference) when the Boon is not in that slot, the slot is below level 19, the picks are not two different valid
 * types, another source already gives Resistance to one, or the types are already chosen and no Long Rest has
 * finished since.
 */
export function applyBoonResistances(character: Character, ref: { level: number }, types: readonly string[]): Character {
  const feats = character.advancement?.feats ?? [];
  const index = feats.findIndex((f) => f.featId === BOON_ENERGY_RESISTANCE_FEAT_ID && f.level === ref.level && f.grantedBy === undefined);
  if (index < 0 || ref.level < BOON_MIN_LEVEL) return character;
  const selection = feats[index];
  if (boonComplete(selection) && !boonCanChange(character, selection)) return character;
  const next: FeatSelection = {
    ...selection,
    choices: { ...selection.choices, resistanceTypes: [...types], resistanceRestAt: character.lastLongRestAt ?? 0 },
  };
  if (invalidBoonPick(character, next) !== undefined) return character;
  const updated = [...feats];
  updated[index] = next;
  return { ...character, advancement: { ...character.advancement!, feats: updated } };
}
// ── Fiendish Resilience ─────────────────────────────────────────────────────────────────────────────────────
/** Whether the character has Fiendish Resilience: Warlock level 10+ with the Fiend Patron subclass. */
export function hasFiendishResilience(character: Character): boolean {
  return allClasses(character).some((e) => e.id === 'warlock' && e.subclassId === 'fiend' && e.level >= FIENDISH_RESILIENCE_LEVEL);
}
/** The saved Fiendish Resilience type, when the feature is held and the type is valid (not Force). */
export function fiendishResilienceType(character: Character): DamageType | undefined {
  return hasFiendishResilience(character) ? asType(character.fiendishResilience, FIENDISH_RESILIENCE_TYPES) : undefined;
}
/** The types Fiendish Resilience offers, those another source already resists marked with the source. */
export function fiendishOptions(character: Character): ResistanceOption[] {
  const held = resistanceHeldElsewhere(character, 'fiend');
  return FIENDISH_RESILIENCE_TYPES.map((type) => ({ type, ...(held[type] !== undefined ? { blockedBy: held[type] } : {}) }));
}
/**
 * Choose, or change, the Fiendish Resilience type. Returns the character unchanged (same reference) when the
 * feature is not held, the type is Force or unknown, or another source already gives Resistance to it.
 */
export function applyFiendishResilience(character: Character, type: string): Character {
  if (!hasFiendishResilience(character)) return character;
  const t = asType(type, FIENDISH_RESILIENCE_TYPES);
  if (t === undefined || character.fiendishResilience === t) return character;
  if (resistanceHeldElsewhere(character, 'fiend')[t] !== undefined) return character;
  return { ...character, fiendishResilience: t };
}
// ── Display ─────────────────────────────────────────────────────────────────────────────────────────────────
/** The chosen Resistances from the Boon and Fiendish Resilience, in the shape the species list uses (source named). */
export function chosenResistances(character: Character): SpeciesResistance[] {
  const out: SpeciesResistance[] = [];
  for (const type of boonTypesOf(boonSelection(character))) {
    out.push({ type, traitName: 'Energy Resistances', speciesName: 'Boon of Energy Resistance' });
  }
  const fiend = fiendishResilienceType(character);
  if (fiend !== undefined) out.push({ type: fiend, traitName: 'Fiendish Resilience', speciesName: 'Fiend Patron' });
  return out;
}
/** Every Resistance from species and chosen features, for the sheet list and the Take Damage hint. */
export function allResistances(character: Character): SpeciesResistance[] {
  return [...speciesResistances(character), ...chosenResistances(character)];
}
/** Saved duplicates: a chosen type that another source also resists. Shown as notices, nothing removed. */
export function resistanceDuplicateTexts(character: Character): { item: string; text: string }[] {
  const out: { item: string; text: string }[] = [];
  const boon = boonTypesOf(boonSelection(character));
  const heldByBoon = resistanceHeldElsewhere(character, 'boon');
  for (const t of boon) {
    if (heldByBoon[t] !== undefined) {
      out.push({ item: t, text: `${t} is chosen in your Boon of Energy Resistance but you already resist it through ${heldByBoon[t]}. Choose a different type.` });
    }
  }
  const fiend = fiendishResilienceType(character);
  if (fiend !== undefined) {
    const held = resistanceHeldElsewhere(character, 'fiend');
    if (held[fiend] !== undefined) {
      out.push({ item: fiend, text: `${fiend} is chosen for Fiendish Resilience but you already resist it through ${held[fiend]}. Choose a different type.` });
    }
  }
  return out;
}
