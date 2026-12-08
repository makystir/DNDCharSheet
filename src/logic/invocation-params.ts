/**
 * Cantrip choices of the Warlock invocations Agonizing Blast, Eldritch Spear and Repelling Blast.
 *
 * PHB 2024 "Agonizing Blast" (Docs/PlayersHandbook.md L6908-6914), "Eldritch Spear" (L6948-6952) and "Repelling
 * Blast" (L7056-7060): "Choose one of your known Warlock cantrips that [deals damage | deals damage and has a range
 * of 10+ feet | requires an attack roll] ... Repeatable. You can gain this invocation more than once. Each time you do
 * so, choose a different eligible cantrip."
 *
 * Each copy is stored as the class-choice entry "<invocationId>#<cantripId>". A copy with no cantrip (the bare id,
 * as older saves and the creation wizard store it) or with a cantrip that is not a known Warlock cantrip owes a pick.
 * The app has no "deals damage", range or attack-roll flag on spells (see `invocationEligibility`), so the dropdown
 * lists the known Warlock cantrips and leaves that test to the player; the book's condition is shown as a hint.
 *
 * Pure: no React, no storage.
 */
import type { Character } from '../types/character';
import { getSpell, type SpellId } from '../data/spells';
import { INVOCATION_CATALOG } from '../data/invocations';
import { formatInvocationEntry, invocationEligibility, parseInvocationEntry, setClassChoice } from './class-choices';
const KEY = 'warlock.invocations' as const;
/** Invocation ids whose copies each name a Warlock cantrip. */
export const CANTRIP_INVOCATION_IDS: readonly string[] = Object.values(INVOCATION_CATALOG)
  .filter((i) => i.param === 'cantrip')
  .map((i) => i.id);
export const isCantripInvocation = (id: string): boolean => CANTRIP_INVOCATION_IDS.includes(id);
/** The book's condition for the cantrip, shown as a hint (PHB 2024 L6912, L6952, L7060). */
export function invocationCantripHint(id: string): string {
  switch (id) {
    case 'agonizing-blast': return 'a known Warlock cantrip that deals damage';
    case 'eldritch-spear': return 'a known Warlock cantrip that deals damage and has a range of 10+ feet';
    case 'repelling-blast': return 'a known Warlock cantrip that requires an attack roll';
    default: return 'a known Warlock cantrip';
  }
}
/** The Warlock cantrips the character knows. */
export function knownWarlockCantrips(character: Character): SpellId[] {
  return [...(character.spellcasting?.byClass?.warlock?.cantrips ?? [])];
}
const entriesOf = (character: Character): string[] => [...(character.classChoices?.[KEY] ?? [])];
export interface InvocationCantripOption {
  id: SpellId;
  name: string;
  /** Why the cantrip cannot be picked (the source named), when it cannot. */
  blockedBy?: string;
}
/**
 * The known Warlock cantrips for a copy of `invocationId`, those another copy of the same invocation already names
 * marked with that copy. `exceptEntry` is the copy being edited (its own cantrip stays available).
 */
export function invocationCantripOptions(character: Character, invocationId: string, exceptEntry?: string): InvocationCantripOption[] {
  const inv = INVOCATION_CATALOG[invocationId];
  const taken = new Set(
    entriesOf(character)
      .filter((e) => e !== exceptEntry)
      .map(parseInvocationEntry)
      .filter((p) => p.id === invocationId && p.param !== undefined)
      .map((p) => p.param as string),
  );
  return knownWarlockCantrips(character).map((id) => ({
    id,
    name: getSpell(id)?.name ?? id,
    ...(taken.has(id) ? { blockedBy: `your other ${inv?.name ?? invocationId}` } : {}),
  }));
}
/** Held copies of the cantrip invocations that owe a cantrip: no parameter, or one that is not a known Warlock cantrip. */
export function pendingInvocationCantrips(character: Character): string[] {
  const known = new Set<string>(knownWarlockCantrips(character));
  return entriesOf(character).filter((entry) => {
    const { id, param } = parseInvocationEntry(entry);
    if (!isCantripInvocation(id) || !(id in INVOCATION_CATALOG)) return false;
    return param === undefined || !known.has(param);
  });
}
/**
 * Name the cantrip for a copy of an invocation. With `replaceEntry` (a held copy that owes a cantrip) that copy is
 * completed; without it a new copy is added. Returns the character unchanged (same reference) when the invocation
 * does not take a cantrip, its prerequisites are not met, the cantrip is not a known Warlock cantrip, another copy
 * of the same invocation already names it, or `replaceEntry` is not a held copy of this invocation.
 */
export function applyInvocationCantrip(character: Character, invocationId: string, cantripId: string, replaceEntry?: string): Character {
  if (!isCantripInvocation(invocationId)) return character;
  if (!knownWarlockCantrips(character).some((c) => c === cantripId)) return character;
  const entries = entriesOf(character);
  const bases = entries.map((e) => parseInvocationEntry(e).id);
  if (replaceEntry !== undefined) {
    if (!entries.includes(replaceEntry) || parseInvocationEntry(replaceEntry).id !== invocationId) return character;
  } else if (!invocationEligibility(character, invocationId, bases).ok) {
    return character;
  }
  const options = invocationCantripOptions(character, invocationId, replaceEntry);
  if (options.find((o) => o.id === cantripId)?.blockedBy !== undefined) return character;
  const next = formatInvocationEntry(invocationId, cantripId);
  if (replaceEntry === next) return character;
  const list = replaceEntry !== undefined ? entries.map((e) => (e === replaceEntry ? next : e)) : [...entries, next];
  return setClassChoice(character, KEY, list);
}