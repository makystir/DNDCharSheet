/**
 * Which inventory rows get a "Use" button (UX report P17). Using an item only takes one from the stack;
 * the app does not apply its effect. The player reads the effect in the item's text, and healing and
 * other results are entered by hand.
 */
import type { InventoryItem } from '../types/character';
import { getEquipment } from '../data/equipment';

/**
 * A single-use item: a catalog consumable (the PHB "Consumable" gear, such as a Potion of Healing), or an
 * item that came from a DM code whose category is Potion or Scroll (the category opens the item's notes).
 * Dose-tracked consumables (`maxDoses`) have their own panel and are not listed here.
 */
export function isUsableItem(item: InventoryItem): boolean {
  if (item.kind !== 'equipment' || item.maxDoses !== undefined) return false;
  if (item.catalogId !== undefined) return getEquipment(item.catalogId)?.kind === 'consumable';
  return /^(Potion|Scroll)\b/i.test(item.notes ?? '');
}
