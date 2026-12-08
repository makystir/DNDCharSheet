/**
 * Bard, College of Lore, Magical Discoveries: options, apply function and sanitizer. Rules and the PHB citation are in
 * lore-core.ts.
 *
 * A first pick (an empty slot) is free. Replacing a saved spell is allowed once per Bard level gained: the Bard level of
 * the last change is stored in `spellcasting.magicalDiscoveriesAt`, and a replacement needs a higher Bard level
 * ("whenever you gain a Bard level, you can replace one of the spells"). This is the printed rule, not a retraining
 * house rule.
 *
 * Pure: no React, no storage.
 */
import type { Character } from '../types/character';
import { SPELL_CATALOG, getSpell } from '../data/spells';
import type { CatalogSpell, SpellId } from '../data/spells';
import { proficienciesAlreadyGranted } from './proficiency-granted';
import {
  DISCOVERIES_COUNT,
  DISCOVERIES_LISTS,
  DISCOVERIES_PICK_SOURCE,
  discoveriesSpellIds,
  legalDiscoveriesSpell,
  loreBardLevel,
} from './lore-core';

export interface DiscoveriesOption {
  spell: CatalogSpell;
  /** The source that already grants it, when it does. */
  blockedBy?: string;
}

/** Whether one saved spell can be replaced now (a Bard level has been gained since the last change). */
export function discoveriesCanReplace(character: Character): boolean {
  const level = loreBardLevel(character);
  return level !== undefined && level > (character.spellcasting?.magicalDiscoveriesAt ?? 0);
}

/** Every Cleric, Druid or Wizard spell the Bard can take now, with the other source named for a duplicate. */
export function discoveriesOptions(character: Character, slot: number): DiscoveriesOption[] {
  const level = loreBardLevel(character);
  if (level === undefined) return [];
  const held = proficienciesAlreadyGranted(character, 'spell', [DISCOVERIES_PICK_SOURCE]);
  const mine = discoveriesSpellIds(character);
  return SPELL_CATALOG.filter((s) => (s.classes as readonly string[]).some((c) => DISCOVERIES_LISTS.includes(c)) && legalDiscoveriesSpell(s.id, level))
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name))
    .map((spell) => {
      const other = mine.some((id, i) => i !== slot && id === spell.id);
      const blockedBy = held[spell.id] ?? (other ? 'your other Magical Discoveries spell' : undefined);
      return { spell, ...(blockedBy !== undefined ? { blockedBy } : {}) };
    });
}

/**
 * Save Magical Discoveries spell number `slot` (0 or 1). Returns the character unchanged (same reference) when the
 * character is not a College of Lore Bard of level 6+, the slot skips one, the spell is not a Cleric, Druid or Wizard
 * cantrip or spell of a level the Bard has slots for, another source already grants it, or a saved spell would be
 * replaced before a Bard level has been gained since the last change.
 */
export function applyDiscoveriesSpell(character: Character, slot: number, spellId: string): Character {
  const level = loreBardLevel(character);
  if (level === undefined || !Number.isInteger(slot) || slot < 0 || slot >= DISCOVERIES_COUNT) return character;
  const current = discoveriesSpellIds(character);
  if (slot > current.length) return character;
  const replacing = slot < current.length;
  if (replacing && (current[slot] === spellId || !discoveriesCanReplace(character))) return character;
  if (!legalDiscoveriesSpell(spellId, level)) return character;
  if (current.some((id, i) => i !== slot && id === spellId)) return character;
  if (proficienciesAlreadyGranted(character, 'spell', [DISCOVERIES_PICK_SOURCE])[spellId] !== undefined) return character;
  const next = [...current];
  next[slot] = spellId as SpellId;
  return { ...character, spellcasting: { ...(character.spellcasting ?? {}), magicalDiscoveries: next, magicalDiscoveriesAt: level } };
}

/**
 * Normalise the optional Magical Discoveries fields of an untrusted spellcasting object, in place: only real Cleric,
 * Druid or Wizard spells, no repeats, at most two, and a finite non-negative Bard level. Old saves have none and load
 * unchanged. (The Bard level limit is checked on read by `discoveriesSpellIds`.)
 */
export function sanitizeMagicalDiscoveries(spellcasting: unknown): void {
  if (!spellcasting || typeof spellcasting !== 'object' || Array.isArray(spellcasting)) return;
  const sc = spellcasting as Record<string, unknown>;
  if ('magicalDiscoveries' in sc) {
    const out: string[] = [];
    if (Array.isArray(sc.magicalDiscoveries)) {
      for (const id of sc.magicalDiscoveries) {
        const classes = typeof id === 'string' ? (getSpell(id)?.classes as readonly string[] | undefined) : undefined;
        if (typeof id === 'string' && classes?.some((c) => DISCOVERIES_LISTS.includes(c)) && !out.includes(id) && out.length < DISCOVERIES_COUNT) out.push(id);
      }
    }
    if (out.length === 0) delete sc.magicalDiscoveries;
    else sc.magicalDiscoveries = out;
  }
  if ('magicalDiscoveriesAt' in sc) {
    const at = sc.magicalDiscoveriesAt;
    if (typeof at !== 'number' || !Number.isFinite(at) || at < 0 || !('magicalDiscoveries' in sc)) delete sc.magicalDiscoveriesAt;
  }
}