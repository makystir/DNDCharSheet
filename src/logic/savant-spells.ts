/**
 * Wizard Savant picks: options, apply function and sanitizer. Rules and citations are in savant-core.ts.
 *
 * Pure: no React, no storage.
 */
import type { Character } from '../types/character';
import { spellsForClass, getSpell } from '../data/spells';
import type { CatalogSpell } from '../data/spells';
import type { SpellId } from '../data/spells';
import { proficienciesAlreadyGranted } from './proficiency-granted';
import { retrainingEnabled } from './retraining';
import { SAVANT_PICK_SOURCE, legalSavantPick, savantSchool, savantSpellIds, savantSpellsOwed } from './savant-core';

export interface SavantOption {
  spell: CatalogSpell;
  /** The source that already grants it, when it does. */
  blockedBy?: string;
}

/** The Wizard spells of the school that pick number `index` may take, with duplicates marked. */
export function savantOptions(character: Character, index: number): SavantOption[] {
  const school = savantSchool(character);
  if (school === undefined) return [];
  const held = proficienciesAlreadyGranted(character, 'spell', [SAVANT_PICK_SOURCE]);
  return spellsForClass('wizard')
    .filter((s) => legalSavantPick(school, index, s.id))
    .map((spell) => {
      const other = savantSpellIds(character).some((id, i) => i !== index && id === spell.id);
      const blockedBy = held[spell.id] ?? (other ? 'your other Savant spells' : undefined);
      return { spell, ...(blockedBy !== undefined ? { blockedBy } : {}) };
    });
}

/**
 * Save Savant pick number `index` (0-based). Returns the character unchanged (same reference) when there is no Savant
 * subclass, the pick is not yet earned, the index skips a pick, the spell is not a Wizard spell of the school within
 * the level limit, another source (including the spellbook) already grants it, it repeats another Savant pick, or an
 * earlier pick would be replaced without the retraining house rule.
 */
export function applySavantSpell(character: Character, index: number, spellId: string): Character {
  const school = savantSchool(character);
  if (school === undefined || !Number.isInteger(index) || index < 0 || index >= savantSpellsOwed(character)) return character;
  const current = savantSpellIds(character);
  if (index > current.length) return character;
  if (index < current.length && (current[index] === spellId || !retrainingEnabled(character))) return character;
  if (!legalSavantPick(school, index, spellId)) return character;
  if (current.some((id, i) => i !== index && id === spellId)) return character;
  if (proficienciesAlreadyGranted(character, 'spell', [SAVANT_PICK_SOURCE])[spellId] !== undefined) return character;
  const next = [...current];
  next[index] = spellId as SpellId;
  return { ...character, spellcasting: { ...(character.spellcasting ?? {}), savantSpells: next } };
}

/**
 * Normalise the optional `savantSpells` of an untrusted spellcasting object, in place: only real Wizard spells of
 * level 1 to 9, no repeats, at most 9. Old saves have none and load unchanged. (School and level limits are checked
 * on read by `savantSpellIds`, which needs the whole character.)
 */
export function sanitizeSavantSpells(spellcasting: unknown): void {
  if (!spellcasting || typeof spellcasting !== 'object' || Array.isArray(spellcasting)) return;
  const sc = spellcasting as Record<string, unknown>;
  if (!('savantSpells' in sc)) return;
  const out: string[] = [];
  if (Array.isArray(sc.savantSpells)) {
    for (const id of sc.savantSpells) {
      if (typeof id === 'string' && !out.includes(id) && out.length < 9 && (getSpell(id)?.classes as readonly string[] | undefined)?.includes('wizard')) out.push(id);
    }
  }
  if (out.length === 0) delete sc.savantSpells;
  else sc.savantSpells = out;
}
