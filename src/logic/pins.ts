/**
 * Pinned (favourite) spells and weapons (UX report P18). Presentation only: a pin changes the order
 * a list is shown in and nothing else, so no rule is involved.
 */
import type { Character } from '../types/character';
import { knownSpellsByClass } from './known-spells';

export const MAX_PINNED_SPELLS = 12;
export const MAX_PINNED_WEAPONS = 8;
const MAX_ID_LENGTH = 80;

export function isPinned(list: readonly string[] | undefined, id: string): boolean {
  return list?.includes(id) ?? false;
}

/** Add or remove `id`. Returns undefined when the list becomes empty so the field can be dropped. */
export function togglePin(list: readonly string[] | undefined, id: string, max: number): string[] | undefined {
  const current = list ?? [];
  const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id].slice(-max);
  return next.length > 0 ? next : undefined;
}

function withPins(character: Character, key: 'pinnedSpells' | 'pinnedWeapons', value: string[] | undefined): Character {
  const { [key]: _old, ...rest } = character;
  void _old;
  return value ? { ...rest, [key]: value } : rest;
}

export function togglePinnedSpell(character: Character, spellId: string): Character {
  return withPins(character, 'pinnedSpells', togglePin(character.pinnedSpells, spellId, MAX_PINNED_SPELLS));
}

export function togglePinnedWeapon(character: Character, itemId: string): Character {
  return withPins(character, 'pinnedWeapons', togglePin(character.pinnedWeapons, itemId, MAX_PINNED_WEAPONS));
}

/** Pinned entries first (in pin order), then the rest in their own order. Stable and non-mutating. */
export function pinnedFirst<T>(items: readonly T[], idOf: (item: T) => string, pins: readonly string[] | undefined): T[] {
  if (!pins || pins.length === 0) return [...items];
  const rank = (item: T) => {
    const i = pins.indexOf(idOf(item));
    return i === -1 ? Number.POSITIVE_INFINITY : i;
  };
  return items
    .map((item, index) => ({ item, index, r: rank(item) }))
    .sort((a, b) => (a.r === b.r ? a.index - b.index : a.r - b.r))
    .map((x) => x.item);
}

/** Import guard for an untrusted pin list: short unique strings, capped; undefined when nothing survives. */
export function sanitizePinnedIds(value: unknown, max: number): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: string[] = [];
  for (const v of value) {
    if (typeof v === 'string' && v.length > 0 && v.length <= MAX_ID_LENGTH && !out.includes(v)) out.push(v);
    if (out.length >= max) break;
  }
  return out.length > 0 ? out : undefined;
}

/** The pinned spells that are on the sheet (cantrips or prepared), in pin order. Pins for spells no longer known are left out. */
export function pinnedKnownSpellIds(character: Character): string[] {
  const everyKnown = new Set<string>(knownSpellsByClass(character).flatMap((k) => [...k.cantrips, ...k.prepared]));
  return (character.pinnedSpells ?? []).filter((id) => everyKnown.has(id));
}
