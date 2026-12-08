/**
 * Wizard Savant (Abjurer, Diviner, Evoker, Illusionist): free spells added to the spellbook.
 *
 * PHB 2024 (Docs/PlayersHandbook.md L7658-7662 Abjuration Savant, L7692-7696 Divination Savant, Evocation Savant
 * L7732, Illusion Savant L7760; page text checked on the PDF text layer, printed pp.172-175): "Choose two Wizard
 * spells from the [school] school, each of which must be no higher than level 2, and add them to your spellbook for
 * free. In addition, whenever you gain access to a new level of spell slots in this class, you can add one Wizard
 * spell from the [school] school to your spellbook for free. The chosen spell must be of a level for which you have
 * spell slots."
 *
 * Decisions (orchestrator and user, slice d2): the free spells do NOT count toward the 6 + 2 per Wizard level
 * spellbook allowance (`wizardSpellbookSize`), so they are stored apart in `spellcasting.savantSpells` and shown in
 * the spellbook marked as Savant spells. They can be prepared like any spellbook spell (`wizardBookIds`).
 *
 * Count owed = the highest spell slot level of the Wizard class level (2 at Wizard 3, then one more at each new
 * slot level: 5, 7, 9, 11, 13, 15, 17). Ambiguity flagged: the book does not say whether gaining the 2nd-level
 * slots at Wizard 3 also grants a third spell; the two printed free spells at the subclass are used (PHB wording
 * "Choose two"). Pick number i (0-based) is limited to level 2 for the first two and level i + 1 after that (the
 * slot level reached when it was gained). Picks are permanent additions: a pick can be replaced only with the
 * opt-in retraining house rule.
 *
 * Pure: no React, no storage. This file holds only the reads (no import of proficiency-granted), so spellcasting.ts and\n * proficiency-granted.ts can use it without an import cycle; the pick logic is in savant-spells.ts.\n */
import type { Character } from '../types/character';
import { FULL_CASTER_SLOTS } from '../data/spell-progression';
import { getSpell, type SpellId, type SpellSchool } from '../data/spells';
import { allClasses, entrySubclass } from './classes';

/** The Wizard subclass id to its school (PHB 2024 Abjurer, Diviner, Evoker, Illusionist). */
export const SAVANT_SCHOOLS: Readonly<Record<string, SpellSchool>> = {
  abjurer: 'abjuration',
  diviner: 'divination',
  evoker: 'evocation',
  illusionist: 'illusion',
};

/** Pick source id of the Savant list, used to exclude its own picks from the duplicate check. */
export const SAVANT_PICK_SOURCE = 'savant-spells';

/** The Wizard's school of Savant, or undefined when the character has no Savant subclass (Wizard level 3+). */
export function savantSchool(character: Character): SpellSchool | undefined {
  const entry = allClasses(character).find((e) => e.id === 'wizard');
  const id = entry ? entrySubclass(entry)?.id : undefined;
  return id !== undefined ? SAVANT_SCHOOLS[id] : undefined;
}

function wizardSlotLevel(wizardLevel: number): number {
  const row = FULL_CASTER_SLOTS[Math.min(20, Math.max(0, wizardLevel))] ?? [];
  let top = 0;
  for (let l = 1; l < row.length; l++) if ((row[l] ?? 0) > 0) top = l;
  return top;
}

/** How many Savant spells the character has earned so far (0 without a Savant subclass). */
export function savantSpellsOwed(character: Character): number {
  if (savantSchool(character) === undefined) return 0;
  const entry = allClasses(character).find((e) => e.id === 'wizard');
  return entry ? wizardSlotLevel(entry.level) : 0;
}

/** The highest spell level pick number `index` (0-based) may have. */
export function savantMaxLevel(index: number): number {
  return index < 2 ? 2 : index + 1;
}

export function legalSavantPick(school: SpellSchool, index: number, id: string): boolean {
  const spell = getSpell(id);
  return (
    spell !== undefined &&
    spell.school === school &&
    spell.level >= 1 &&
    spell.level <= savantMaxLevel(index) &&
    (spell.classes as readonly string[]).includes('wizard')
  );
}

/** The saved Savant spells that are legal for the character's school and level, in pick order (an illegal one ends the list). */
export function savantSpellIds(character: Character): SpellId[] {
  const school = savantSchool(character);
  const stored = character.spellcasting?.savantSpells;
  if (school === undefined || !stored) return [];
  const out: SpellId[] = [];
  const need = savantSpellsOwed(character);
  for (const id of stored) {
    if (out.length >= need || !legalSavantPick(school, out.length, id) || out.includes(id)) break;
    out.push(id);
  }
  return out;
}

/** Progress for the completeness model: undefined when the character has no Savant. */
export function savantProgress(character: Character): { have: number; need: number } | undefined {
  const need = savantSpellsOwed(character);
  return need > 0 ? { have: savantSpellIds(character).length, need } : undefined;
}

/** The spells a Wizard prepares from: the spellbook plus the Savant spells (not counted against the allowance). */
export function wizardBookIds(character: Character, classId: string, spellbook: readonly SpellId[]): SpellId[] {
  if (classId !== 'wizard') return [...spellbook];
  return [...new Set([...spellbook, ...savantSpellIds(character)])];
}

