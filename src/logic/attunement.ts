/**
 * Attunement tracker (UX report P22). Reminders and counting only: the app never decides whether an
 * attunement attempt "worked" (that needs a Short Rest the table plays out); the player ticks Attuned
 * when it did.
 *
 * Rules, as written (checked against Docs/PlayersHandbook.md, "Magic Items: Attunement", PHB 2024 p.217,
 * L10565-10579, and the Glossary entry "Attunement", L20671; DMG 2024 "Magic Items: Attunement" only
 * gives advice to DMs on which items should require it):
 *  - Some magic items require Attunement before their magical properties work; without it you get only
 *    the nonmagical benefits (a magic Shield is a plain Shield).
 *  - Attuning takes a Short Rest focused on only that item while touching it. An interrupted rest fails.
 *  - You can be attuned to no more than three magic items at a time. A fourth attempt fails; end one first.
 *  - You can't attune to more than one copy of an item (two Rings of Protection).
 *  - It ends if you no longer meet the prerequisites, the item is more than 100 feet away for at least
 *    24 hours, you die, or another creature attunes to it. You can end it on purpose with another Short
 *    Rest focused on the item, unless the item is cursed.
 *  - Rogue, Thief subclass, level 13 Use Magic Device (Docs/PlayersHandbook.md L6198-6203): attune to up to four magic items.
 */
import type { Character, InventoryItem } from '../types/character';
import type { Breakdown } from './breakdown';
import { allClasses } from './classes';
import { effectDefFor } from '../data/magic-item-effects';

/** PHB 2024 p.217 "No More Than Three Items". */
export const BASE_ATTUNEMENT_LIMIT = 3;
/** PHB 2024 Rogue, Thief subclass, level 13 Use Magic Device (L6203): "up to four magic items", so one more. */
export const THIEF_EXTRA_ATTUNEMENT = 1;

/** The limit with its parts, for a calculation tooltip. */
export function attunementLimitBreakdown(character: Character): Breakdown {
  const thief = allClasses(character).some((c) => c.id === 'rogue' && c.subclassId === 'thief' && c.level >= 13);
  const extra = thief ? THIEF_EXTRA_ATTUNEMENT : 0;
  return {
    total: BASE_ATTUNEMENT_LIMIT + extra,
    components: [
      { label: 'Base limit (PHB p.217)', value: BASE_ATTUNEMENT_LIMIT },
      { label: 'Thief: Use Magic Device (level 13)', value: extra },
    ],
  };
}

/** True when the item text says it requires attunement (DM codes write "Requires attunement ..."), or it is already tracked. */
export function itemNeedsAttunement(item: InventoryItem): boolean {
  if (item.attuned === true || /\brequires attunement\b/i.test(item.notes ?? '')) return true;
  // A modelled magic item (data/magic-item-effects.ts) says in its data whether it needs Attunement.
  return effectDefFor(item.magicItemId, item.magicVariant)?.attunement === true;
}

/** The requirement as the item text words it ("Requires attunement by a Paladin"), or null. */
export function attunementRequirement(item: InventoryItem): string | null {
  const m = /requires attunement[^.\n]*/i.exec(item.notes ?? '');
  if (m) return m[0].trim();
  return effectDefFor(item.magicItemId, item.magicVariant)?.attunement === true ? 'Requires attunement' : null;
}

export function attunedItems(character: Pick<Character, 'inventory'>): InventoryItem[] {
  return (character.inventory ?? []).filter((i) => i.attuned === true);
}

/** Items shown in the tracker: those that say they need attunement or are marked attuned. */
export function trackedItems(character: Pick<Character, 'inventory'>): InventoryItem[] {
  return (character.inventory ?? []).filter(itemNeedsAttunement);
}

/** The count with one component per attuned item, so the number explains itself. */
export function attunedCountBreakdown(character: Character, nameOf: (item: InventoryItem) => string): Breakdown {
  const items = attunedItems(character);
  return {
    total: items.length,
    components: items.map((i) => ({ label: nameOf(i), value: 1 })),
    note: items.length === 0 ? 'No item is marked Attuned.' : undefined,
  };
}

/** Same item: the same catalog entry, or the same name for custom items (case-insensitive). */
function sameItem(a: InventoryItem, b: InventoryItem, nameOf: (item: InventoryItem) => string): boolean {
  if (a.catalogId !== undefined && b.catalogId !== undefined) return a.catalogId === b.catalogId;
  return nameOf(a).trim().toLowerCase() === nameOf(b).trim().toLowerCase();
}

export type AttuneBlock = 'limit' | 'copy';

/** Why the item cannot be attuned to now (the book's two refusals), or null when it can. Ending is always allowed. */
export function attuneBlockedReason(
  character: Character,
  item: InventoryItem,
  nameOf: (item: InventoryItem) => string,
): AttuneBlock | null {
  if (item.attuned === true) return null;
  const attuned = attunedItems(character);
  if (attuned.length >= attunementLimitBreakdown(character).total) return 'limit';
  if (attuned.some((o) => o.id !== item.id && sameItem(o, item, nameOf))) return 'copy';
  return null;
}

/** Text for a refusal. */
export function attuneBlockMessage(block: AttuneBlock, limit: number, itemName: string): string {
  return block === 'limit'
    ? `You can't attune to ${itemName}: you are already attuned to ${limit} magic items, the most the rules allow. End your Attunement to one item first (PHB 2024 p.217).`
    : `You can't attune to ${itemName}: you are already attuned to another copy of it. You can't attune to more than one copy of an item (PHB 2024 p.217).`;
}

/** Mark or unmark one item. Refuses (returns null) when the book would refuse; never changes any other field. */
export function setItemAttuned(
  character: Character,
  itemId: string,
  on: boolean,
  nameOf: (item: InventoryItem) => string,
): Character | null {
  const inventory = character.inventory ?? [];
  const item = inventory.find((i) => i.id === itemId);
  if (!item) return null;
  if (on && attuneBlockedReason(character, item, nameOf) !== null) return null;
  return {
    ...character,
    inventory: inventory.map((i) => {
      if (i.id !== itemId) return i;
      const { attuned: _old, ...rest } = i;
      void _old;
      return on ? { ...rest, attuned: true } : rest;
    }),
  };
}

/** Import guard: only `true` is kept, so a stray string or number never marks an item attuned. */
export function sanitizeAttuned(inventory: unknown): void {
  if (!Array.isArray(inventory)) return;
  for (const item of inventory) {
    if (item && typeof item === 'object' && 'attuned' in item && (item as { attuned?: unknown }).attuned !== true) {
      delete (item as { attuned?: unknown }).attuned;
    }
  }
}