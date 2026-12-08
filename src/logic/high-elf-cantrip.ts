/**
 * High Elf cantrip swap.
 *
 * PHB 2024 "Elf" > Elven Lineage > High Elf (Docs/PlayersHandbook.md, printed p.190): the High Elf knows
 * Prestidigitation, and "Whenever you finish a Long Rest, you can replace that cantrip with a different cantrip
 * from the Wizard spell list."
 *
 * The pick is stored as `species.highElfCantrip` (absent = Prestidigitation, the creation wizard sets it too).
 * `species.highElfCantripRestAt` records `Character.lastLongRestAt` (0 when none) at the last change; a later
 * `lastLongRestAt` unlocks the next one, so the swap is the printed rule, not a retraining house rule. Choosing
 * Prestidigitation again removes the stored pick.
 *
 * The swap is optional, so it is never an owed item. A spell the character already has from another source is
 * refused (wizard audit decision Q2: the same spell is not taken twice).
 *
 * Pure: no React, no storage.
 */
import type { Character } from '../types/character';
import { getSpell } from '../data/spells';
import type { SpellId } from '../data/spells';
import { highElfSwapOptions } from './granted-spells';
import { proficienciesAlreadyGranted } from './proficiency-granted';

/** The cantrip the High Elf lineage grants by default (PHB 2024 p.190). */
export const HIGH_ELF_DEFAULT_CANTRIP: SpellId = 'prestidigitation';

export function isHighElf(character: Character): boolean {
  return character.species?.id === 'elf' && character.species.elvenLineage === 'highElf';
}

/** The High Elf's current lineage cantrip, or undefined for any other character. */
export function highElfCurrentCantrip(character: Character): SpellId | undefined {
  if (!isHighElf(character)) return undefined;
  return character.species?.highElfCantrip ?? HIGH_ELF_DEFAULT_CANTRIP;
}

/** Whether a Long Rest has finished since the cantrip was last changed (PHB 2024 p.190). */
export function highElfCantripCanChange(character: Character): boolean {
  if (!isHighElf(character)) return false;
  return (character.lastLongRestAt ?? 0) > (character.species?.highElfCantripRestAt ?? 0);
}

export interface HighElfCantripOption {
  spellId: SpellId;
  /** The source that already grants the spell, when it does. */
  blockedBy?: string;
}

/** Every Wizard cantrip, with the other source that already grants it named. */
export function highElfCantripOptions(character: Character): HighElfCantripOption[] {
  const held = proficienciesAlreadyGranted(character, 'spell', ['species-spells']);
  return highElfSwapOptions().map((spellId) => ({ spellId, ...(held[spellId] !== undefined ? { blockedBy: held[spellId] } : {}) }));
}

/**
 * Replace the High Elf cantrip. Returns the character unchanged (same reference) when the character is not a High
 * Elf, the spell is not a Wizard cantrip, it is already the current cantrip, another source already grants it, or
 * no Long Rest has finished since the last change.
 */
export function applyHighElfCantrip(character: Character, spellId: string): Character {
  const species = character.species;
  if (!species || !isHighElf(character)) return character;
  if (getSpell(spellId)?.level !== 0 || !highElfSwapOptions().includes(spellId as SpellId)) return character;
  if (highElfCurrentCantrip(character) === spellId) return character;
  if (!highElfCantripCanChange(character)) return character;
  if (proficienciesAlreadyGranted(character, 'spell', ['species-spells'])[spellId] !== undefined) return character;
  const { highElfCantrip: _old, ...rest } = species;
  void _old;
  const next = {
    ...rest,
    ...(spellId === HIGH_ELF_DEFAULT_CANTRIP ? {} : { highElfCantrip: spellId as SpellId }),
    highElfCantripRestAt: character.lastLongRestAt ?? 0,
  };
  return { ...character, species: next };
}
