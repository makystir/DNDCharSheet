/**
 * Player crafting (backlog item B2): the PHB 2024 "Crafting Equipment" rules (printed p. 233), shown on Inventory
 * only while the optional Crafting house rule is on (Settings). The rules are core, so the switch only decides
 * whether the card is shown. Values were checked against the page image (Docs/PlayersHandbook.md L10595-L10650).
 */
import type { Breakdown } from './breakdown';
import type { Character } from '../types/character';
import { getArmor } from '../data/armor';
import { getEquipment } from '../data/equipment';
import { getWeapon } from '../data/weapons';

export const CRAFTING_SOURCE = 'PHB 2024 "Crafting Nonmagical Items" (p. 233)';
export const MAX_CRAFTERS = 10;

/** True when the character has turned the Crafting card on in Settings. Off by default. */
export function craftingEnabled(character: Pick<Character, 'houseRules'>): boolean {
  return character.houseRules?.crafting === true;
}

/** PHB 2024 "Crafting Nonmagical Items", "Raw Materials": raw materials worth half the purchase cost (round down). */
export function craftingMaterials(costGp: number): Breakdown {
  const total = Math.floor(Math.max(0, costGp) / 2);
  return { total, components: [{ label: 'Purchase cost \u00f7 2 (rounded down)', value: total }], note: `Purchase cost ${costGp} GP. ${CRAFTING_SOURCE}.` };
}

/**
 * PHB 2024 "Time": days of 8 hours = purchase cost in GP \u00f7 10, a fraction rounded up to a day. "Characters can
 * combine their efforts ... Divide the time needed to create an item by the number of characters working on it."
 * The book does not say how to round that division, so it is shown unrounded (to two decimals); the DM decides.
 */
export function craftingDays(costGp: number, crafters: number): Breakdown {
  const alone = Math.ceil(Math.max(0, costGp) / 10);
  const n = Math.min(MAX_CRAFTERS, Math.max(1, Math.trunc(crafters) || 1));
  const total = Math.round((alone / n) * 100) / 100;
  return {
    total,
    components: [
      { label: 'Purchase cost \u00f7 10 (rounded up to a day)', value: alone },
      { label: `Shared among ${n} ${n === 1 ? 'character' : 'characters'}`, value: Math.round((total - alone) * 100) / 100 },
    ],
    note: `${CRAFTING_SOURCE}. Each day is 8 hours of work; the days need not be consecutive.`,
  };
}

/** PHB 2024 "Brewing Potions of Healing" (p. 233): Herbalism Kit proficiency, 25 GP of raw material, 1 day. */
export const POTION_OF_HEALING_CRAFT = { tool: 'Herbalism Kit', materialsGp: 25, days: 1 } as const;

/** PHB 2024 "Spell Scroll Costs" table (p. 233), read from the page image. Level 0 is a cantrip. */
export const SPELL_SCROLL_COSTS: readonly { level: number; days: number; costGp: number }[] = [
  { level: 0, days: 1, costGp: 15 },
  { level: 1, days: 1, costGp: 25 },
  { level: 2, days: 3, costGp: 100 },
  { level: 3, days: 5, costGp: 150 },
  { level: 4, days: 10, costGp: 1000 },
  { level: 5, days: 25, costGp: 1500 },
  { level: 6, days: 40, costGp: 10000 },
  { level: 7, days: 50, costGp: 12500 },
  { level: 8, days: 60, costGp: 15000 },
  { level: 9, days: 120, costGp: 50000 },
];

export interface CraftableItem {
  /** Inventory item id. */
  id: string;
  name: string;
  costGp: number;
}

/** The character's priced catalog items (weapons, armor, equipment), one entry per catalog id. Unpriced and custom items are left out. */
export function craftableItems(character: Pick<Character, 'inventory'>): CraftableItem[] {
  const seen = new Set<string>();
  const out: CraftableItem[] = [];
  for (const item of character.inventory ?? []) {
    if (!item.catalogId || seen.has(`${item.kind}:${item.catalogId}`)) continue;
    const data =
      item.kind === 'weapon' ? getWeapon(item.catalogId) : item.kind === 'armor' ? getArmor(item.catalogId) : getEquipment(item.catalogId);
    const costGp = (data as { costGp?: number } | undefined)?.costGp;
    if (!data || typeof costGp !== 'number') continue;
    seen.add(`${item.kind}:${item.catalogId}`);
    out.push({ id: item.id, name: data.name, costGp });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}