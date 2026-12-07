/**
 * Warlock invocation spells: the Pact of the Tome's Book of Shadows and the Pact of the Chain's
 * Find Familiar.
 *
 * RULES (PHB 2024 "Eldritch Invocations", p.156, verified on the page image):
 *  - Pact of the Tome: when the book appears, choose three cantrips and two level 1 spells that
 *    have the Ritual tag. They can be from any class's spell list and must be spells you do not
 *    already have prepared. While the book is on your person you have them prepared and they
 *    function as Warlock spells for you.
 *  - Pact of the Chain: you learn Find Familiar and can cast it as a Magic action without a slot.
 *
 * Only the picks are stored (`SpellcastingState.pactTome`); known-spells.ts folds them into the
 * Warlock's spells and granted-spells.ts lists them as an invocation source.
 *
 * Pure: no React, no storage.
 */
import { SPELL_CATALOG, getSpell, type SpellId } from '../data/spells';
import type { Character, ClassSpellcasting, SpellcastingState } from '../types/character';
import { parseInvocationEntry } from './class-choices';

/** Cantrips and Ritual spells the Book of Shadows holds (PHB 2024 p.156). */
export const PACT_TOME_CANTRIPS = 3;
export const PACT_TOME_RITUALS = 2;

export interface PactTomePicks {
  cantrips: SpellId[];
  rituals: SpellId[];
}

/** The wizard's Spells step picks: the class picks plus the Book of Shadows picks. */
export type WizardSpellPicks = ClassSpellcasting & { pactTome?: Partial<PactTomePicks> };

/** Whether the character knows a Warlock invocation (repeatable ones carry a `#param`). */
export function hasInvocation(character: Character, invocationId: string): boolean {
  return (character.classChoices?.['warlock.invocations'] ?? []).some((e) => parseInvocationEntry(e).id === invocationId);
}

export const hasPactOfTheTome = (character: Character): boolean => hasInvocation(character, 'pact-of-the-tome');
export const hasPactOfTheChain = (character: Character): boolean => hasInvocation(character, 'pact-of-the-chain');
export const hasPactOfTheBlade = (character: Character): boolean => hasInvocation(character, 'pact-of-the-blade');

/**
 * Bond (or unbond with `undefined`) the Pact of the Blade weapon. PHB 2024 p.156: one pact weapon at a
 * time, since using the Bonus Action again ends the earlier bond.
 */
export function setPactWeapon(character: Character, itemId: string | undefined): Character {
  const { pactWeaponItemId: _previous, ...rest } = character.equipped ?? {};
  const equipped = itemId === undefined ? rest : { ...rest, pactWeaponItemId: itemId };
  return { ...character, equipped };
}

/** Every cantrip, from any class list (a spell of level 0). */
export function pactTomeCantripPool(): typeof SPELL_CATALOG[number][] {
  return SPELL_CATALOG.filter((s) => s.level === 0 && s.classes.length > 0);
}

/** Every level 1 spell with the Ritual tag, from any class list. */
export function pactTomeRitualPool(): typeof SPELL_CATALOG[number][] {
  return SPELL_CATALOG.filter((s) => s.level === 1 && s.ritual && s.classes.length > 0);
}

/**
 * The Warlock spells the book may not repeat: the Warlock's own cantrips and prepared spells
 * (PHB 2024 p.156 "must be spells you don't already have prepared").
 */
export function warlockHeldSpells(spellcasting: SpellcastingState | undefined): Set<SpellId> {
  const bucket = spellcasting?.byClass?.warlock;
  return new Set<SpellId>([...(bucket?.cantrips ?? []), ...(bucket?.prepared ?? [])]);
}

/**
 * The stored picks, cleaned: real cantrips and level 1 Ritual spells only, no duplicates, nothing
 * the Warlock already has, at most 3 and 2. Empty unless the Pact of the Tome is known.
 */
export function pactTomePicks(character: Character): PactTomePicks {
  const stored = character.spellcasting?.pactTome;
  if (!stored || !hasPactOfTheTome(character)) return { cantrips: [], rituals: [] };
  const held = warlockHeldSpells(character.spellcasting);
  const keep = (ids: readonly SpellId[] | undefined, ok: (id: SpellId) => boolean, cap: number): SpellId[] => {
    const out: SpellId[] = [];
    for (const id of ids ?? []) if (ok(id) && !held.has(id) && !out.includes(id) && out.length < cap) out.push(id);
    return out;
  };
  return {
    cantrips: keep(stored.cantrips, (id) => getSpell(id)?.level === 0, PACT_TOME_CANTRIPS),
    rituals: keep(stored.rituals, (id) => getSpell(id)?.level === 1 && getSpell(id)?.ritual === true, PACT_TOME_RITUALS),
  };
}

/** Picks made against picks owed, for the open item. */
export function pactTomeProgress(character: Character): { have: number; need: number } | undefined {
  if (!hasPactOfTheTome(character)) return undefined;
  const picks = pactTomePicks(character);
  return {
    have: picks.cantrips.length + picks.rituals.length,
    need: PACT_TOME_CANTRIPS + PACT_TOME_RITUALS,
  };
}

/**
 * Normalise the optional `pactTome` of an untrusted spellcasting object, in place: only real
 * cantrips and level 1 Ritual spells survive (at most 3 and 2); an empty block is removed.
 * Old saves have no block and load unchanged.
 */
export function sanitizePactTome(spellcasting: unknown): void {
  if (!spellcasting || typeof spellcasting !== 'object' || Array.isArray(spellcasting)) return;
  const sc = spellcasting as Record<string, unknown>;
  if (!('pactTome' in sc)) return;
  const raw = sc.pactTome as Record<string, unknown> | null;
  const list = (v: unknown, ok: (id: string) => boolean, cap: number): string[] => {
    const out: string[] = [];
    if (Array.isArray(v)) for (const id of v) if (typeof id === 'string' && ok(id) && !out.includes(id) && out.length < cap) out.push(id);
    return out;
  };
  const isObj = raw !== null && typeof raw === 'object' && !Array.isArray(raw);
  const cantrips = isObj ? list(raw.cantrips, (id) => getSpell(id)?.level === 0, PACT_TOME_CANTRIPS) : [];
  const rituals = isObj ? list(raw.rituals, (id) => getSpell(id)?.level === 1 && getSpell(id)?.ritual === true, PACT_TOME_RITUALS) : [];
  if (cantrips.length + rituals.length === 0) delete sc.pactTome;
  else sc.pactTome = { cantrips, rituals };
}
