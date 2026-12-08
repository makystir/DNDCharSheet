/**
 * Mystic Arcanum (PHB 2024 "Warlock: Mystic Arcanum", Warlock level 11 feature): "Choose one level 6 Warlock spell
 * as this arcanum." One more Warlock spell of level 7, 8 and 9 at Warlock levels 13, 15 and 17. Each arcanum spell is
 * cast once without a spell slot and recovers on a Long Rest. "Whenever you gain a Warlock level, you can replace one
 * of your arcanum spells with another Warlock spell of the same level."
 *
 * The levels come from the WARLOCK class entry (not the character's total level or primary class), so a Fighter 5 /
 * Warlock 11 gets the level 6 arcanum. Picks are stored in the existing `spellcasting.mysticArcana` (spell level to
 * spell id) and the Long Rest tracker in `mysticArcanaExpended`; no new saved field.
 *
 * Pure: no React, no storage.
 */
import type { Character } from '../types/character';
import { MYSTIC_ARCANUM_LEVELS } from '../data/spell-progression';
import { getSpell, spellsForClass, type SpellId } from '../data/spells';
import type { CatalogSpell } from '../data/spells';
import { allClasses } from './classes';
import { proficienciesAlreadyGranted } from './proficiency-granted';

/** The pick source id of one arcanum level, used to exclude its own pick from the duplicate check. */
export const arcanumPickSource = (spellLevel: number): string => `mystic-arcanum:${spellLevel}`;

/** The arcanum spell levels (6/7/8/9) the Warlock class level grants, or [] for a character with no Warlock level 11+. */
export function warlockArcanumLevels(character: Character): number[] {
  const warlock = allClasses(character).find((e) => e.id === 'warlock');
  return warlock ? [...(MYSTIC_ARCANUM_LEVELS[warlock.level] ?? [])] : [];
}

/** The Warlock spells of one level that can be the arcanum for that level. */
export function arcanumSpellOptions(spellLevel: number): CatalogSpell[] {
  return spellsForClass('warlock').filter((s) => s.level === spellLevel);
}

/**
 * Save (or clear, with `spellId` undefined) the arcanum spell of `spellLevel`. Returns the character unchanged (same
 * reference) when the Warlock level does not grant that arcanum level, the spell is not a Warlock spell of that level,
 * or another source already grants it (the same spell under two abilities is not allowed). Replacing an earlier pick
 * is allowed, as the existing picker allows it at any time.
 */
export function applyMysticArcanum(character: Character, spellLevel: number, spellId: string | undefined): Character {
  if (!warlockArcanumLevels(character).includes(spellLevel)) return character;
  const sc = character.spellcasting ?? {};
  const arcana: Partial<Record<number, SpellId>> = { ...(sc.mysticArcana ?? {}) };
  const expended: Partial<Record<number, boolean>> = { ...(sc.mysticArcanaExpended ?? {}) };
  if (spellId === undefined) {
    delete arcana[spellLevel];
    delete expended[spellLevel];
  } else {
    const spell = getSpell(spellId);
    if (!spell || spell.level !== spellLevel || !(spell.classes as readonly string[]).includes('warlock')) return character;
    if (proficienciesAlreadyGranted(character, 'spell', [arcanumPickSource(spellLevel)])[spellId] !== undefined) return character;
    if (arcana[spellLevel] !== spell.id) delete expended[spellLevel];
    arcana[spellLevel] = spell.id;
  }
  const next: NonNullable<Character['spellcasting']> = { ...sc, mysticArcana: arcana, mysticArcanaExpended: expended };
  if (Object.keys(arcana).length === 0) delete next.mysticArcana;
  if (Object.keys(expended).length === 0) delete next.mysticArcanaExpended;
  return { ...character, spellcasting: next };
}

/** Mark the arcanum of `spellLevel` as cast (expended) or recovered; only a chosen arcanum can be expended. */
export function setMysticArcanumExpended(character: Character, spellLevel: number, expended: boolean): Character {
  const sc = character.spellcasting ?? {};
  if (expended && sc.mysticArcana?.[spellLevel] === undefined) return character;
  const next: Partial<Record<number, boolean>> = { ...(sc.mysticArcanaExpended ?? {}) };
  if (expended) next[spellLevel] = true;
  else delete next[spellLevel];
  const spellcasting: NonNullable<Character['spellcasting']> = { ...sc, mysticArcanaExpended: next };
  if (Object.keys(next).length === 0) delete spellcasting.mysticArcanaExpended;
  return { ...character, spellcasting };
}
