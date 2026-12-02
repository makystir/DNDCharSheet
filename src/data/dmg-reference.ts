/**
 * DMG 2024 chapter 3 "DM's Toolbox" look-up shelves: Poison (printed pp.90-91), Magical Contagions (p.61),
 * Environmental Effects (pp.68-69) and Fear and Mental Stress (p.70). Text is condensed only where noted; every DC,
 * price, dice expression and duration is as printed and was read against the page images.
 */
export type PoisonType = 'Contact' | 'Ingested' | 'Inhaled' | 'Injury';

export interface DmgPoison {
  id: string;
  name: string;
  /** Price of a single dose in gp. */
  priceGp: number;
  type: PoisonType;
  text: string;
}

export const POISON_SOURCE = 'DMG 2024, ch. 3 "Poison"';

export const POISON_TYPES: readonly { type: PoisonType; text: string }[] = [
  { type: 'Contact', text: 'Can be smeared on an object and remains potent until it is touched or washed off. A creature that touches it with exposed skin suffers its effects.' },
  { type: 'Ingested', text: 'A creature must swallow an entire dose to suffer its effects. The dose can be delivered in food or a liquid. You may decide that a partial dose has a reduced effect, such as Advantage on the saving throw or half damage on a failed save.' },
  { type: 'Inhaled', text: 'Powders and gases take effect when inhaled. Blowing the powder or releasing the gas subjects creatures in a 5-foot Cube to its effect. The cloud dissipates immediately afterward. Holding one\'s breath is ineffective.' },
  { type: 'Injury', text: 'Can be applied as a Bonus Action to a weapon, a piece of ammunition, or similar object. It remains potent until delivered through a wound or washed off. A creature that takes Piercing or Slashing damage from an object coated with it is exposed to its effects.' },
];

export const HARVESTING_POISON =
  'A character can attempt to harvest poison from a venomous creature that is dead or has the Incapacitated condition. The effort takes 1d6 minutes, after which the character makes a DC 20 Intelligence (Nature) check using a Poisoner\'s Kit. On a success, the character harvests enough poison for a single dose, and no more can be harvested from that creature. On a failure, no poison is extracted. If the character fails by 5 or more, the character is subjected to the creature\'s poison.';

export const DMG_POISONS: readonly DmgPoison[] = [
  { id: 'assassins-blood', name: "Assassin's Blood", priceGp: 150, type: 'Ingested', text: "A creature subjected to Assassin's Blood makes a DC 10 Constitution saving throw. On a failed save, the creature takes 6 (1d12) Poison damage and has the Poisoned condition for 24 hours. On a successful save, the creature takes half as much damage only." },
  { id: 'burnt-othur-fumes', name: 'Burnt Othur Fumes', priceGp: 500, type: 'Inhaled', text: 'A creature subjected to Burnt Othur Fumes must succeed on a DC 13 Constitution saving throw or take 10 (3d6) Poison damage, and it must repeat the save at the start of each of its turns. On each successive failed save, the creature takes 3 (1d6) Poison damage. After three successful saves, the poison ends.' },
  { id: 'carrion-crawler-mucus', name: 'Carrion Crawler Mucus', priceGp: 200, type: 'Contact', text: 'A creature subjected to Carrion Crawler Mucus must succeed on a DC 13 Constitution saving throw or have the Poisoned condition for 1 minute. The creature also has the Paralyzed condition while Poisoned in this way. The creature repeats the save at the end of each of its turns, ending the effect on itself on a success.' },
  { id: 'essence-of-ether', name: 'Essence of Ether', priceGp: 300, type: 'Inhaled', text: 'A creature subjected to Essence of Ether must succeed on a DC 15 Constitution saving throw or have the Poisoned condition for 8 hours. The creature also has the Unconscious condition while Poisoned in this way. The creature wakes up if it takes damage or if another creature takes an action to shake it awake.' },
  { id: 'lolths-sting', name: "Lolth's Sting", priceGp: 200, type: 'Injury', text: "A creature subjected to Lolth's Sting must succeed on a DC 13 Constitution saving throw or have the Poisoned condition for 1 hour. If the creature fails the save by 5 or more, the creature also has the Unconscious condition while Poisoned in this way. The creature wakes up if it takes damage or if another creature takes an action to shake it awake." },
  { id: 'malice', name: 'Malice', priceGp: 250, type: 'Inhaled', text: 'A creature subjected to Malice must succeed on a DC 15 Constitution saving throw or have the Poisoned condition for 1 hour. The creature also has the Blinded condition while Poisoned in this way.' },
  { id: 'midnight-tears', name: 'Midnight Tears', priceGp: 1500, type: 'Ingested', text: "A creature that ingests Midnight Tears suffers no effect until the stroke of midnight. Any effect that ends the Poisoned condition neutralizes this poison. If the poison hasn't been neutralized before midnight, the creature makes a DC 17 Constitution saving throw, taking 31 (9d6) Poison damage on a failed save or half as much damage on a successful one." },
  { id: 'oil-of-taggit', name: 'Oil of Taggit', priceGp: 400, type: 'Contact', text: 'A creature subjected to Oil of Taggit must succeed on a DC 13 Constitution saving throw or have the Poisoned condition for 24 hours. The creature also has the Unconscious condition while Poisoned in this way. It wakes up if it takes damage.' },
  { id: 'pale-tincture', name: 'Pale Tincture', priceGp: 250, type: 'Ingested', text: "A creature subjected to Pale Tincture must succeed on a DC 16 Constitution saving throw or take 3 (1d6) Poison damage and have the Poisoned condition. The Poisoned creature repeats the save every 24 hours, taking 3 (1d6) Poison damage on a failed save. The damage the poison deals can't be healed by any means while the creature remains Poisoned. After seven successful saves against the poison, the creature is no longer Poisoned." },
  { id: 'purple-worm-poison', name: 'Purple Worm Poison', priceGp: 2000, type: 'Injury', text: 'A creature subjected to Purple Worm Poison makes a DC 21 Constitution saving throw, taking 35 (10d6) Poison damage on a failed save or half as much damage on a successful one.' },
  { id: 'serpent-venom', name: 'Serpent Venom', priceGp: 200, type: 'Injury', text: 'A creature subjected to Serpent Venom must succeed on a DC 11 Constitution saving throw, taking 10 (3d6) Poison damage on a failed save or half as much damage on a successful one.' },
  { id: 'torpor', name: 'Torpor', priceGp: 600, type: 'Ingested', text: "A creature subjected to Torpor poison must succeed on a DC 15 Constitution saving throw or have the Poisoned condition for 4d6 hours. The creature's Speed is halved while the creature is Poisoned in this way." },
  { id: 'truth-serum', name: 'Truth Serum', priceGp: 150, type: 'Ingested', text: "A creature subjected to Truth Serum must succeed on a DC 11 Constitution saving throw or have the Poisoned condition for 1 hour. The Poisoned creature can't knowingly communicate a lie." },
  { id: 'wyvern-poison', name: 'Wyvern Poison', priceGp: 1200, type: 'Injury', text: 'A creature subjected to Wyvern Poison makes a DC 14 Constitution saving throw, taking 24 (7d6) Poison damage on a failed save or half as much damage on a successful one.' },
];

export interface DmgContagion {
  id: string;
  name: string;
  /** Paragraphs in book order; a leading "Label." is the printed run-in heading. */
  text: string[];
}

export const CONTAGION_SOURCE = 'DMG 2024, ch. 3 "Magical Contagions"';

export const CONTAGION_REST =
  'If a creature infected with a magical contagion spends 3 days recuperating (engaging in no activities that would interrupt a Long Rest), the creature makes a DC 15 Constitution saving throw at the end of the recuperation period. On a successful save, the creature has Advantage on saving throws to fight off the magical contagion for the next 24 hours.';

export const DMG_CONTAGIONS: readonly DmgContagion[] = [
  {
    id: 'cackle-fever',
    name: 'Cackle Fever',
    text: [
      'Cheaply made potions and elixirs are sometimes tainted by Cackle Fever, which affects Humanoids only (gnomes are strangely immune). A creature suffers the following effects 1d4 days after infection:',
      'Fever. The creature gains 1 Exhaustion level, which lasts until the contagion ends on the creature.',
      'Uncontrollable Laughter. While the creature has the Exhaustion condition, the creature makes a DC 13 Constitution saving throw each time it takes damage other than Psychic damage. On a failed save, the creature takes 5 (1d10) Psychic damage and has the Incapacitated condition as it laughs uncontrollably. At the end of each of its turns, the creature repeats the save, ending the effect on itself on a success. After 1 minute, it succeeds automatically.',
      'Fighting the Contagion. At the end of each Long Rest, an infected creature makes a DC 13 Constitution saving throw. After the creature succeeds on three of these saves, the contagion ends on it, and the creature is immune to Cackle Fever for 1 year.',
      'Spreading the Contagion. Any Humanoid (other than a gnome) that starts its turn within a 10-foot Emanation originating from a creature infected with Cackle Fever must succeed on a DC 10 Constitution saving throw or also become infected with the contagion. On a successful save, the Humanoid can\'t catch the contagion from that particular infected creature for the next 24 hours.',
    ],
  },
  {
    id: 'sewer-plague',
    name: 'Sewer Plague',
    text: [
      'Fouled potions and alchemical waste can give rise to Sewer Plague, which incubates in sewers and refuse heaps and is sometimes transmitted by creatures that dwell in such areas, including otyughs and rats. Any Humanoid that is wounded by a creature that carries the contagion or that comes into contact with contaminated filth or offal must succeed on a DC 11 Constitution saving throw or become infected with Sewer Plague. A creature suffers the following effects 1d4 days after infection:',
      'Fatigue. The creature gains 1 Exhaustion level.',
      'Weakness. While the creature has any Exhaustion levels, it regains only half the normal number of Hit Points from spending Hit Point Dice.',
      "Restlessness. While the creature has any Exhaustion levels, finishing a Long Rest neither restores lost Hit Points nor reduces the creature's Exhaustion level.",
      "Fighting the Contagion. Daily at dawn, an infected creature makes a DC 11 Constitution saving throw. On a failed save, the creature gains 1 Exhaustion level as its fatigue worsens. On a successful save, the creature's Exhaustion level decreases by 1. If the creature's Exhaustion level is reduced to 0, the contagion ends on the creature.",
    ],
  },
  {
    id: 'sight-rot',
    name: 'Sight Rot',
    text: [
      'Any Beast or Humanoid that drinks water tainted by Sight Rot must succeed on a DC 15 Constitution saving throw or have the Blinded condition until the contagion ends.',
      'Fighting the Contagion. Magic such as a Heal or Lesser Restoration spell ends the contagion immediately. A character who is proficient with an Herbalism Kit can use it to create one dose of nonmagical ointment, which takes 1 hour. When applied to the eyes of a creature suffering from Sight Rot, the ointment suppresses the contagion on that creature for 24 hours. If the contagion is suppressed in this way for a total of 72 hours (requiring three doses and applications of the ointment), the contagion ends on the creature.',
      "Spreading the Contagion. Any Humanoid that makes skin contact with a creature infected with Sight Rot must succeed on a DC 15 Constitution saving throw or also become infected with the contagion. On a successful save, the Humanoid can't catch the contagion from that particular infected creature for the next 24 hours.",
    ],
  },
];

export interface DmgEnvironmentalEffect {
  id: string;
  name: string;
  /** "Planar" entries sit under the printed "Planar Effects" heading. */
  group: 'general' | 'planar';
  text: string[];
}

export const ENVIRONMENT_SOURCE = 'DMG 2024, ch. 3 "Environmental Effects"';

export const DMG_ENVIRONMENTAL_EFFECTS: readonly DmgEnvironmentalEffect[] = [
  { id: 'dead-magic-zone', name: 'Dead Magic Zone', group: 'general', text: ['A dead magic zone is an area where the fabric of magic is torn. The effect is the same as the Antimagic Field spell, except that it is permanent and typically covers an area no more than 300 feet in diameter.'] },
  { id: 'deep-water', name: 'Deep Water', group: 'general', text: ['Swimming through deep water (more than 100 feet deep) presents additional challenges because of the water\'s pressure and cold temperature. After each hour of swimming in deep water, a creature that lacks a Swim Speed must succeed on a DC 10 Constitution saving throw or gain 1 Exhaustion level.'] },
  { id: 'extreme-cold', name: 'Extreme Cold', group: 'general', text: ['When the temperature is 0 degrees Fahrenheit or lower, a creature exposed to the extreme cold must succeed on a DC 10 Constitution saving throw at the end of each hour or gain 1 Exhaustion level. Creatures that have Resistance or Immunity to Cold damage automatically succeed on the save.'] },
  { id: 'extreme-heat', name: 'Extreme Heat', group: 'general', text: ['When the temperature is 100 degrees Fahrenheit or higher, a creature exposed to the extreme heat and without access to drinkable water must succeed on a Constitution saving throw at the end of each hour or gain 1 Exhaustion level. The DC is 5 for the first hour and increases by 1 for each additional hour. Creatures wearing Medium or Heavy armor have Disadvantage on the save. Creatures that have Resistance or Immunity to Fire damage automatically succeed on the save.'] },
  { id: 'frigid-water', name: 'Frigid Water', group: 'general', text: ['A creature can be immersed in frigid water for a number of minutes equal to its Constitution score before suffering any ill effects. Each additional minute spent in frigid water requires the creature to succeed on a DC 10 Constitution saving throw or gain 1 Exhaustion level. Creatures with Resistance or Immunity to Cold damage automatically succeed on the save, as do creatures that are naturally adapted to living in ice-cold water.'] },
  { id: 'heavy-precipitation', name: 'Heavy Precipitation', group: 'general', text: ['Everything within an area of heavy rain or heavy snowfall is Lightly Obscured, and creatures in the area have Disadvantage on all Wisdom (Perception) checks. Heavy rain also extinguishes open flames.'] },
  {
    id: 'high-altitude',
    name: 'High Altitude',
    group: 'general',
    text: [
      'Traveling at altitudes of 10,000 feet or higher above sea level is taxing for most creatures because of the reduced amount of oxygen in the air. Each hour such a creature spends traveling at high altitude counts as 2 hours for the purpose of determining how long that creature can travel (see "Travel Pace" in chapter 2).',
      "Creatures can become acclimated to a high altitude by spending 30 days or more at this elevation. Creatures can't become acclimated to elevations above 20,000 feet unless they are native to such environments.",
    ],
  },
  { id: 'slippery-ice', name: 'Slippery Ice', group: 'general', text: ['Slippery ice is Difficult Terrain. A creature that moves onto slippery ice for the first time on a turn or starts its turn there must succeed on a DC 10 Dexterity saving throw or have the Prone condition.'] },
  {
    id: 'strong-wind',
    name: 'Strong Wind',
    group: 'general',
    text: [
      'Strong wind imposes Disadvantage on ranged attack rolls with weapons. It also extinguishes open flames and disperses fog. A flying creature in a strong wind must land at the end of its turn or fall.',
      'A strong wind in a desert can create a sandstorm that imposes Disadvantage on Wisdom (Perception) checks.',
    ],
  },
  { id: 'thin-ice', name: 'Thin Ice', group: 'general', text: ['Thin ice has a weight tolerance of 3d10 \u00d7 10 pounds per 10-foot-square area. Whenever the total weight on an area of thin ice exceeds its tolerance, the ice in that area breaks. All creatures on broken ice fall through. Below the ice is frigid water (see "Frigid Water" above).'] },
  {
    id: 'wild-magic-zone',
    name: 'Wild Magic Zone',
    group: 'general',
    text: [
      'A past magical disaster or uncontrolled surge of power in a particular place can cause the fabric of magic to unravel, creating a wild magic zone. In such an area, which is typically no more than 300 feet in diameter, magic behaves unpredictably.',
      "Whenever a creature expends a spell slot to cast a spell in a wild magic zone, roll 1d20. If you roll a 20 on the die, roll on the Wild Magic Surge table in the Player's Handbook to create a magical effect.",
    ],
  },
  { id: 'acheronian-bloodlust', name: 'Acheronian Bloodlust', group: 'planar', text: ['The plane of Acheron rewards a creature for harming other creatures by imbuing it with the strength to keep fighting. While in Acheron or a region under its influence, a creature gains Temporary Hit Points equal to half its Hit Point maximum whenever it reduces another creature to 0 Hit Points.'] },
  { id: 'arcadian-vitality', name: 'Arcadian Vitality', group: 'planar', text: ['On the plane of Arcadia and in regions where its influence is felt, creatures benefit from supernatural vitality, which grants them Immunity to the Frightened and Poisoned conditions.'] },
  { id: 'blessed-beneficence', name: 'Blessed Beneficence', group: 'planar', text: ['On the plane of Mount Celestia and in regions where its influence is felt, creatures are blessed by the pervasive beneficence of the plane. Creatures other than Fiends and Undead gain the benefit of the Bless spell as long as they remain in an area of blessed beneficence. In addition, such a creature that finishes a Long Rest in the area gains the benefit of a Lesser Restoration spell.'] },
  { id: 'gehennan-cruelty', name: 'Gehennan Cruelty', group: 'planar', text: ['On the plane of Gehenna and in regions where its influence is felt, creatures are driven to loathe helping one another. Whenever a creature subject to Gehennan cruelty casts a spell that restores Hit Points or removes a condition other than Invisible, the caster must succeed on a DC 10 Charisma saving throw, or the spell fails and is wasted.'] },
  { id: 'winds-of-pandemonium', name: 'Winds of Pandemonium', group: 'planar', text: ["The winds of Pandemonium are common in Pandemonium and regions where its influence is felt, including parts of the Underdark. A creature makes a DC 10 Wisdom saving throw after each hour spent among the howling winds. On a failed save, the creature gains 1 Exhaustion level. The winds can't increase a creature's Exhaustion level above 3. Finishing a Long Rest doesn't reduce a creature's Exhaustion level unless the creature can somehow escape the winds."] },
];

export const FEAR_SOURCE = 'DMG 2024, ch. 3 "Fear and Mental Stress"';

export const FEAR_EFFECTS_TEXT = [
  'Whenever the characters encounter something that is supernaturally frightful, use the Frightened condition as the baseline effect. Fear effects typically require a Wisdom saving throw, with a save DC based on how terrifying the situation is.',
  'Typically, a Frightened creature repeats the saving throw at the end of each of its turns, ending the effect on itself on a success.',
  'At your discretion, a Frightened creature might be subject to other effects as long as the Frightened condition lasts. Consider these examples:',
  'The Frightened creature must take the Dash action on each of its turns and uses its movement to get farther away from the source of its fear.',
  'Attack rolls against the Frightened creature have Advantage.',
  'The Frightened creature can do only one of the following on each of its turns: move, take an action, or take a Bonus Action.',
];

export const SAMPLE_FEAR_DCS = {
  caption: 'Sample Fear DCs',
  headers: ['Example', 'Save DC'],
  rows: [
    ['When the characters open a sarcophagus, a harmless yet terrifying apparition appears.', '10'],
    ["A character triggers a magical trap that creates an illusory manifestation of that character's worst fears, visible only to that character.", '15'],
    ['A portal to the Abyss opens, revealing a nightmarish realm of torment and slaughter.', '20'],
  ],
} as const;

export const MENTAL_STRESS_TEXT = [
  'When a character is subjected to an effect that causes intense mental stress, Psychic damage is the best way to emulate that effect.',
  'Mental stress can usually be resisted with a successful Wisdom save, but sometimes an Intelligence or Charisma save is more appropriate. On a successful save, a character might take half as much damage instead of no damage, at your discretion.',
];

export const SAMPLE_MENTAL_STRESS = {
  caption: 'Sample Mental Stress Effects',
  headers: ['Example', 'Save DC', 'Psychic Damage'],
  rows: [
    ["A character ingests a hallucinogenic substance that distorts the character's perception of reality.", '10', '1d6'],
    ["A character touches a fiendish idol that tears at the character's mind, threatening to shatter it.", '15', '3d6'],
    ["A magical trap flings a character into the Far Realm until the end of that character's next turn.", '20', '9d6'],
  ],
} as const;

export const PROLONGED_EFFECTS = [
  'Exposure to mental stress can cause prolonged effects. Consider the following possibilities.',
  'Short-Term Effects. The character has the Frightened, Incapacitated, or Stunned condition for 1d10 minutes. This condition might be accompanied by alarming behavior or hallucinations. These effects can be suppressed with the Calm Emotions spell or removed by the Lesser Restoration spell.',
  'Long-Term Effects. The character has Disadvantage on some or all ability checks for 1d10 \u00d7 10 hours, stemming from an unwillingness or inability to exert a particular set of abilities. The character might feel enervated and unable to exert much Strength, for example, or become so suspicious of others that Charisma checks are more difficult. These effects can be suppressed with the Calm Emotions spell or removed by the Lesser Restoration spell.',
  'Indefinite Effects. An indefinite effect is a long-term effect (see above) that lasts until removed by a Greater Restoration spell. It can be suppressed by a Calm Emotions spell.',
];
