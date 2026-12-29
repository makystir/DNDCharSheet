/**
 * Which inventory rows get a "Use" button (UX report P17). Using an item takes one from the stack. Only a Potion of
 * Healing has its printed healing rolled (improvement program A5, below); the player reads every other effect in the
 * item's text and enters the result by hand.
 */
import type { InventoryItem } from '../types/character';
import { getEquipment } from '../data/equipment';
import { rollDice } from './dice';
import type { BreakdownComponent } from './breakdown';
import type { RNG } from './random';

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
/** The printed healing of a Potion of Healing: N d4 plus a fixed number of Hit Points (count and flat). */
export interface PotionHealing {
  name: string;
  count: number;
  flat: number;
}
// PHB 2024 "Potion of Healing" (Docs/PlayersHandbook.md L10286-L10288, p. 228): regains 2d4 + 2 Hit Points.
// DMG 2024 "Potions of Healing" (p. 288, read from the page image; the text layer garbles two rows): Potion of Healing
// 2d4 + 2 (Common), greater 4d4 + 4 (Uncommon), superior 8d4 + 8 (Rare), supreme 10d4 + 20 (Very Rare).
const POTION_HEALING: Record<string, PotionHealing> = {
  'potion of healing': { name: 'Potion of Healing', count: 2, flat: 2 },
  'potion of healing (greater)': { name: 'Potion of Healing (greater)', count: 4, flat: 4 },
  'potion of healing (superior)': { name: 'Potion of Healing (superior)', count: 8, flat: 8 },
  'potion of healing (supreme)': { name: 'Potion of Healing (supreme)', count: 10, flat: 20 },
};
/** The printed healing when item is one of the four Potions of Healing; null for anything else. */
export function potionHealingOf(item: InventoryItem): PotionHealing | null {
  if (item.kind !== 'equipment') return null;
  if (item.catalogId === 'potion-of-healing') return POTION_HEALING['potion of healing'];
  if (item.catalogId !== undefined) return null;
  return POTION_HEALING[(item.name ?? '').trim().toLowerCase()] ?? null;
}
/** Breakdown components for a potion roll: the dice total and the fixed amount, zero included. */
export function potionHealingComponents(potion: PotionHealing, diceTotal: number): BreakdownComponent[] {
  return [
    { label: `${potion.count}d4 (dice)`, value: diceTotal },
    { label: 'Potion bonus', value: potion.flat },
  ];
}
/** Roll the potion's dice (count d4). */
export function rollPotionDice(potion: PotionHealing, rng: RNG): { rolls: number[]; total: number } {
  return rollDice(`${potion.count}d4`, rng);
}
