/**
 * Example hazards, DMG 2024 chapter 3 "DM's Toolbox", "Hazards" (printed pp.76-79). Text is condensed from the book;
 * every DC, damage and dimension is as printed. Scan-damaged scale tables were read from the page images.
 */
export type HazardSeverity = 'nuisance' | 'deadly';

export interface HazardBand {
  severity: HazardSeverity;
  /** Printed level range, e.g. "1-4". */
  levels: string;
}

export interface DmgHazard {
  id: string;
  name: string;
  bands: HazardBand[];
  /** The rules text, one paragraph per entry. */
  text: string[];
  /** "At Higher Levels" table, when the book prints one. */
  scale?: { caption: string; headers: string[]; rows: string[][] };
  /** "At Higher Levels" prose, when the book prints no table. */
  scaleText?: string;
}

export const HAZARD_SOURCE = "DMG 2024, ch. 3 \"Hazards\"";

export const DMG_HAZARDS: readonly DmgHazard[] = [
  {
    id: 'brown-mold',
    name: 'Brown Mold',
    bands: [
      { severity: 'deadly', levels: '5-10' },
      { severity: 'nuisance', levels: '11-16' },
    ],
    text: [
      'One patch of brown mold covers a 10-foot square, and the temperature within 30 feet of it is always frigid.',
      'When a creature enters a space within 5 feet of the mold for the first time on a turn or starts its turn there, the creature makes a DC 12 Constitution saving throw, taking 22 (4d10) Cold damage on a failed save or half as much damage on a successful one.',
      'Brown mold has Immunity to Fire damage, and any source of fire brought within 5 feet of it causes the mold to instantly expand across a surface and toward the fire, creating a new patch that covers a 10-foot square. A patch of brown mold exposed to an effect that deals any amount of Cold damage is destroyed instantly.',
    ],
  },
  {
    id: 'fireball-fungus',
    name: 'Fireball Fungus',
    bands: [{ severity: 'deadly', levels: '5-10' }],
    text: [
      'A fireball fungus is a Small, inanimate mushroom. Its luminous, orange cap sheds Bright Light in a 15-foot radius and Dim Light for an additional 15 feet.',
      'A fireball fungus has AC 10, HP 6, and Immunity to Psychic damage. When it drops to 0 Hit Points, the fungus explodes as if a Fireball spell (save DC 15) had been centered on it.',
    ],
    scaleText:
      'The explosion of a fireball fungus causes other fireball fungi in the area of effect to explode as well. Scale the hazard by adding one additional fungus at levels 11-16 or three additional fungi at levels 17-20.',
  },
  {
    id: 'green-slime',
    name: 'Green Slime',
    bands: [{ severity: 'nuisance', levels: '1-4' }],
    text: [
      'One patch of green slime covers a 5-foot square. Green slime has Blindsight with a range of 30 feet, and it drops from walls and ceilings when it detects movement below itself. A creature aware of the slime\'s presence can avoid being struck by it with a successful DC 10 Dexterity saving throw.',
      'A creature that comes in contact with green slime takes 5 (1d10) Acid damage. The creature takes the damage again at the start of each of its turns until the slime is scraped off (requiring an action) or destroyed. Against wood or metal, green slime deals 11 (2d10) Acid damage each round, and any nonmagical wood or metal item used to scrape off the green slime is destroyed.',
      'Direct sunlight or any amount of Cold, Fire, or Radiant damage destroys a patch of green slime.',
    ],
  },
  {
    id: 'inferno',
    name: 'Inferno',
    bands: [
      { severity: 'deadly', levels: '5-10' },
      { severity: 'nuisance', levels: '11-16' },
    ],
    text: [
      'An inferno consists of at least four contiguous 10-foot Cubes of fire. Each of the inferno\'s 10-foot Cubes can be doused with 10 gallons of water. Exposure to a strong wind for 1 minute causes the inferno to grow, adding 1d4 new 10-foot Cubes to its volume. An inferno deprived of fuel burns itself out after 1d10 minutes.',
      'An inferno damages any vegetation or object that isn\'t being worn or carried that it touches, dealing 22 (4d10) Fire damage immediately and again at the end of each minute. Any creature that enters the inferno for the first time on a turn or starts its turn there takes 22 (4d10) Fire damage and is burning.',
    ],
  },
  {
    id: 'poisonous-gas',
    name: 'Poisonous Gas',
    bands: [{ severity: 'nuisance', levels: '1-4' }],
    text: [
      'The gas fills as much space as it can, up to a maximum of ten 10-foot Cubes. The transparent gas carries a foul odor. The gas is continuously or periodically replenished by some natural or magical source, though a strong wind disperses the gas for 1 minute.',
      'Any creature that enters poisonous gas for the first time on a turn or starts its turn there makes a DC 12 Constitution saving throw, taking 5 (1d10) Poison damage on a failed save or half as much damage on a successful one. Creatures in the gas also have Disadvantage on Death Saving Throws.',
    ],
    scale: {
      caption: 'Poisonous gas at higher levels',
      headers: ['Levels', 'Poison Damage', 'Save DC'],
      rows: [
        ['5-10', '11 (2d10)', '14'],
        ['11-16', '22 (4d10)', '16'],
        ['17-20', '55 (10d10)', '18'],
      ],
    },
  },
  {
    id: 'quicksand-pit',
    name: 'Quicksand Pit',
    bands: [{ severity: 'nuisance', levels: '1-4' }],
    text: [
      'A quicksand pit is 10 feet deep and covers the ground in a 10-foot square. A creature that enters the area sinks 1d4 + 1 feet into the quicksand and has the Restrained condition. At the start of each of the creature\'s turns, it sinks another 1d4 feet. As long as the creature isn\'t completely submerged in quicksand, it can take an action to try to escape, doing so with a successful Strength (Athletics) check (DC 10 plus the number of feet the creature has sunk into the quicksand). A creature that is completely submerged in quicksand has Total Cover and the Blinded condition and risks suffocation.',
      'A creature can pull another creature within its reach out of a quicksand pit by taking an action and succeeding on a Strength (Athletics) check (DC 5 plus the number of feet the creature has sunk into the quicksand).',
    ],
    scale: {
      caption: 'Quicksand pit at higher levels',
      headers: ['Levels', 'Pit Depth', 'Sinking Rate'],
      rows: [
        ['5-10', '15 feet', '1d6 feet'],
        ['11-16', '20 feet', '1d8 feet'],
        ['17-20', '30 feet', '1d10 feet'],
      ],
    },
  },
  {
    id: 'razorvine',
    name: 'Razorvine',
    bands: [{ severity: 'nuisance', levels: '1-4' }],
    text: [
      'A 10-foot-high, 10-foot-wide, 5-foot-thick wall or hedge of razorvine has AC 11; HP 25; and Immunity to Bludgeoning, Piercing, and Psychic damage.',
      'When a creature comes into contact with razorvine for the first time on a turn, the creature must succeed on a DC 10 Dexterity saving throw or take 5 (1d10) Slashing damage from the bladelike thorns.',
    ],
  },
  {
    id: 'river-styx',
    name: 'River Styx',
    bands: [{ severity: 'nuisance', levels: '11-16' }],
    text: [
      'Unless immune to the river\'s effects, a creature that drinks from the Styx, enters the river, or starts its turn in the river makes a DC 20 Intelligence saving throw. On a failed save, the creature takes 19 (3d12) Psychic damage and can\'t cast spells or take the Magic action for 30 days. An affected creature can drink from the Styx and swim in its waters without suffering any additional effects.',
      'The effect can be ended only by the Greater Restoration, Heal, or Wish spell. If the effect isn\'t ended after 30 days, the effect becomes permanent, and the creature loses all its memories. At that point, nothing short of a Wish spell or divine intervention can undo the effect.',
      'Water taken from the River Styx loses its potency after 24 hours, becoming a harmless, foul-tasting liquid.',
    ],
  },
  {
    id: 'rockslide',
    name: 'Rockslide',
    bands: [{ severity: 'deadly', levels: '1-4' }],
    text: [
      'When a rockslide occurs, every creature in its path makes a DC 15 Dexterity saving throw. On a failed save, a creature takes 11 (2d10) Bludgeoning damage, has the Prone condition, and moves with the rockslide. On a successful save, a creature takes half as much damage only.',
      'When the rockslide stops, its space becomes Difficult Terrain, and all Prone creatures in its space are buried under rocks and debris. A creature buried in this way has the Restrained condition and has Total Cover. As an action, a creature can try to crawl out from under the rock pile. If the creature succeeds on a DC 15 Strength (Athletics) check, it is no longer Restrained; instead, it has the Prone condition and is atop the rock pile. If the check fails, the creature remains buried and gains 1 Exhaustion level.',
      'A creature that has neither the Incapacitated nor the Restrained condition can spend 1 minute freeing another creature buried by the rockslide.',
    ],
    scaleText: 'Increase the Bludgeoning damage: 22 (4d10) at levels 5-10, 55 (10d10) at levels 11-16, and 99 (18d10) at levels 17-20.',
  },
  {
    id: 'vicious-vine',
    name: 'Vicious Vine',
    bands: [{ severity: 'nuisance', levels: '1-4' }],
    text: [
      'Each vicious vine has AC 11; HP 16; and Immunity to Bludgeoning, Piercing, and Psychic damage. When a creature enters a space within 5 feet of the vine for the first time on a turn or starts its turn there, the vine tries to coil around that creature. The target must succeed on a DC 12 Dexterity saving throw or have the Grappled condition (escape DC 12). While Grappled in this way, the target takes 5 (1d10) Necrotic damage from the vine\'s life-draining thorns at the start of each of the target\'s turns. The vine can grapple only one creature at a time.',
      'As an Influence action, a character under the effect of a Speak with Plants spell or similar magic can try to persuade the vine to release its victim, doing so with a successful DC 10 Charisma (Persuasion) check. A creature released by the vine in this way won\'t be attacked by that vine again for the next 24 hours.',
    ],
    scale: {
      caption: 'Vicious vine at higher levels',
      headers: ['Levels', 'Necrotic Damage', 'Save/Escape DC'],
      rows: [
        ['5-10', '11 (2d10)', '14'],
        ['11-16', '22 (4d10)', '16'],
        ['17-20', '55 (10d10)', '18'],
      ],
    },
  },
  {
    id: 'webs',
    name: 'Webs',
    bands: [{ severity: 'nuisance', levels: '1-4' }],
    text: [
      'Web-filled areas are Difficult Terrain. A creature that enters a web-filled area for the first time on a turn or starts its turn there must succeed on a DC 12 Dexterity saving throw or have the Restrained condition. As an action, a creature Restrained by the webs can try to escape from them, doing so with a successful DC 12 Strength (Athletics) or Dexterity (Acrobatics) check.',
      'Each 10-foot Cube of webs has AC 10; HP 15; Vulnerability to Fire damage; and Immunity to Piercing, Poison, and Psychic damage.',
    ],
  },
  {
    id: 'yellow-mold',
    name: 'Yellow Mold',
    bands: [
      { severity: 'deadly', levels: '1-4' },
      { severity: 'nuisance', levels: '5-10' },
    ],
    text: [
      'One patch covers a 5-foot square. If touched, the mold ejects a cloud of spores that fills a 10-foot Cube. Any creature in that area must succeed on a DC 15 Constitution saving throw or take 11 (2d10) Poison damage and have the Poisoned condition for 1 minute. While Poisoned in this way, the creature takes 5 (1d10) Poison damage at the start of each of its turns. The creature repeats the save at the end of each of its turns, ending the effect on itself on a success.',
      'Direct sunlight or any amount of Fire damage destroys a patch of yellow mold.',
    ],
  },
];
