/**
 * The single write path for `InventoryItem.quantity` (player-improvements D9).
 *
 * Firing, recovering and fixing the count by hand all change the same inventory
 * quantity, so they all go through here: the Combat tab's ammunition tracker,
 * the attack flow (`fireAmmo`) and the Inventory page's quantity editor. The
 * rules for ammunition (one piece per attack, recover half after the fight)
 * stay in logic/attacks.ts (PHB 2024 "Ammunition" property).
 */
import type { Character, InventoryItem } from '../types/character';

/**
 * Return a NEW inventory list in which the item `id` has `quantity` pieces,
 * never below `minimum` (0 by default: a stack of ammunition can run out; the
 * Inventory page passes 1 because removing the last piece is a separate action).
 * Other items are returned as they were; an unknown id changes nothing.
 */
export function withItemQuantity(
  inventory: InventoryItem[],
  id: string,
  quantity: number,
  minimum = 0,
): InventoryItem[] {
  const next = Math.max(minimum, Math.floor(Number.isFinite(quantity) ? quantity : minimum));
  return inventory.map((item) => (item.id === id ? { ...item, quantity: next } : item));
}

/** Return a NEW character in which the inventory item `id` has `quantity` pieces (see {@link withItemQuantity}). */
export function setItemQuantity(
  character: Character,
  id: string,
  quantity: number,
  minimum = 0,
): Character {
  return { ...character, inventory: withItemQuantity(character.inventory ?? [], id, quantity, minimum) };
}

/** Most ammunition stacks a character can hold a fired count for (bounds a hand-edited save). */
const MAX_AMMO_STACKS = 50;
/** Largest fired count kept per stack. */
const MAX_AMMO_FIRED = 9999;

/**
 * Add one fired piece for the ammunition stack `id` (PHB 2024 "Ammunition": one piece per
 * attack; half can be recovered after the fight, see `recoverAmmo` in logic/attacks.ts).
 * Stored on the character so the count survives a reload.
 */
export function withAmmoFired(character: Character, id: string): Character {
  const prev = character.ammoFired?.[id] ?? 0;
  return { ...character, ammoFired: { ...character.ammoFired, [id]: Math.min(MAX_AMMO_FIRED, prev + 1) } };
}

/** Set the fired count of one stack (0 removes it); the field goes when nothing is left. */
export function withAmmoFiredCount(character: Character, id: string, count: number): Character {
  const next: Record<string, number> = { ...character.ammoFired };
  if (count > 0) next[id] = Math.min(MAX_AMMO_FIRED, Math.floor(count));
  else delete next[id];
  const out = { ...character };
  if (Object.keys(next).length > 0) out.ammoFired = next;
  else delete out.ammoFired;
  return out;
}

/** Forget every fired count (End fight and a completed rest). Returns the same object when there is none. */
export function clearAmmoFired(character: Character): Character {
  if (character.ammoFired === undefined) return character;
  const next = { ...character };
  delete next.ammoFired;
  return next;
}

/**
 * Clean a stored `ammoFired` value from an older save or a share code. Keeps only
 * whole counts from 1 to 9999 for ids that are inventory items of this character
 * (when `inventory` is given), at most 50 stacks. Returns undefined when nothing
 * usable remains, so an old save without the field loads unchanged.
 */
export function sanitizeAmmoFired(value: unknown, inventory?: readonly InventoryItem[]): Record<string, number> | undefined {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const ids = inventory ? new Set(inventory.map((i) => i.id)) : undefined;
  const out: Record<string, number> = {};
  for (const [id, count] of Object.entries(value as Record<string, unknown>)) {
    if (Object.keys(out).length >= MAX_AMMO_STACKS) break;
    if (id.length === 0 || id.length > 100) continue;
    if (ids && !ids.has(id)) continue;
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 1) continue;
    out[id] = Math.min(count, MAX_AMMO_FIRED);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
