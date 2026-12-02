/**
 * Magic item values, crafting time and cost, and the number of items a party typically gains by level.
 *
 * Every number was read from the DMG 2024 page images (Docs/Dungeon Masters Guide.pdf), not from the OCR text,
 * which is damaged for all three tables ("S days", "2000 cP", "1-46 ter 3"). Images:
 * .agents/tasks/dm-gap-analysis/scratch/g6-pdf219.png (p.218), g6-pdf223.png (p.217), g6-pdf225.png (p.220).
 */
import type { DmItemRarity } from '../types/dm';

export type AwardRarity = Exclude<DmItemRarity, 'artifact'>;

export const ITEM_RARITY_LABEL: Readonly<Record<DmItemRarity, string>> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  veryRare: 'Very Rare',
  legendary: 'Legendary',
  artifact: 'Artifact',
};

export const ITEM_RARITIES: readonly DmItemRarity[] = ['common', 'uncommon', 'rare', 'veryRare', 'legendary', 'artifact'];
export const AWARD_RARITIES: readonly AwardRarity[] = ['common', 'uncommon', 'rare', 'veryRare', 'legendary'];

// DMG 2024 p.217: Magic Item Rarities and Values. Artifact is "Priceless" (null here).
export const RARITY_VALUE_GP: Readonly<Record<DmItemRarity, number | null>> = {
  common: 100,
  uncommon: 400,
  rare: 4000,
  veryRare: 40000,
  legendary: 200000,
  artifact: null,
};
export const VALUE_SOURCE = 'DMG 2024 p.217, "Magic Item Rarities and Values"';
export const VALUE_FOOTNOTE =
  'Halve the value for a consumable item other than a Spell Scroll. The value of a Spell Scroll is double what it costs to scribe the scroll (as specified in the Player\'s Handbook).';
export const VALUE_INCORPORATED =
  "If a magic item incorporates an item that has a purchase cost in the Player's Handbook (such as a weapon or a suit of armor), add that item's cost to the magic item's value.";

// DMG 2024 p.220: Magic Item Crafting Time and Cost. Artifacts have no row (they cannot be crafted with these rules).
export const CRAFTING: Readonly<Record<AwardRarity, { days: number; costGp: number }>> = {
  common: { days: 5, costGp: 50 },
  uncommon: { days: 10, costGp: 200 },
  rare: { days: 50, costGp: 2000 },
  veryRare: { days: 125, costGp: 20000 },
  legendary: { days: 250, costGp: 100000 },
};
export const CRAFTING_SOURCE = 'DMG 2024 p.220, "Crafting Magic Items", "Magic Item Crafting Time and Cost"';
/** DMG 2024 p.220, quoted. */
export const CRAFTING_RULES: readonly { title: string; text: string }[] = [
  { title: 'Arcana proficiency', text: 'To craft a magic item, you and any assistants must have proficiency in the Arcana skill.' },
  {
    title: 'Tools',
    text: 'You must use the required tool to make an item and have proficiency with that tool. Any assistants must also have proficiency with it.',
  },
  {
    title: 'Spells',
    text: 'If a magic item allows its user to cast any spells from it, you must have all those spells prepared every day you spend crafting the item.',
  },
  {
    title: 'Work per day',
    text: "For each day of crafting, you must work for 8 hours. If an item requires multiple days, those days needn't be consecutive.",
  },
  {
    title: 'Raw materials',
    text: "The cost in the table represents the raw materials needed to make a magic item. The DM determines whether appropriate raw materials are available. In a city, there is a 75 percent chance that the materials are available, and in any other settlement, that chance is 25 percent. If materials aren't available, you must wait at least 7 days before checking on the availability again.",
  },
  {
    title: 'Assistants',
    text: 'Characters can combine their efforts to shorten the crafting time. Divide the time needed to create an item by the number of characters working on it. Normally, only one other character can assist you, but the DM might allow more assistants.',
  },
  {
    title: 'Incorporated items',
    text: "If a magic item incorporates an item that has a purchase cost (such as a weapon or a suit of armor), you must also pay that entire cost or craft that item using the rules in the Player's Handbook.",
  },
];
export const CRAFTING_FOOTNOTE =
  "The time and cost are halved for a consumable item other than a Spell Scroll, whose crafting time and cost are given in the Player's Handbook.";
/** DMG 2024 p.220: chance that raw materials are available. */
export const MATERIALS_CHANCE = { city: 75, otherSettlement: 25, waitDays: 7 } as const;

/** DMG 2024 p.220, Magic Item Tools table. */
export const MAGIC_ITEM_TOOLS: readonly { category: string; tool: string }[] = [
  { category: 'Armor', tool: "Leatherworker's Tools, Smith's Tools, or Weaver's Tools depending on the kind of armor as noted in the tools' descriptions" },
  { category: 'Potion', tool: "Alchemist's Supplies or Herbalism Kit" },
  { category: 'Ring', tool: "Jeweler's Tools" },
  { category: 'Rod', tool: "Woodcarver's Tools" },
  { category: 'Scroll', tool: "Calligrapher's Supplies" },
  { category: 'Staff', tool: "Woodcarver's Tools" },
  { category: 'Wand', tool: "Woodcarver's Tools" },
  { category: 'Weapon', tool: "Leatherworker's Tools, Smith's Tools, or Woodcarver's Tools depending on the kind of weapon as noted in the tools' descriptions" },
  { category: 'Wondrous Item', tool: "Tinker's Tools or the tool required to make the nonmagical item on which the magic item is based" },
];

export interface AwardTierRow {
  tier: 1 | 2 | 3 | 4;
  levels: string;
  minLevel: number;
  maxLevel: number;
  counts: Readonly<Record<AwardRarity, number>>;
  /** The printed "All Items" column. */
  all: number;
}

// DMG 2024 p.218: Magic Items Awarded by Level. Totals row as printed: 19, 28, 23, 19, 11, 100.
export const AWARDED_BY_LEVEL: readonly AwardTierRow[] = [
  { tier: 1, levels: '1-4', minLevel: 1, maxLevel: 4, counts: { common: 6, uncommon: 4, rare: 1, veryRare: 0, legendary: 0 }, all: 11 },
  { tier: 2, levels: '5-10', minLevel: 5, maxLevel: 10, counts: { common: 10, uncommon: 17, rare: 6, veryRare: 1, legendary: 0 }, all: 34 },
  { tier: 3, levels: '11-16', minLevel: 11, maxLevel: 16, counts: { common: 3, uncommon: 7, rare: 11, veryRare: 7, legendary: 2 }, all: 30 },
  { tier: 4, levels: '17-20', minLevel: 17, maxLevel: 20, counts: { common: 0, uncommon: 0, rare: 5, veryRare: 11, legendary: 9 }, all: 25 },
];
export const AWARDED_TOTALS: Readonly<Record<AwardRarity, number> & { all: number }> = {
  common: 19,
  uncommon: 28,
  rare: 23,
  veryRare: 19,
  legendary: 11,
  all: 100,
};
export const AWARDED_SOURCE = 'DMG 2024 p.218, "Magic Items Awarded by Level", and p.219, "Magic Item Tracker"';
/** DMG 2024 p.219 "Magic Item Tracker", quoted. */
export const TRACKER_TEXT =
  'Each time the characters get a magic item, put a check mark in one of the empty circles corresponding to the item\'s rarity and the current level range of the characters. If the characters gain a magic item of a rarity that has no unchecked circles at the current level range, check off an empty circle from a lower tier. If all lower level ranges also have no circles left, check off an empty circle from a higher level range.';
export const WISH_LIST_TEXT =
  "Encourage your players to keep a wish list of magic items they hope their characters will find in the course of the campaign. If you want to award a magic item but don't have a specific magic item in mind, you can pick an item of the appropriate rarity from your players' wish list.";
export const ARTIFACTS_OMITTED_TEXT = 'Artifacts are omitted from the table because they are most often used as plot devices in high-level adventures.';

// DMG 2024 p.58 (ch.3 "Creating a Magic Item"): Magic Item Power by Rarity, read from the page image
// (scratch/g6-pdf61.png; the OCR had "=", "8B"). Guidance for the DM only: the app applies none of it.
export const POWER_BY_RARITY: readonly { rarity: AwardRarity; maxSpellLevel: number; maxBonus: string }[] = [
  { rarity: 'common', maxSpellLevel: 1, maxBonus: '—' },
  { rarity: 'uncommon', maxSpellLevel: 3, maxBonus: '+1' },
  { rarity: 'rare', maxSpellLevel: 5, maxBonus: '+2' },
  { rarity: 'veryRare', maxSpellLevel: 8, maxBonus: '+3' },
  { rarity: 'legendary', maxSpellLevel: 9, maxBonus: '+4' },
];
export const CREATING_SOURCE = 'DMG 2024 p.58, "Creating a Magic Item"';
/** DMG 2024 p.58, quoted. */
export const CREATING_GUIDANCE: readonly { title: string; text: string }[] = [
  {
    title: 'Creating a new item',
    text: "A magic item should either let a character do something they couldn't do before or improve the character's ability to do something they can do already.",
  },
  {
    title: 'Keep it simple',
    text: 'Giving the item charges is fine, especially if it has several different abilities, but simply deciding that an item is always active or can be used a fixed number of times per day might be easier to manage.',
  },
  {
    title: 'Maximum Spell Level',
    text: 'This column of the table indicates the highest-level spell effect the item should confer, in the form of a once-per-day or similarly limited property.',
  },
  {
    title: 'Maximum Bonus',
    text: "If an item delivers a static bonus to AC, attack rolls, saving throws, or ability checks, this column suggests an appropriate bonus based on the item's rarity.",
  },
  {
    title: 'Attunement',
    text: 'Limit Sharing: if having all the characters in a party pass an item around to gain its lasting benefits would be disruptive, the item should require Attunement. Limit Stacking: if the item grants a bonus that other items also grant, it\'s a good idea to require Attunement.',
  },
];