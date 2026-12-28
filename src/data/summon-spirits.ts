/**
 * Summon spell stat blocks (D&D 5.5e / 2024).
 *
 * PHB 2024 Chapter 7 "Spells", the stat blocks printed inside the Summon
 * spells: Aberrant, Bestial, Celestial, Construct, Draconic, Elemental, Fey,
 * Fiendish and Undead Spirit (pp.322-328) and the Giant Insect (p.279). Each
 * block was transcribed from the printed page image, not from the OCR text
 * layer, which scrambles the stat-block grids.
 *
 * Every number scales with the level of the spell slot used ("Use the spell
 * slot's level for the spell's level in the stat block", printed with each
 * spell), so the data holds formulas and `src/logic/summon-spirits.ts` turns
 * them into numbers. Attack bonuses equal the caster's spell attack modifier
 * and save DCs equal the caster's spell save DC; both come from the caller.
 *
 * Find Steed (PHB 2024 p.272-273) is not repeated here: the Otherworldly Steed
 * lives in `creatures.ts` and `logic/primal-companion.ts`.
 *
 * Text tokens used in `text` fields: {DC} is the caster's spell save DC, {L} is
 * the spell level used, {TYPE} is the damage type chosen for the Draconic Spirit.
 */

export type SummonSpiritId =
  | 'aberrant-spirit'
  | 'bestial-spirit'
  | 'celestial-spirit'
  | 'construct-spirit'
  | 'draconic-spirit'
  | 'elemental-spirit'
  | 'fey-spirit'
  | 'fiendish-spirit'
  | 'undead-spirit'
  | 'giant-insect';

export type SummonAbilityKey = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';

export interface SummonVariant {
  id: string;
  /** The label the book uses for the choice made when casting (Slaad, Air, Defender...). */
  label: string;
}

/** `only` lists the variant ids an item applies to; absent means every variant. */
export interface VariantScoped {
  only?: readonly string[];
}

export interface SummonSpeed extends VariantScoped {
  mode: 'walk' | 'climb' | 'fly' | 'swim' | 'burrow';
  feet: number;
  hover?: boolean;
}

export interface SummonTextEntry extends VariantScoped {
  type: 'text';
  section: 'traits' | 'actions' | 'bonus-actions' | 'reactions';
  name: string;
  /** Mood lines under Fey Step print their own name without an "Only" tag. */
  hideOnlyLabel?: boolean;
  text: string;
  /** Multiattack: the number of attacks is half the spell level, rounded down. */
  multiattack?: boolean;
}

export interface SummonAttackEntry extends VariantScoped {
  type: 'attack';
  name: string;
  /** As printed, for example "Melee Attack Roll". */
  kindLabel: string;
  /** As printed, for example "reach 5 ft." or "range 150 ft.". */
  reach: string;
  dice: string;
  /** The printed flat number added before the spell level. */
  flat: number;
  /** A damage type, or one type per variant id. */
  damageType: string | Readonly<Record<string, string>>;
  /** Extra damage printed after the main damage, for example "1d4 Poison". */
  extra?: string;
  rider?: string;
}

export type SummonEntry = SummonTextEntry | SummonAttackEntry;

export interface SummonDamageList {
  damage: readonly (VariantScoped & { text: string })[];
  conditions: readonly string[];
}

export interface SummonSpiritBlock {
  id: SummonSpiritId;
  name: string;
  size: string;
  creatureType: string;
  alignment: string;
  /** Spell ids that use this block. */
  spellIds: readonly string[];
  /** The label of the choice made on casting. */
  variantLabel: string;
  variants: readonly SummonVariant[];
  ac: { base: number; variantBonus?: Readonly<Record<string, number>>; printed: string };
  hp: {
    base: number | Readonly<Record<string, number>>;
    perLevel: number;
    /** HP grows for each spell level above this one (0 = for each spell level). */
    aboveLevel: number;
    printed: string;
  };
  speeds: readonly SummonSpeed[];
  scores: Readonly<Record<SummonAbilityKey, number>>;
  resistances: readonly (VariantScoped & { text: string })[];
  immunities: SummonDamageList;
  senses: string;
  languages: string;
  entries: readonly SummonEntry[];
}

const ALLY_NOTE = 'understands the languages you know';

export const SUMMON_SPIRIT_BLOCKS: readonly SummonSpiritBlock[] = [
  // PHB 2024 p.322: Aberrant Spirit (Summon Aberration).
  {
    id: 'aberrant-spirit',
    name: 'Aberrant Spirit',
    size: 'Medium',
    creatureType: 'Aberration',
    alignment: 'Neutral',
    spellIds: ['summon-aberration'],
    variantLabel: 'Kind',
    variants: [
      { id: 'beholderkin', label: 'Beholderkin' },
      { id: 'mind-flayer', label: 'Mind Flayer' },
      { id: 'slaad', label: 'Slaad' },
    ],
    ac: { base: 11, printed: "11 + the spell's level" },
    hp: { base: 40, perLevel: 10, aboveLevel: 4, printed: '40 + 10 for each spell level above 4' },
    speeds: [
      { mode: 'walk', feet: 30 },
      { mode: 'fly', feet: 30, hover: true, only: ['beholderkin'] },
    ],
    scores: { str: 16, dex: 10, con: 15, int: 16, wis: 10, cha: 6 },
    resistances: [],
    immunities: { damage: [{ text: 'Psychic' }], conditions: [] },
    senses: 'Darkvision 60 ft., Passive Perception 10',
    languages: `Deep Speech, ${ALLY_NOTE}`,
    entries: [
      {
        type: 'text',
        section: 'traits',
        name: 'Regeneration',
        only: ['slaad'],
        text: 'The spirit regains 5 Hit Points at the start of its turn if it has at least 1 Hit Point.',
      },
      {
        type: 'text',
        section: 'traits',
        name: 'Whispering Aura',
        only: ['mind-flayer'],
        text: "At the start of each of the spirit's turns, the spirit emits psionic energy if it doesn't have the Incapacitated condition. Wisdom Saving Throw: DC {DC}, each creature (other than you) within 5 feet of the spirit. Failure: 2d6 Psychic damage.",
      },
      {
        type: 'text',
        section: 'actions',
        name: 'Multiattack',
        multiattack: true,
        text: "The spirit makes a number of attacks equal to half this spell's level (round down).",
      },
      {
        type: 'attack',
        name: 'Claw',
        only: ['slaad'],
        kindLabel: 'Melee Attack Roll',
        reach: 'reach 5 ft.',
        dice: '1d10',
        flat: 3,
        damageType: 'Slashing',
        rider: "and the target can't regain Hit Points until the start of the spirit's next turn.",
      },
      {
        type: 'attack',
        name: 'Eye Ray',
        only: ['beholderkin'],
        kindLabel: 'Ranged Attack Roll',
        reach: 'range 150 ft.',
        dice: '1d8',
        flat: 3,
        damageType: 'Psychic',
      },
      {
        type: 'attack',
        name: 'Psychic Slam',
        only: ['mind-flayer'],
        kindLabel: 'Melee Attack Roll',
        reach: 'reach 5 ft.',
        dice: '1d8',
        flat: 3,
        damageType: 'Psychic',
      },
    ],
  },
  // PHB 2024 p.323: Bestial Spirit (Summon Beast).
  {
    id: 'bestial-spirit',
    name: 'Bestial Spirit',
    size: 'Small',
    creatureType: 'Beast',
    alignment: 'Neutral',
    spellIds: ['summon-beast'],
    variantLabel: 'Environment',
    variants: [
      { id: 'air', label: 'Air' },
      { id: 'land', label: 'Land' },
      { id: 'water', label: 'Water' },
    ],
    ac: { base: 11, printed: "11 + the spell's level" },
    hp: {
      base: { air: 20, land: 30, water: 30 },
      perLevel: 5,
      aboveLevel: 2,
      printed: '20 (Air only) or 30 (Land and Water only) + 5 for each spell level above 2',
    },
    speeds: [
      { mode: 'walk', feet: 30 },
      { mode: 'climb', feet: 30, only: ['land'] },
      { mode: 'fly', feet: 60, only: ['air'] },
      { mode: 'swim', feet: 30, only: ['water'] },
    ],
    scores: { str: 18, dex: 11, con: 16, int: 4, wis: 14, cha: 5 },
    resistances: [],
    immunities: { damage: [], conditions: [] },
    senses: 'Darkvision 60 ft., Passive Perception 12',
    languages: ALLY_NOTE,
    entries: [
      {
        type: 'text',
        section: 'traits',
        name: 'Flyby',
        only: ['air'],
        text: "The spirit doesn't provoke Opportunity Attacks when it flies out of an enemy's reach.",
      },
      {
        type: 'text',
        section: 'traits',
        name: 'Pack Tactics',
        only: ['land', 'water'],
        text: "The spirit has Advantage on an attack roll against a creature if at least one of the spirit's allies is within 5 feet of the creature and the ally doesn't have the Incapacitated condition.",
      },
      {
        type: 'text',
        section: 'traits',
        name: 'Water Breathing',
        only: ['water'],
        text: 'The spirit can breathe only underwater.',
      },
      {
        type: 'text',
        section: 'actions',
        name: 'Multiattack',
        multiattack: true,
        text: "The spirit makes a number of Rend attacks equal to half this spell's level (round down).",
      },
      {
        type: 'attack',
        name: 'Rend',
        kindLabel: 'Melee Attack Roll',
        reach: 'reach 5 ft.',
        dice: '1d8',
        flat: 4,
        damageType: 'Piercing',
      },
    ],
  },
  // PHB 2024 p.323: Celestial Spirit (Summon Celestial).
  {
    id: 'celestial-spirit',
    name: 'Celestial Spirit',
    size: 'Large',
    creatureType: 'Celestial',
    alignment: 'Neutral',
    spellIds: ['summon-celestial'],
    variantLabel: 'Form',
    variants: [
      { id: 'avenger', label: 'Avenger' },
      { id: 'defender', label: 'Defender' },
    ],
    ac: { base: 11, variantBonus: { defender: 2 }, printed: "11 + the spell's level + 2 (Defender only)" },
    hp: { base: 40, perLevel: 10, aboveLevel: 5, printed: '40 + 10 for each spell level above 5' },
    speeds: [
      { mode: 'walk', feet: 30 },
      { mode: 'fly', feet: 40 },
    ],
    scores: { str: 16, dex: 14, con: 16, int: 10, wis: 14, cha: 16 },
    resistances: [{ text: 'Radiant' }],
    immunities: { damage: [], conditions: ['Charmed', 'Frightened'] },
    senses: 'Darkvision 60 ft., Passive Perception 12',
    languages: `Celestial, ${ALLY_NOTE}`,
    entries: [
      {
        type: 'text',
        section: 'actions',
        name: 'Multiattack',
        multiattack: true,
        text: "The spirit makes a number of attacks equal to half this spell's level (round down).",
      },
      {
        type: 'attack',
        name: 'Radiant Bow',
        only: ['avenger'],
        kindLabel: 'Ranged Attack Roll',
        reach: 'range 600 ft.',
        dice: '2d6',
        flat: 2,
        damageType: 'Radiant',
      },
      {
        type: 'attack',
        name: 'Radiant Mace',
        only: ['defender'],
        kindLabel: 'Melee Attack Roll',
        reach: 'reach 5 ft.',
        dice: '1d10',
        flat: 3,
        damageType: 'Radiant',
        rider:
          'and the spirit can choose itself or another creature it can see within 10 feet of the target. The chosen creature gains 1d10 Temporary Hit Points.',
      },
      {
        type: 'text',
        section: 'actions',
        name: 'Healing Touch (1/Day)',
        text: 'The spirit touches another creature. The target regains Hit Points equal to 2d8 + {L}.',
      },
    ],
  },
  // PHB 2024 p.324: Construct Spirit (Summon Construct).
  {
    id: 'construct-spirit',
    name: 'Construct Spirit',
    size: 'Medium',
    creatureType: 'Construct',
    alignment: 'Neutral',
    spellIds: ['summon-construct'],
    variantLabel: 'Material',
    variants: [
      { id: 'clay', label: 'Clay' },
      { id: 'metal', label: 'Metal' },
      { id: 'stone', label: 'Stone' },
    ],
    ac: { base: 13, printed: "13 + the spell's level" },
    hp: { base: 40, perLevel: 15, aboveLevel: 4, printed: '40 + 15 for each spell level above 4' },
    speeds: [{ mode: 'walk', feet: 30 }],
    scores: { str: 18, dex: 10, con: 18, int: 14, wis: 11, cha: 5 },
    resistances: [{ text: 'Poison' }],
    immunities: { damage: [], conditions: ['Charmed', 'Exhaustion', 'Frightened', 'Paralyzed', 'Poisoned'] },
    senses: 'Darkvision 60 ft., Passive Perception 10',
    languages: 'Understands the languages you know',
    entries: [
      {
        type: 'text',
        section: 'traits',
        name: 'Heated Body',
        only: ['metal'],
        text: 'A creature that hits the spirit with a melee attack or that starts its turn in a grapple with the spirit takes 1d10 Fire damage.',
      },
      {
        type: 'text',
        section: 'traits',
        name: 'Stony Lethargy',
        only: ['stone'],
        text: "When a creature starts its turn within 10 feet of the spirit, the spirit can target it with magical energy if the spirit can see it. Wisdom Saving Throw: DC {DC}, the target. Failure: Until the start of its next turn, the target can't make Opportunity Attacks, and its Speed is halved.",
      },
      {
        type: 'text',
        section: 'actions',
        name: 'Multiattack',
        multiattack: true,
        text: "The spirit makes a number of Slam attacks equal to half this spell's level (round down).",
      },
      {
        type: 'attack',
        name: 'Slam',
        kindLabel: 'Melee Attack Roll',
        reach: 'reach 5 ft.',
        dice: '1d8',
        flat: 4,
        damageType: 'Bludgeoning',
      },
      {
        type: 'text',
        section: 'reactions',
        name: 'Berserk Lashing',
        only: ['clay'],
        text: 'Trigger: The spirit takes damage from a creature. Response: The spirit makes a Slam attack against that creature if possible, or the spirit moves up to half its Speed toward that creature without provoking Opportunity Attacks.',
      },
    ],
  },
  // PHB 2024 p.325: Draconic Spirit (Summon Dragon).
  {
    id: 'draconic-spirit',
    name: 'Draconic Spirit',
    size: 'Large',
    creatureType: 'Dragon',
    alignment: 'Neutral',
    spellIds: ['summon-dragon'],
    variantLabel: 'Damage type (Shared Resistances and Breath Weapon)',
    variants: [
      { id: 'acid', label: 'Acid' },
      { id: 'cold', label: 'Cold' },
      { id: 'fire', label: 'Fire' },
      { id: 'lightning', label: 'Lightning' },
      { id: 'poison', label: 'Poison' },
    ],
    ac: { base: 14, printed: "14 + the spell's level" },
    hp: { base: 50, perLevel: 10, aboveLevel: 5, printed: '50 + 10 for each spell level above 5' },
    speeds: [
      { mode: 'walk', feet: 30 },
      { mode: 'fly', feet: 60 },
      { mode: 'swim', feet: 30 },
    ],
    scores: { str: 19, dex: 14, con: 17, int: 10, wis: 14, cha: 14 },
    resistances: [{ text: 'Acid' }, { text: 'Cold' }, { text: 'Fire' }, { text: 'Lightning' }, { text: 'Poison' }],
    immunities: { damage: [], conditions: ['Charmed', 'Frightened', 'Poisoned'] },
    senses: 'Blindsight 30 ft., Darkvision 60 ft., Passive Perception 12',
    languages: `Draconic, ${ALLY_NOTE}`,
    entries: [
      {
        type: 'text',
        section: 'traits',
        name: 'Shared Resistances',
        text: 'When you summon the spirit, choose one of its Resistances. You have Resistance to the chosen damage type until the spell ends.',
      },
      {
        type: 'text',
        section: 'actions',
        name: 'Multiattack',
        multiattack: true,
        text: "The spirit makes a number of Rend attacks equal to half the spell's level (round down), and it uses Breath Weapon.",
      },
      {
        type: 'attack',
        name: 'Rend',
        kindLabel: 'Melee Attack',
        reach: 'reach 10 feet.',
        dice: '1d6',
        flat: 4,
        damageType: 'Piercing',
      },
      {
        type: 'text',
        section: 'actions',
        name: 'Breath Weapon',
        text: 'Dexterity Saving Throw: DC {DC}, each creature in a 30-foot Cone. Failure: 2d6 {TYPE} damage (a type this spirit has Resistance to, your choice when you cast the spell). Success: Half damage.',
      },
    ],
  },
  // PHB 2024 p.325: Elemental Spirit (Summon Elemental).
  {
    id: 'elemental-spirit',
    name: 'Elemental Spirit',
    size: 'Medium',
    creatureType: 'Elemental',
    alignment: 'Neutral',
    spellIds: ['summon-elemental'],
    variantLabel: 'Element',
    variants: [
      { id: 'air', label: 'Air' },
      { id: 'earth', label: 'Earth' },
      { id: 'fire', label: 'Fire' },
      { id: 'water', label: 'Water' },
    ],
    ac: { base: 11, printed: "11 + the spell's level" },
    hp: { base: 50, perLevel: 10, aboveLevel: 4, printed: '50 + 10 for each spell level above 4' },
    speeds: [
      { mode: 'walk', feet: 40 },
      { mode: 'burrow', feet: 40, only: ['earth'] },
      { mode: 'fly', feet: 40, hover: true, only: ['air'] },
      { mode: 'swim', feet: 40, only: ['water'] },
    ],
    scores: { str: 18, dex: 15, con: 17, int: 4, wis: 10, cha: 16 },
    resistances: [
      { text: 'Acid', only: ['water'] },
      { text: 'Lightning and Thunder', only: ['air'] },
      { text: 'Piercing and Slashing', only: ['earth'] },
    ],
    immunities: {
      damage: [{ text: 'Fire', only: ['fire'] }, { text: 'Poison' }],
      conditions: ['Exhaustion', 'Paralyzed', 'Petrified', 'Poisoned'],
    },
    senses: 'Darkvision 60 ft., Passive Perception 10',
    languages: `Primordial, ${ALLY_NOTE}`,
    entries: [
      {
        type: 'text',
        section: 'traits',
        name: 'Amorphous Form',
        only: ['air', 'fire', 'water'],
        text: 'The spirit can move through a space as narrow as 1 inch wide without it counting as Difficult Terrain.',
      },
      {
        type: 'text',
        section: 'actions',
        name: 'Multiattack',
        multiattack: true,
        text: "The spirit makes a number of Slam attacks equal to half this spell's level (round down).",
      },
      {
        type: 'attack',
        name: 'Slam',
        kindLabel: 'Melee Attack Roll',
        reach: 'reach 5 ft.',
        dice: '1d10',
        flat: 4,
        damageType: { air: 'Lightning', earth: 'Bludgeoning', fire: 'Fire', water: 'Cold' },
      },
    ],
  },
  // PHB 2024 p.326: Fey Spirit (Summon Fey).
  {
    id: 'fey-spirit',
    name: 'Fey Spirit',
    size: 'Small',
    creatureType: 'Fey',
    alignment: 'Neutral',
    spellIds: ['summon-fey'],
    variantLabel: 'Mood',
    variants: [
      { id: 'fuming', label: 'Fuming' },
      { id: 'mirthful', label: 'Mirthful' },
      { id: 'tricksy', label: 'Tricksy' },
    ],
    ac: { base: 12, printed: "12 + the spell's level" },
    hp: { base: 30, perLevel: 10, aboveLevel: 3, printed: '30 + 10 for each spell level above 3' },
    speeds: [
      { mode: 'walk', feet: 30 },
      { mode: 'fly', feet: 30 },
    ],
    scores: { str: 13, dex: 16, con: 14, int: 14, wis: 11, cha: 16 },
    resistances: [],
    immunities: { damage: [], conditions: ['Charmed'] },
    senses: 'Darkvision 60 ft., Passive Perception 10',
    languages: `Sylvan, ${ALLY_NOTE}`,
    entries: [
      {
        type: 'text',
        section: 'actions',
        name: 'Multiattack',
        multiattack: true,
        text: "The spirit makes a number of Fey Blade attacks equal to half this spell's level (round down).",
      },
      {
        type: 'attack',
        name: 'Fey Blade',
        kindLabel: 'Melee Attack Roll',
        reach: 'reach 5 ft.',
        dice: '2d6',
        flat: 3,
        damageType: 'Force',
      },
      {
        type: 'text',
        section: 'bonus-actions',
        name: 'Fey Step',
        text: "The spirit magically teleports up to 30 feet to an unoccupied space it can see. Then one of the following effects occurs, based on the spirit's chosen mood:",
      },
      {
        type: 'text',
        section: 'bonus-actions',
        name: 'Fuming',
        only: ['fuming'],
        hideOnlyLabel: true,
        text: 'The spirit has Advantage on the next attack roll it makes before the end of this turn.',
      },
      {
        type: 'text',
        section: 'bonus-actions',
        name: 'Mirthful',
        only: ['mirthful'],
        hideOnlyLabel: true,
        text: 'Wisdom Saving Throw: DC {DC}, one creature the spirit can see within 10 feet of itself. Failure: The target is Charmed by you and the spirit for 1 minute or until the target takes any damage.',
      },
      {
        type: 'text',
        section: 'bonus-actions',
        name: 'Tricksy',
        only: ['tricksy'],
        hideOnlyLabel: true,
        text: 'The spirit fills a 10-foot Cube within 5 feet of it with magical Darkness, which lasts until the end of its next turn.',
      },
    ],
  },
  // PHB 2024 pp.326-327: Fiendish Spirit (Summon Fiend).
  {
    id: 'fiendish-spirit',
    name: 'Fiendish Spirit',
    size: 'Large',
    creatureType: 'Fiend',
    alignment: 'Neutral',
    spellIds: ['summon-fiend'],
    variantLabel: 'Kind',
    variants: [
      { id: 'demon', label: 'Demon' },
      { id: 'devil', label: 'Devil' },
      { id: 'yugoloth', label: 'Yugoloth' },
    ],
    ac: { base: 12, printed: "12 + the spell's level" },
    hp: {
      base: { demon: 50, devil: 40, yugoloth: 60 },
      perLevel: 15,
      aboveLevel: 6,
      printed: '50 (Demon only) or 40 (Devil only) or 60 (Yugoloth only) + 15 for each spell level above 6',
    },
    speeds: [
      { mode: 'walk', feet: 40 },
      { mode: 'climb', feet: 40, only: ['demon'] },
      { mode: 'fly', feet: 60, only: ['devil'] },
    ],
    scores: { str: 13, dex: 16, con: 15, int: 10, wis: 10, cha: 16 },
    resistances: [{ text: 'Fire' }],
    immunities: { damage: [{ text: 'Poison' }], conditions: ['Poisoned'] },
    senses: 'Darkvision 60 ft., Passive Perception 10',
    languages: 'Abyssal, Infernal, Telepathy 60 ft.',
    entries: [
      {
        type: 'text',
        section: 'traits',
        name: 'Death Throes',
        only: ['demon'],
        text: 'When the spirit drops to 0 Hit Points or the spell ends, the spirit explodes. Dexterity Saving Throw: DC {DC}, each creature in a 10-foot Emanation originating from the spirit. Failure: 2d10 + {L} Fire damage. Success: Half damage.',
      },
      {
        type: 'text',
        section: 'traits',
        name: "Devil's Sight",
        only: ['devil'],
        text: "Magical Darkness doesn't impede the spirit's Darkvision.",
      },
      {
        type: 'text',
        section: 'traits',
        name: 'Magic Resistance',
        text: 'The spirit has Advantage on saving throws against spells and other magical effects.',
      },
      {
        type: 'text',
        section: 'actions',
        name: 'Multiattack',
        multiattack: true,
        text: "The spirit makes a number of attacks equal to half this spell's level (round down).",
      },
      {
        type: 'attack',
        name: 'Bite',
        only: ['demon'],
        kindLabel: 'Melee Attack Roll',
        reach: 'reach 5 ft.',
        dice: '1d12',
        flat: 3,
        damageType: 'Necrotic',
      },
      {
        type: 'attack',
        name: 'Claws',
        only: ['yugoloth'],
        kindLabel: 'Melee Attack Roll',
        reach: 'reach 5 ft.',
        dice: '1d8',
        flat: 3,
        damageType: 'Slashing',
        rider:
          'Immediately after the attack hits or misses, the spirit can teleport up to 30 feet to an unoccupied space it can see.',
      },
      {
        type: 'attack',
        name: 'Fiery Strike',
        only: ['devil'],
        kindLabel: 'Melee or Ranged Attack Roll',
        reach: 'reach 5 ft. or range 150 ft.',
        dice: '2d6',
        flat: 3,
        damageType: 'Fire',
      },
    ],
  },
  // PHB 2024 p.328: Undead Spirit (Summon Undead).
  {
    id: 'undead-spirit',
    name: 'Undead Spirit',
    size: 'Medium',
    creatureType: 'Undead',
    alignment: 'Neutral',
    spellIds: ['summon-undead'],
    variantLabel: 'Form',
    variants: [
      { id: 'ghostly', label: 'Ghostly' },
      { id: 'putrid', label: 'Putrid' },
      { id: 'skeletal', label: 'Skeletal' },
    ],
    ac: { base: 11, printed: "11 + the spell's level" },
    hp: {
      base: { ghostly: 30, putrid: 30, skeletal: 20 },
      perLevel: 10,
      aboveLevel: 3,
      printed: '30 (Ghostly and Putrid only) or 20 (Skeletal only) + 10 for each spell level above 3',
    },
    speeds: [
      { mode: 'walk', feet: 30 },
      { mode: 'fly', feet: 40, hover: true, only: ['ghostly'] },
    ],
    scores: { str: 12, dex: 16, con: 15, int: 4, wis: 10, cha: 9 },
    resistances: [],
    immunities: {
      damage: [{ text: 'Necrotic' }, { text: 'Poison' }],
      conditions: ['Exhaustion', 'Frightened', 'Paralyzed', 'Poisoned'],
    },
    senses: 'Darkvision 60 ft., Passive Perception 10',
    languages: 'Understands the languages you know',
    entries: [
      {
        type: 'text',
        section: 'traits',
        name: 'Festering Aura',
        only: ['putrid'],
        text: "Constitution Saving Throw: DC {DC}, any creature (other than you) that starts its turn within a 5-foot Emanation originating from the spirit. Failure: The creature has the Poisoned condition until the start of its next turn.",
      },
      {
        type: 'text',
        section: 'traits',
        name: 'Incorporeal Passage',
        only: ['ghostly'],
        text: 'The spirit can move through other creatures and objects as if they were Difficult Terrain. If it ends its turn inside an object, it is shunted to the nearest unoccupied space and takes 1d10 Force damage for every 5 feet traveled.',
      },
      {
        type: 'text',
        section: 'actions',
        name: 'Multiattack',
        multiattack: true,
        text: "The spirit makes a number of attacks equal to half this spell's level (round down).",
      },
      {
        type: 'attack',
        name: 'Deathly Touch',
        only: ['ghostly'],
        kindLabel: 'Melee Attack Roll',
        reach: 'reach 5 ft.',
        dice: '1d8',
        flat: 3,
        damageType: 'Necrotic',
        rider: 'and the target has the Frightened condition until the end of its next turn.',
      },
      {
        type: 'attack',
        name: 'Grave Bolt',
        only: ['skeletal'],
        kindLabel: 'Ranged Attack Roll',
        reach: 'range 150 ft.',
        dice: '2d4',
        flat: 3,
        damageType: 'Necrotic',
      },
      {
        type: 'attack',
        name: 'Rotting Claw',
        only: ['putrid'],
        kindLabel: 'Melee Attack Roll',
        reach: 'reach 5 ft.',
        dice: '1d6',
        flat: 3,
        damageType: 'Slashing',
        rider: 'If the target has the Poisoned condition, it has the Paralyzed condition until the end of its next turn.',
      },
    ],
  },
  // PHB 2024 p.279: Giant Insect (Giant Insect spell).
  {
    id: 'giant-insect',
    name: 'Giant Insect',
    size: 'Large',
    creatureType: 'Beast',
    alignment: 'Unaligned',
    spellIds: ['giant-insect'],
    variantLabel: 'Form',
    variants: [
      { id: 'centipede', label: 'Centipede' },
      { id: 'spider', label: 'Spider' },
      { id: 'wasp', label: 'Wasp' },
    ],
    ac: { base: 11, printed: "11 + the spell's level" },
    // Printed (owner confirmed from the page): "30 + 10 for each spell level", with no "above N" unlike the nine spirit blocks (70 at slot 4).
    hp: { base: 30, perLevel: 10, aboveLevel: 0, printed: '30 + 10 for each spell level' },
    speeds: [
      { mode: 'walk', feet: 40 },
      { mode: 'climb', feet: 40 },
      { mode: 'fly', feet: 40, only: ['wasp'] },
    ],
    scores: { str: 17, dex: 13, con: 15, int: 4, wis: 14, cha: 3 },
    resistances: [],
    immunities: { damage: [], conditions: [] },
    senses: 'Darkvision 60 ft., Passive Perception 12',
    languages: 'Understands the languages you know',
    entries: [
      {
        type: 'text',
        section: 'traits',
        name: 'Spider Climb',
        text: 'The insect can climb difficult surfaces, including along ceilings, without needing to make an ability check.',
      },
      {
        type: 'text',
        section: 'actions',
        name: 'Multiattack',
        multiattack: true,
        text: "The insect makes a number of attacks equal to half this spell's level (round down).",
      },
      {
        type: 'attack',
        name: 'Poison Jab',
        kindLabel: 'Melee Attack Roll',
        reach: 'reach 10 ft.',
        dice: '1d6',
        flat: 3,
        damageType: 'Piercing',
        extra: '1d4 Poison',
      },
      {
        type: 'attack',
        name: 'Web Bolt',
        only: ['spider'],
        kindLabel: 'Ranged Attack Roll',
        reach: 'range 60 ft.',
        dice: '1d10',
        flat: 3,
        damageType: 'Bludgeoning',
        rider: "and the target's Speed is reduced to 0 until the start of the insect's next turn.",
      },
      {
        type: 'text',
        section: 'bonus-actions',
        name: 'Venomous Spew',
        only: ['centipede'],
        text: "Constitution Saving Throw: Your spell save DC{DCN}, one creature the insect can see within 10 feet. Failure: The target has the Poisoned condition until the start of the insect's next turn.",
      },
    ],
  },
];

/** Spell id to the block it uses. Find Steed's Otherworldly Steed is in `creatures.ts` (id below). */
export const SUMMON_SPELL_BLOCK: Readonly<Record<string, SummonSpiritId>> = Object.fromEntries(
  SUMMON_SPIRIT_BLOCKS.flatMap((b) => b.spellIds.map((s) => [s, b.id] as const)),
);

/** Find Steed uses the Otherworldly Steed creature, resolved by `resolveOtherworldlySteed`. */
export const FIND_STEED_CREATURE_ID = 'otherworldly-steed';

export function getSummonSpiritBlock(id: SummonSpiritId): SummonSpiritBlock {
  const block = SUMMON_SPIRIT_BLOCKS.find((b) => b.id === id);
  if (!block) throw new RangeError(`Unknown summon stat block: ${id}`);
  return block;
}

/** The stat block a spell summons, or undefined for a spell that summons nothing from this set. */
export function summonSpiritForSpell(spellId: string): SummonSpiritBlock | undefined {
  const id = SUMMON_SPELL_BLOCK[spellId];
  return id ? getSummonSpiritBlock(id) : undefined;
}
