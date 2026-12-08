/**
 * Bard, College of Lore, Magical Discoveries: the reads.
 *
 * PHB 2024 "College of Lore: Magical Discoveries" (Docs/PlayersHandbook.md L3065-3067, printed pp.66-67; the last line
 * is on PDF page 66): "You learn two spells of your choice. These spells can come from the Cleric, Druid, or Wizard
 * spell list or any combination thereof (see a class's section for its spell list). A spell you choose must be a
 * cantrip or a spell for which you have spell slots, as shown in the Bard Features table. You always have the chosen
 * spells prepared, and whenever you gain a Bard level, you can replace one of the spells with another spell that
 * meets these requirements."
 *
 * Picks are stored in `spellcasting.magicalDiscoveries`. Being always prepared they are outside the Bard's prepared
 * cap (spellcasting.ts `classAlwaysPreparedSpells`). This file holds only reads and imports no pick logic, so
 * spellcasting.ts, known-spells.ts and proficiency-granted.ts can use it without an import cycle; the pick logic is in
 * magical-discoveries.ts.
 *
 * Pure: no React, no storage.
 */
import type { Character } from '../types/character';
import { FULL_CASTER_SLOTS } from '../data/spell-progression';
import { getSpell, type SpellId } from '../data/spells';
import { allClasses, entrySubclass } from './classes';

/** Pick source id of the list, used to exclude its own picks from the duplicate check. */
export const DISCOVERIES_PICK_SOURCE = 'magical-discoveries';
/** The number of spells learned (PHB 2024 "You learn two spells"). */
export const DISCOVERIES_COUNT = 2;
/** The class lists the spells may come from (PHB 2024: Cleric, Druid or Wizard). */
export const DISCOVERIES_LISTS: readonly string[] = ['cleric', 'druid', 'wizard'];

/** The Bard entry when it is a College of Lore Bard of level 6 or higher. */
export function loreBardLevel(character: Character): number | undefined {
  const entry = allClasses(character).find((e) => e.id === 'bard');
  if (!entry || entrySubclass(entry)?.id !== 'lore' || entry.level < 6) return undefined;
  return entry.level;
}

/** The highest spell level of the Bard's slots at a Bard level (the Bard is a full caster). */
export function bardMaxSlotLevel(bardLevel: number): number {
  const row = FULL_CASTER_SLOTS[Math.min(20, Math.max(0, bardLevel))] ?? [];
  let top = 0;
  for (let l = 1; l < row.length; l++) if ((row[l] ?? 0) > 0) top = l;
  return top;
}

/** Whether a spell can be a Magical Discoveries spell at a Bard level (list, and cantrip or a level with slots). */
export function legalDiscoveriesSpell(id: string, bardLevel: number): boolean {
  const spell = getSpell(id);
  return (
    spell !== undefined &&
    spell.level <= bardMaxSlotLevel(bardLevel) &&
    (spell.classes as readonly string[]).some((c) => DISCOVERIES_LISTS.includes(c))
  );
}

/** The saved Magical Discoveries spells that are legal now (none without College of Lore at Bard 6+). */
export function discoveriesSpellIds(character: Character): SpellId[] {
  const level = loreBardLevel(character);
  const stored = character.spellcasting?.magicalDiscoveries;
  if (level === undefined || !stored) return [];
  const out: SpellId[] = [];
  for (const id of stored) {
    if (out.length < DISCOVERIES_COUNT && !out.includes(id) && legalDiscoveriesSpell(id, level)) out.push(id);
  }
  return out;
}

/** Progress for the completeness model: undefined without College of Lore at Bard 6+. */
export function discoveriesProgress(character: Character): { have: number; need: number } | undefined {
  return loreBardLevel(character) === undefined ? undefined : { have: discoveriesSpellIds(character).length, need: DISCOVERIES_COUNT };
}