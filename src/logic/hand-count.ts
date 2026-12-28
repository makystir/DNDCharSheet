/**
 * Hand count of the weapons and Shield a character has equipped by hand on the Inventory page.
 *
 * PHB 2024 "Weapons: Properties: Two-Handed": "A Two-Handed weapon requires two hands when you attack with it."
 * A Shield is held in one hand ("Armor: Shield", one Shield at a time). Any other weapon, Light and Versatile
 * included, is counted as one hand. The count is advisory: the Inventory page stays permissive and only shows a
 * warning when more than two hands are needed. A custom weapon with no catalog entry counts as one hand.
 * Pure: no React, no storage.
 */
import type { Character, InventoryItem } from '../types/character';
import { getWeapon } from '../data/weapons';

/** One equipped item and the hands it takes. */
export interface HandUse {
  id: string;
  name: string;
  hands: number;
}

export interface HandCount {
  /** The equipped Shield and weapons, in the order shown (Shield first), with the hands each takes. */
  uses: HandUse[];
  /** The sum of the hands (the breakdown total). */
  total: number;
  /** True when more than the two hands a creature has are needed. */
  over: boolean;
}

export const HANDS_AVAILABLE = 2;

/** Hands a weapon item takes: 2 with the Two-Handed property, otherwise 1. */
export function weaponHands(item: InventoryItem): number {
  const weapon = item.catalogId ? getWeapon(item.catalogId) : undefined;
  return weapon?.properties.includes('two-handed') ? 2 : 1;
}

/** The hands used by the equipped Shield and weapons. 
ameOf gives the item's display name. */
export function equippedHandCount(character: Character, nameOf: (item: InventoryItem) => string): HandCount {
  const inventory = character.inventory ?? [];
  const equipped = character.equipped ?? {};
  const uses: HandUse[] = [];
  const shield = equipped.shieldItemId ? inventory.find((i) => i.id === equipped.shieldItemId) : undefined;
  if (shield) uses.push({ id: shield.id, name: nameOf(shield), hands: 1 });
  for (const id of equipped.weaponItemIds ?? []) {
    const item = inventory.find((i) => i.id === id && i.kind === 'weapon');
    if (item) uses.push({ id: item.id, name: nameOf(item), hands: weaponHands(item) });
  }
  const total = uses.reduce((n, u) => n + u.hands, 0);
  return { uses, total, over: total > HANDS_AVAILABLE };
}

/** The warning line, with the breakdown (for example "Shield (1) + Greatsword (2) = 3 hands"). Empty when not over. */
export function handCountWarning(count: HandCount): string {
  if (!count.over) return '';
  const parts = count.uses.map((u) => `${u.name} (${u.hands})`).join(' + ');
  return `These need more than two hands: ${parts} = ${count.total} hands. Unequip one, or ignore this if you swap between them in a turn.`;
}
