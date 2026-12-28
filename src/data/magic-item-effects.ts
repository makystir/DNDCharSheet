/**
 * Structured effects of magic items on derived numbers (Armor Class, saving throws, ability scores,
 * Speed, spell attack and save DC, weapon attack and damage, Hit Point maximum, ability checks).
 *
 * Source: DMG 2024 chapter 7 "Magic Items A-Z" (Docs/DungeonMastersGuide.md; the SRD 5.2.1 catalog in
 * data/magic-items.ts carries the same text for most items). The rules for wearing and attuning are in
 * PHB 2024 "Magic Items" (p.217-218: Attunement, Wearing and Wielding Items, Multiple Items of the Same Kind).
 * Bracers of Defense (DMG p.241) was checked against the page image because its OCR text is scrambled.
 *
 * Only items listed here have an effect. Any other item, including custom items, has none (a safe default).
 * Each `itemId` is an id of the SRD catalog (data/magic-items.ts) or the DMG catalog (data/dmg-magic-items.ts);
 * a test checks that the id exists and that the catalog text states the number used here.
 *
 * Not modelled (kept out on purpose, see .agents/tasks/followup-program/magic-items-design.md): Boots of Speed
 * (a toggled effect), Cloak of Displacement, Periapts (no number), Ring of Resistance and Armor of Invulnerability
 * (Resistance is a pick, not a number), Ioun Stone of Mastery (Proficiency Bonus), Potion of Giant Strength
 * (one hour), Manuals and Tomes (permanent increases the player records), Bag of Holding.
 */
import type { Ability } from '../types/character';

/** Where the item must be for its effect to count. */
export type MagicWhere =
  /** The worn suit of armor (Equipped: Armor). */
  | 'armor'
  /** The wielded Shield (Equipped: Shield). */
  | 'shield'
  /** A weapon in the inventory. */
  | 'weapon'
  /** Worn, held or otherwise used as the item says; the player ticks Worn. */
  | 'worn'
  /** "On your person": carried is enough. */
  | 'carried';

/** Item kinds that cannot be worn twice (PHB 2024 "Multiple Items of the Same Kind"). */
export type MagicSlot = 'boots' | 'gloves' | 'bracers' | 'headwear' | 'cloak';

export type MagicEffect =
  /** A flat bonus to Armor Class. `unarmored` = only while wearing no armor and using no Shield. */
  | { t: 'ac'; value: number; unarmored?: boolean }
  /** Base AC replaced while no armor is worn: `base` + Dex (Robe of the Archmagi). */
  | { t: 'ac-base'; base: number }
  /** A flat bonus to every saving throw. */
  | { t: 'save'; value: number }
  /** A flat bonus to ability checks (skills and Initiative are ability checks). */
  | { t: 'check'; value: number }
  /** The score becomes `score` while the item is on, but never lowers it. */
  | { t: 'ability-set'; ability: Ability; score: number }
  /** The score increases by `amount`, to a maximum of `max`. */
  | { t: 'ability-add'; ability: Ability; amount: number; max: number }
  /** Speed becomes at least `feet` (it is never lowered). */
  | { t: 'speed-min'; feet: number }
  /** A flat bonus to spell attack rolls. */
  | { t: 'spell-attack'; value: number }
  /** A flat bonus to spell save DCs (`classId` limits it to that class's spells). */
  | { t: 'spell-dc'; value: number; classId?: string }
  /** A flat bonus to attack rolls and damage rolls made with this weapon. */
  | { t: 'weapon'; attack: number; damage: number }
  /** Hit Point maximum increases by this much for each level. */
  | { t: 'hp-per-level'; value: number };

export interface MagicItemEffectDef {
  /** Catalog id (SRD or DMG catalog). */
  readonly itemId: string;
  /** The printed variant ("+2", "fire", "strength"); omitted when the item has none. */
  readonly variant?: string;
  /** Name shown as the source in every breakdown. */
  readonly label: string;
  readonly where: MagicWhere;
  /** Attunement is required for the effect (the catalog text says "Requires Attunement"). */
  readonly attunement: boolean;
  /** Attunement prerequisite: class ids, or 'spellcaster'. Without it the effect does not count. */
  readonly requires?: readonly string[] | 'spellcaster';
  readonly slot?: MagicSlot;
  readonly effects: readonly MagicEffect[];
}

const PLUS = ['+1', '+2', '+3'] as const;

function plus(
  itemId: string,
  label: string,
  where: MagicWhere,
  attunement: boolean,
  make: (n: number) => MagicEffect[],
  extra: Partial<MagicItemEffectDef> = {},
): MagicItemEffectDef[] {
  return PLUS.map((variant, i) => ({ itemId, variant, label: `${label} ${variant}`, where, attunement, effects: make(i + 1), ...extra }));
}

const GIANT: ReadonlyArray<[string, number]> = [
  ['hill', 21],
  ['frost', 23],
  ['stone', 23],
  ['fire', 25],
  ['cloud', 27],
  ['storm', 29],
];

const IOUN_ABILITY: ReadonlyArray<[string, Ability]> = [
  ['agility', 'dex'],
  ['fortitude', 'con'],
  ['insight', 'wis'],
  ['intellect', 'int'],
  ['leadership', 'cha'],
  ['strength', 'str'],
];

const CASTER_CLASSES = ['sorcerer', 'warlock', 'wizard'] as const;

function fixedWeapon(itemId: string, label: string, bonus: number, requires?: readonly string[], extra: MagicEffect[] = []): MagicItemEffectDef {
  return { itemId, label, where: 'weapon', attunement: true, ...(requires ? { requires } : {}), effects: [{ t: 'weapon', attack: bonus, damage: bonus }, ...extra] };
}

function fixedArmor(itemId: string, label: string, bonus: number, attunement: boolean): MagicItemEffectDef {
  return { itemId, label, where: 'armor', attunement, effects: [{ t: 'ac', value: bonus }] };
}

export const MAGIC_ITEM_EFFECTS: readonly MagicItemEffectDef[] = [
  // Armor and Shields: the bonus is in addition to the armor's own AC (DMG "Armor, +1, +2, or +3", "Shield, +1, +2, or +3").
  ...plus('armor-1-2-or-3', 'Armor', 'armor', false, (n) => [{ t: 'ac', value: n }]),
  ...plus('shield-1-2-or-3', 'Shield', 'shield', false, (n) => [{ t: 'ac', value: n }]),
  { itemId: 'shield-of-the-cavalier', label: 'Shield of the Cavalier', where: 'shield', attunement: true, effects: [{ t: 'ac', value: 2 }] },
  fixedArmor('dwarven-plate', 'Dwarven Plate', 2, false),
  fixedArmor('elven-chain', 'Elven Chain', 1, false),
  fixedArmor('glamoured-studded-leather', 'Glamoured Studded Leather', 1, false),
  fixedArmor('demon-armor', 'Demon Armor', 1, true),
  fixedArmor('dragon-scale-mail', 'Dragon Scale Mail', 1, true),
  fixedArmor('efreeti-chain', 'Efreeti Chain', 3, true),
  // Weapons.
  ...plus('weapon-1-2-or-3', 'Weapon', 'weapon', false, (n) => [{ t: 'weapon', attack: n, damage: n }]),
  fixedWeapon('berserker-axe', 'Berserker Axe', 1, undefined, [{ t: 'hp-per-level', value: 1 }]),
  fixedWeapon('defender', 'Defender', 3),
  fixedWeapon('holy-avenger', 'Holy Avenger', 3, ['paladin']),
  fixedWeapon('sun-blade', 'Sun Blade', 2),
  fixedWeapon('vorpal-sword', 'Vorpal Sword', 3),
  // Armor Class and saving throws.
  { itemId: 'cloak-of-protection', label: 'Cloak of Protection', where: 'worn', attunement: true, slot: 'cloak', effects: [{ t: 'ac', value: 1 }, { t: 'save', value: 1 }] },
  { itemId: 'ring-of-protection', label: 'Ring of Protection', where: 'worn', attunement: true, effects: [{ t: 'ac', value: 1 }, { t: 'save', value: 1 }] },
  { itemId: 'robe-of-stars', label: 'Robe of Stars', where: 'worn', attunement: true, effects: [{ t: 'save', value: 1 }] },
  { itemId: 'stone-of-good-luck-luckstone', label: 'Stone of Good Luck', where: 'carried', attunement: true, effects: [{ t: 'check', value: 1 }, { t: 'save', value: 1 }] },
  { itemId: 'bracers-of-defense', label: 'Bracers of Defense', where: 'worn', attunement: true, slot: 'bracers', effects: [{ t: 'ac', value: 2, unarmored: true }] },
  { itemId: 'scarab-of-protection', label: 'Scarab of Protection', where: 'carried', attunement: true, effects: [{ t: 'ac', value: 1 }] },
  { itemId: 'ioun-stone', variant: 'protection', label: 'Ioun Stone of Protection', where: 'worn', attunement: true, effects: [{ t: 'ac', value: 1 }] },
  // Ability scores.
  { itemId: 'amulet-of-health', label: 'Amulet of Health', where: 'worn', attunement: true, effects: [{ t: 'ability-set', ability: 'con', score: 19 }] },
  { itemId: 'gauntlets-of-ogre-power', label: 'Gauntlets of Ogre Power', where: 'worn', attunement: true, slot: 'gloves', effects: [{ t: 'ability-set', ability: 'str', score: 19 }] },
  { itemId: 'headband-of-intellect', label: 'Headband of Intellect', where: 'worn', attunement: true, slot: 'headwear', effects: [{ t: 'ability-set', ability: 'int', score: 19 }] },
  { itemId: 'belt-of-dwarvenkind', label: 'Belt of Dwarvenkind', where: 'worn', attunement: true, effects: [{ t: 'ability-add', ability: 'con', amount: 2, max: 20 }] },
  ...GIANT.map(([variant, score]): MagicItemEffectDef => ({
    itemId: 'belt-of-giant-strength',
    variant,
    label: `Belt of Giant Strength (${variant})`,
    where: 'worn',
    attunement: true,
    effects: [{ t: 'ability-set', ability: 'str', score }],
  })),
  ...IOUN_ABILITY.map(([variant, ability]): MagicItemEffectDef => ({
    itemId: 'ioun-stone',
    variant,
    label: `Ioun Stone of ${variant.charAt(0).toUpperCase()}${variant.slice(1)}`,
    where: 'worn',
    attunement: true,
    effects: [{ t: 'ability-add', ability, amount: 2, max: 20 }],
  })),
  // Speed.
  { itemId: 'boots-of-striding-and-springing', label: 'Boots of Striding and Springing', where: 'worn', attunement: true, slot: 'boots', effects: [{ t: 'speed-min', feet: 30 }] },
  // Spell attack rolls and spell save DCs.
  { itemId: 'robe-of-the-archmagi', label: 'Robe of the Archmagi', where: 'worn', attunement: true, requires: CASTER_CLASSES, effects: [{ t: 'ac-base', base: 15 }, { t: 'spell-attack', value: 2 }, { t: 'spell-dc', value: 2 }] },
  { itemId: 'staff-of-power', label: 'Staff of Power', where: 'worn', attunement: true, requires: CASTER_CLASSES, effects: [{ t: 'ac', value: 2 }, { t: 'save', value: 2 }, { t: 'spell-attack', value: 2 }] },
  { itemId: 'staff-of-the-magi', label: 'Staff of the Magi', where: 'worn', attunement: true, requires: CASTER_CLASSES, effects: [{ t: 'spell-attack', value: 2 }] },
  { itemId: 'talisman-of-pure-good', label: 'Talisman of Pure Good', where: 'worn', attunement: true, requires: ['cleric', 'paladin'], effects: [{ t: 'spell-attack', value: 2 }] },
  ...plus('wand-of-the-war-mage-1-2-or-3', 'Wand of the War Mage', 'worn', true, (n) => [{ t: 'spell-attack', value: n }], { requires: 'spellcaster' }),
  ...plus('rod-of-the-pact-keeper', 'Rod of the Pact Keeper', 'worn', true, (n) => [
    { t: 'spell-attack', value: n },
    { t: 'spell-dc', value: n, classId: 'warlock' },
  ], { requires: ['warlock'] }),
];

/** The effect definition for a catalog item and variant, or undefined (an unknown item has no effect). */
export function effectDefFor(itemId: string | undefined, variant: string | undefined): MagicItemEffectDef | undefined {
  if (itemId === undefined) return undefined;
  return MAGIC_ITEM_EFFECTS.find((d) => d.itemId === itemId && d.variant === (variant || undefined));
}

/** Variants offered for a catalog item ([] when it has none), or null when the item has no modelled effect. */
export function variantsOf(itemId: string): string[] | null {
  const defs = MAGIC_ITEM_EFFECTS.filter((d) => d.itemId === itemId);
  if (defs.length === 0) return null;
  return defs.flatMap((d) => (d.variant !== undefined ? [d.variant] : []));
}

/** Whether the catalog item has any modelled effect. */
export function hasEffects(itemId: string | undefined): boolean {
  return itemId !== undefined && MAGIC_ITEM_EFFECTS.some((d) => d.itemId === itemId);
}
