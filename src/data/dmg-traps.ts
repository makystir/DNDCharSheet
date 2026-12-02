/**
 * Example traps, DMG 2024 chapter 3 "DM's Toolbox", "Traps" (printed pp.100-103). Every DC, damage and dimension is as
 * printed; the scan-damaged scale tables were read from the page images.
 */
import type { HazardBand } from './dmg-hazards';

export interface DmgTrap {
  id: string;
  name: string;
  bands: HazardBand[];
  trigger: string;
  duration: string;
  text: string[];
  /** Detect and Disarm and the other labelled parts, in book order. */
  parts: { heading: string; text: string }[];
  scale?: { caption: string; headers: string[]; rows: string[][] };
  scaleText?: string;
}

export const TRAP_SOURCE = 'DMG 2024, ch. 3 "Traps"';

export const DMG_TRAPS: readonly DmgTrap[] = [
  {
    id: 'collapsing-roof',
    name: 'Collapsing Roof',
    bands: [{ severity: 'deadly', levels: '1-4' }],
    trigger: 'A creature crosses a trip wire',
    duration: 'Instantaneous',
    text: [
      'This trap uses a trip wire to collapse an unstable section of ceiling. The trip wire is 3 inches off the ground and stretches between two weak supports that topple when the trip wire is pulled.',
      'The first creature that crosses the trip wire causes the supports to topple and the unstable section of ceiling to collapse. Each creature beneath the unstable section of ceiling must succeed on a DC 13 Dexterity saving throw, taking 11 (2d10) Bludgeoning damage on a failed save or half as much damage on a successful one. Rubble from the collapse turns the trapped area into Difficult Terrain.',
    ],
    parts: [
      {
        heading: 'Detect and Disarm',
        text: 'As a Search action, a creature can examine the trapped area and make a DC 11 Wisdom (Perception) check, detecting the trip wire and the unstable section of ceiling on a successful check. Once detected, the trip wire can be easily cut or avoided (no ability check required).',
      },
    ],
    scale: {
      caption: 'Collapsing roof at higher levels',
      headers: ['Levels', 'Bludgeoning Damage', 'Save DC'],
      rows: [
        ['5-10', '22 (4d10)', '15'],
        ['11-16', '55 (10d10)', '17'],
        ['17-20', '99 (18d10)', '19'],
      ],
    },
  },
  {
    id: 'falling-net',
    name: 'Falling Net',
    bands: [{ severity: 'nuisance', levels: '1-4' }],
    trigger: 'A creature crosses a trip wire',
    duration: 'Instantaneous',
    text: [
      'A falling net trap uses a trip wire to release a weighted, 10-foot-square Net suspended from the ceiling. The trip wire is 3 inches off the ground and stretches between two columns or trees.',
      'The first creature that crosses the trip wire causes the Net to fall on it. The target must succeed on a DC 10 Dexterity saving throw or have the Restrained condition until it escapes. The target succeeds automatically if it\'s Huge or larger. A creature can take an action to make a DC 10 Strength (Athletics) check, freeing itself or another creature within its reach from the Net on a successful check.',
    ],
    parts: [
      {
        heading: 'Detect and Disarm',
        text: 'As a Search action, a creature can examine the trapped area and make a DC 11 Wisdom (Perception) check, detecting the trip wire and the suspended Net on a successful check. Once detected, the trip wire can be easily cut or avoided (no ability check required).',
      },
      { heading: 'Destroy the Net', text: 'Reducing the Net to 0 Hit Points frees any creature trapped in it (see the Player\'s Handbook for the Net\'s statistics).' },
      {
        heading: 'Set the Trap',
        text: 'A creature that has Thieves\' Tools and all the trap\'s components (including a Net) can try to set a falling net trap, doing so with a successful DC 13 Dexterity (Sleight of Hand) check. Each attempt to set this trap takes 10 minutes.',
      },
    ],
    scaleText:
      'Increase the weight of the Net, which increases the save DC and the DC of the Strength (Athletics) check: DC 12 at levels 5-10, DC 14 at levels 11-16, or DC 16 at levels 17-20.',
  },
  {
    id: 'fire-casting-statue',
    name: 'Fire-Casting Statue',
    bands: [{ severity: 'deadly', levels: '1-4' }],
    trigger: 'A creature moves onto a pressure plate',
    duration: 'Instantaneous, and the trap resets at the start of the next turn',
    text: [
      'When a creature moves onto this trap\'s pressure plate for the first time on a turn or starts its turn there, a nearby statue exhales a 15-foot Cone of magical flame. The statue can look like anything, such as a dragon or a wizard. Each creature in the Cone must succeed on a DC 15 Dexterity saving throw, taking 11 (2d10) Fire damage on a failed save or half as much damage on a successful one.',
    ],
    parts: [
      {
        heading: 'Detect and Disarm',
        text: 'A Detect Magic spell reveals an aura of Evocation magic around the statue. As a Search action, a creature within 5 feet of the statue can examine it and make a DC 10 Wisdom (Perception) check, detecting a tiny glyph on the statue on a successful check. Once the glyph is found, a character can take a Study action to examine it and make a DC 15 Intelligence (Arcana) check, ascertaining that the glyph means "fire" on a successful check. As an action, a character can use a sharp tool to deface the glyph, which disarms the trap.',
      },
      {
        heading: 'Pressure plate',
        text: 'As a Search action, a creature can examine the section of floor that forms the pressure plate and make a DC 15 Wisdom (Perception) check, detecting the pressure plate on a successful check. Wedging an Iron Spike or similar object under the pressure plate prevents the trap from triggering.',
      },
    ],
    scale: {
      caption: 'Fire-casting statue at higher levels',
      headers: ['Levels', 'Fire Damage', 'Area of Effect'],
      rows: [
        ['5-10', '22 (4d10)', '30-foot Cone'],
        ['11-16', '55 (10d10)', '60-foot Cone'],
        ['17-20', '99 (18d10)', '120-foot Cone'],
      ],
    },
  },
  {
    id: 'hidden-pit',
    name: 'Hidden Pit',
    bands: [{ severity: 'nuisance', levels: '1-4' }],
    trigger: 'A creature moves onto the pit\'s lid',
    duration: 'Instantaneous',
    text: [
      'This 10-foot-deep pit has a hinged lid constructed from material identical to the surrounding floor. When a creature moves onto the lid, it swings open like a trapdoor, causing the creature to fall into the pit. The lid remains open thereafter.',
      'A creature that falls into the pit takes 3 (1d6) Bludgeoning damage from the fall.',
    ],
    parts: [
      {
        heading: 'Detect and Disarm',
        text: 'As a Study action, a creature can examine the section of floor that forms the pit\'s lid and make a DC 15 Intelligence (Investigation) check, detecting the pit on a successful check. Once the pit is detected, an Iron Spike or a similar object can be wedged between the pit\'s lid and the surrounding floor to prevent the lid from opening, thereby making it safe to cross. The cover can also be held shut using Arcane Lock or similar magic.',
      },
      {
        heading: 'Escape',
        text: 'A creature needs a Climb Speed, climbing gear, or magic such as Spider Climb to scale the pit\'s smooth walls. You can make the pit easier to escape by adding cracks in the walls big enough to serve as handholds and footholds.',
      },
    ],
    scale: {
      caption: 'Hidden pit at higher levels',
      headers: ['Levels', 'Pit Depth', 'Bludgeoning Damage'],
      rows: [
        ['5-10', '30 feet', '10 (3d6)'],
        ['11-16', '60 feet', '21 (6d6)'],
        ['17-20', '120 feet', '42 (12d6)'],
      ],
    },
  },
  {
    id: 'poisoned-darts',
    name: 'Poisoned Darts',
    bands: [{ severity: 'deadly', levels: '1-4' }],
    trigger: 'A creature moves onto a pressure plate',
    duration: 'Instantaneous, and the trap resets at the start of the next turn if it has activated fewer than three times',
    text: [
      'When a creature moves onto this trap\'s pressure plate for the first time on a turn, poisoned darts shoot from tubes embedded in the surrounding walls. The holes that house these tubes are obscured by dust and cobwebs or skillfully hidden amid bas-reliefs, murals, or frescoes.',
      'Each creature in the darts\' path must succeed on a DC 13 Dexterity saving throw or be struck by 1d3 darts, taking 3 (1d6) Poison damage per dart.',
    ],
    parts: [
      {
        heading: 'Detect and Disarm',
        text: 'As a Search action, a creature can examine the walls and make a DC 15 Wisdom (Perception) check, detecting the holes on a successful check. Plugging all the holes with wax, cloth, or detritus prevents the darts from firing.',
      },
      {
        heading: 'Pressure plate',
        text: 'As a Search action, a creature can examine the section of floor that forms the pressure plate and make a DC 15 Wisdom (Perception) check, detecting the pressure plate on a successful check. Wedging an Iron Spike or a similar object under the pressure plate prevents the trap from triggering.',
      },
    ],
    scaleText: "Increase each dart's Poison damage: 7 (2d6) at levels 5-10, 14 (4d6) at levels 11-16, or 24 (7d6) at levels 17-20.",
  },
  {
    id: 'poisoned-needle',
    name: 'Poisoned Needle',
    bands: [{ severity: 'nuisance', levels: '1-4' }],
    trigger: 'A creature opens the trap\'s lock improperly or fails to disarm the trap',
    duration: 'Instantaneous',
    text: [
      'A poisoned needle is hidden in a lock. When a creature opens the lock with any object other than the proper key, the needle springs out and stabs the creature. The creature makes a DC 11 Constitution saving throw. On a failed save, the creature takes 5 (1d10) Poison damage and has the Poisoned condition for 1 hour. On a successful save, the creature takes half as much damage only.',
    ],
    parts: [
      {
        heading: 'Detect and Disarm',
        text: 'As a Search action, a creature can examine the trapped lock and make a DC 15 Wisdom (Perception) check, detecting the needle on a successful check. Once the trap is detected, a character can take an action to try to disarm the trap, doing so with a successful DC 15 Dexterity (Sleight of Hand) check. On a failed check, the creature triggers the trap.',
      },
      { heading: 'Avoid', text: 'The trap doesn\'t trigger if the lock is opened using a Knock spell or similar magic.' },
    ],
    scale: {
      caption: 'Poisoned needle at higher levels',
      headers: ['Levels', 'Poison Damage', 'Save DC'],
      rows: [
        ['5-10', '11 (2d10)', '13'],
        ['11-16', '22 (4d10)', '15'],
        ['17-20', '55 (10d10)', '17'],
      ],
    },
  },
  {
    id: 'rolling-stone',
    name: 'Rolling Stone',
    bands: [
      { severity: 'deadly', levels: '11-16' },
      { severity: 'nuisance', levels: '17-20' },
    ],
    trigger: 'A creature moves onto a pressure plate',
    duration: 'Until the stone stops rolling',
    text: [
      'When a creature moves onto a hidden pressure plate, a 5-foot-radius orb of solid stone is released from a secret compartment and begins to roll. The stone and all creatures nearby roll Initiative; the stone gets a +8 bonus on its Initiative roll.',
      'On its turn, the stone moves 60 feet in one direction, changing course if redirected by an obstacle. The stone can move through creatures\' spaces, and creatures can move through the stone\'s space, treating it as Difficult Terrain. Whenever the stone enters a creature\'s space for the first time on a turn or a creature enters the stone\'s space while the stone is rolling, that creature must succeed on a DC 15 Dexterity saving throw or take 55 (10d10) Bludgeoning damage and have the Prone condition.',
      'The stone stops when it hits a wall or similar barrier. It can\'t go around corners, but creative dungeon builders incorporate curving turns into nearby passages that allow the stone to keep moving.',
    ],
    parts: [
      {
        heading: 'Detect and Disarm',
        text: 'As a Study action, a creature can examine the section of floor that forms the pressure plate and make a DC 15 Intelligence (Investigation) check, deducing the pressure plate\'s function on a successful check. Wedging an Iron Spike or a similar object under the pressure plate prevents the trap from triggering.',
      },
      { heading: 'Destroy the Stone', text: 'The stone is a Large object that has AC 17, HP 100, a Damage Threshold of 10, and Immunity to Poison and Psychic damage.' },
      {
        heading: 'Slow the Stone',
        text: 'As an action, a creature can try to slow down the stone with a DC 20 Strength (Athletics) check. If the check is successful, the distance the stone moves on its turn is reduced by 15 feet. If that distance drops to 0, it stops moving and is no longer a threat.',
      },
    ],
  },
  {
    id: 'spiked-pit',
    name: 'Spiked Pit',
    bands: [{ severity: 'deadly', levels: '1-4' }],
    trigger: 'A creature moves onto the pit\'s lid',
    duration: 'Instantaneous',
    text: [
      'A 10-foot-deep pit has a hinged lid constructed from material identical to the surrounding floor. When a creature moves onto the lid, it swings open like a trapdoor, causing the creature to fall into the pit, which has sharpened wooden or metal spikes at the bottom. The lid remains open thereafter.',
      'A creature that falls into the pit lands at the bottom and takes 3 (1d6) Bludgeoning damage from the fall plus 9 (2d8) Piercing damage from the spikes.',
    ],
    parts: [
      {
        heading: 'Detect and Disarm',
        text: 'As a Study action, a creature can examine the section of floor that forms the pit\'s lid and make a DC 15 Intelligence (Investigation) check, detecting the pit on a successful check. Once the hidden pit is detected, an Iron Spike or a similar object can be wedged between the pit\'s lid and the surrounding floor to prevent the lid from opening, thereby making it safe to cross. The cover can also be held shut using an Arcane Lock spell or similar magic.',
      },
      {
        heading: 'Escape',
        text: 'A creature needs a Climb Speed, climbing gear, or magic such as a Spider Climb spell to scale the pit\'s smooth walls. You can make the pit easier to escape by adding cracks in the walls big enough to serve as handholds and footholds.',
      },
    ],
    scale: {
      caption: 'Spiked pit at higher levels',
      headers: ['Levels', 'Pit Depth', 'Damage'],
      rows: [
        ['5-10', '30 feet', '10 (3d6) Bludgeoning plus 13 (3d8) Piercing'],
        ['11-16', '60 feet', '21 (6d6) Bludgeoning plus 36 (8d8) Piercing'],
        ['17-20', '120 feet', '42 (12d6) Bludgeoning plus 57 (13d8) Piercing'],
      ],
    },
  },
];

/** "Building a Trap" table (DMG 2024, ch. 3 "Building Your Own Traps"): reference only, nothing is generated from it. */
export const BUILDING_A_TRAP = {
  caption: 'Building a Trap (DMG 2024, "Building Your Own Traps")',
  headers: ['Levels', 'Nuisance: Attack Bonus', 'Nuisance: Save DC', 'Nuisance: Damage', 'Deadly: Attack Bonus', 'Deadly: Save DC', 'Deadly: Damage'],
  rows: [
    ['1-4', '+4', '10-12', '5 (1d10)', '+8', '13-15', '11 (2d10)'],
    ['5-10', '+4', '12-14', '11 (2d10)', '+8', '15-17', '22 (4d10)'],
    ['11-16', '+4', '14-16', '22 (4d10)', '+8', '17-19', '55 (10d10)'],
    ['17-20', '+4', '16-18', '55 (10d10)', '+8', '19-21', '99 (18d10)'],
  ],
} as const;
