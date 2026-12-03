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
