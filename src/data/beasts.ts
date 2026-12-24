/**
 * Beast stat blocks a Druid can assume with Wild Shape (attack-entries audit, decision A5, group G8).
 *
 * Source: Monster Manual 2024, Appendix A: Animals (Docs/DnD 5e 2024 Monster Manual Alternate Cover.md; the
 * text scan is OCR-damaged, so EVERY number below was read from the rendered page image of the printed page
 * named in page, printed page = PDF page - 3). Only Beasts of the Beast type whose attacks fit one damage roll are
 * carried, up to Challenge Rating 6 (a Circle of the Moon Druid at level 18). Left out on purpose (see
 * .agents/tasks/attack-entries-audit/wild-shape-unreadable.md): Beasts whose hit deals two damage types, the Celestial and
 * Monstrosity stat blocks, Swarms, Seahorse (no attack) and Beasts above Challenge Rating 6.
 *
 * Wild Shape rules (PHB 2024 "Druid: Wild Shape", Docs/PlayersHandbook.md L3676-3698):
 *  - Known forms are Beast stat blocks with a maximum Challenge Rating that depends on Druid level (Beast Shapes table).
 *  - A form with a Fly Speed needs Druid level 8. The 2024 PHB sets no swimming limit.
 *  - Game statistics are replaced by the stat block (its attack bonus and damage are used as printed), but you keep
 *    your Hit Points, Intelligence, Wisdom, Charisma, class features and feats. So Str, Dex and Con are the only
 *    scores stored here; Hit Points are kept only to show what the book prints and are never used.
 *
 * `bonus` is the attack bonus as printed. Every printed bonus equals the Strength or Dexterity modifier plus the
 * Beast's Proficiency Bonus +2, and every printed damage bonus equals that same modifier (tested in
 * data/__tests__/beasts.test.ts).
 */

export interface BeastSpeeds {
  walk: number;
  fly?: number;
  swim?: number;
  climb?: number;
  burrow?: number;
}

export interface BeastAttack {
  /** Attack name as printed, e.g. 'Bite'. */
  name: string;
  /** Printed Melee Attack Roll bonus. */
  bonus: number;
  /** Reach in feet as printed. */
  reach: number;
  /** Damage dice as printed ('1d8'), or the fixed number ('1') when the book prints no dice. */
  dice: string;
  /** Printed flat damage bonus (0 when none). */
  flat: number;
  /** Printed average damage (the number before the dice). */
  average: number;
  /** Damage type as printed, e.g. 'Piercing'. */
  damageType: string;
  /** Printed riders that depend on the situation (Prone, Grappled, an extra die after a charge). Shown, never applied. */
  note?: string;
}

export interface BeastRecord {
  id: string;
  name: string;
  size: 'Tiny' | 'Small' | 'Medium' | 'Large' | 'Huge';
  /** Challenge Rating as printed ('0', '1/8', '1/4', '1/2', '1', '2', '4'). */
  cr: string;
  /** The same Challenge Rating as a number. */
  crValue: number;
  ac: number;
  /** Printed Hit Points (average and dice). Never used: Wild Shape keeps the Druid's own Hit Points. */
  hp: { average: number; dice: string };
  speeds: BeastSpeeds;
  str: number;
  dex: number;
  con: number;
  /** The Multiattack line as printed (short), when the stat block has one. */
  multiattack?: string;
  attacks: BeastAttack[];
  /** Printed traits and bonus actions worth knowing, as short text. */
  features?: string[];
  /** Monster Manual 2024 printed page (Appendix A: Animals). */
  page: number;
}

/** Shorthand for a one-hit melee attack. */
const hit = (
  name: string,
  bonus: number,
  dice: string,
  flat: number,
  average: number,
  damageType: string,
  note?: string,
  reach = 5,
): BeastAttack => ({ name, bonus, reach, dice, flat, average, damageType, ...(note ? { note } : {}) });

const PRONE_LARGE = 'If the target is a Large or smaller creature, it has the Prone condition.';
const PRONE_MEDIUM = 'If the target is a Medium or smaller creature, it has the Prone condition.';

export const BEASTS: readonly BeastRecord[] = [
  {
    id: 'baboon', name: 'Baboon', size: 'Small', cr: '0', crValue: 0, ac: 12, hp: { average: 3, dice: '1d6' },
    speeds: { walk: 30, climb: 30 }, str: 8, dex: 14, con: 11, page: 349,
    attacks: [hit('Bite', 1, '1d4', -1, 1, 'Piercing')],
    features: ['Pack Tactics: Advantage on an attack roll against a creature if an ally of the baboon is within 5 feet of it and not Incapacitated.'],
  },
  {
    id: 'badger', name: 'Badger', size: 'Tiny', cr: '0', crValue: 0, ac: 11, hp: { average: 5, dice: '1d4 + 3' },
    speeds: { walk: 20, burrow: 5 }, str: 10, dex: 11, con: 16, page: 349,
    attacks: [hit('Bite', 2, '1', 0, 1, 'Piercing')],
  },
  {
    id: 'bat', name: 'Bat', size: 'Tiny', cr: '0', crValue: 0, ac: 12, hp: { average: 1, dice: '1d4 - 1' },
    speeds: { walk: 5, fly: 30 }, str: 2, dex: 15, con: 8, page: 349,
    attacks: [hit('Bite', 4, '1', 0, 1, 'Piercing')],
  },
  {
    id: 'black-bear', name: 'Black Bear', size: 'Medium', cr: '1/2', crValue: 0.5, ac: 11, hp: { average: 19, dice: '3d8 + 6' },
    speeds: { walk: 30, climb: 30, swim: 30 }, str: 15, dex: 12, con: 14, page: 349,
    multiattack: 'Two Rend attacks.',
    attacks: [hit('Rend', 4, '1d6', 2, 5, 'Slashing')],
  },
  {
    id: 'blood-hawk', name: 'Blood Hawk', size: 'Small', cr: '1/8', crValue: 0.125, ac: 12, hp: { average: 7, dice: '2d6' },
    speeds: { walk: 10, fly: 60 }, str: 6, dex: 14, con: 10, page: 350,
    attacks: [hit('Beak', 4, '1d4', 2, 4, 'Piercing', 'Deals 6 (1d8 + 2) Piercing damage if the target is Bloodied.')],
    features: ['Pack Tactics: Advantage on an attack roll against a creature if an ally of the hawk is within 5 feet of it and not Incapacitated.'],
  },
  {
    id: 'boar', name: 'Boar', size: 'Medium', cr: '1/4', crValue: 0.25, ac: 11, hp: { average: 13, dice: '2d8 + 4' },
    speeds: { walk: 40 }, str: 13, dex: 11, con: 14, page: 350,
    attacks: [
      hit('Gore', 3, '1d6', 1, 4, 'Piercing',
        'If the target is a Medium or smaller creature and the boar moved 20+ feet straight toward it immediately before the hit, the target takes an extra 3 (1d6) Piercing damage and has the Prone condition.'),
    ],
    features: ['Bloodied Fury: While Bloodied, Advantage on attack rolls.'],
  },
  {
    id: 'brown-bear', name: 'Brown Bear', size: 'Large', cr: '1', crValue: 1, ac: 11, hp: { average: 22, dice: '3d10 + 6' },
    speeds: { walk: 40, climb: 30 }, str: 17, dex: 12, con: 15, page: 350,
    multiattack: 'One Bite attack and one Claw attack.',
    attacks: [hit('Bite', 5, '1d8', 3, 7, 'Piercing'), hit('Claw', 5, '1d4', 3, 5, 'Slashing', PRONE_LARGE)],
  },
  {
    id: 'camel', name: 'Camel', size: 'Large', cr: '1/8', crValue: 0.125, ac: 10, hp: { average: 17, dice: '2d10 + 6' },
    speeds: { walk: 50 }, str: 15, dex: 8, con: 17, page: 351,
    attacks: [hit('Bite', 4, '1d4', 2, 4, 'Bludgeoning')],
  },
  {
    id: 'cat', name: 'Cat', size: 'Tiny', cr: '0', crValue: 0, ac: 12, hp: { average: 2, dice: '1d4' },
    speeds: { walk: 40, climb: 40 }, str: 3, dex: 15, con: 10, page: 351,
    attacks: [hit('Scratch', 4, '1', 0, 1, 'Slashing')],
    features: ["Jumper: The cat's jump distance is determined using its Dexterity rather than its Strength."],
  },
  {
    id: 'crab', name: 'Crab', size: 'Tiny', cr: '0', crValue: 0, ac: 11, hp: { average: 3, dice: '1d4 + 1' },
    speeds: { walk: 20, swim: 20 }, str: 6, dex: 11, con: 12, page: 351,
    attacks: [hit('Claw', 2, '1', 0, 1, 'Bludgeoning')],
    features: ['Amphibious: Can breathe air and water.'],
  },
  {
    id: 'crocodile', name: 'Crocodile', size: 'Large', cr: '1/2', crValue: 0.5, ac: 12, hp: { average: 13, dice: '2d10 + 2' },
    speeds: { walk: 20, swim: 30 }, str: 15, dex: 10, con: 13, page: 352,
    attacks: [
      hit('Bite', 4, '1d8', 2, 6, 'Piercing',
        'If the target is a Medium or smaller creature, it has the Grappled condition (escape DC 12). While Grappled, the target has the Restrained condition.'),
    ],
    features: ['Hold Breath: Can hold its breath for 1 hour.'],
  },
  {
    id: 'deer', name: 'Deer', size: 'Medium', cr: '0', crValue: 0, ac: 13, hp: { average: 4, dice: '1d8' },
    speeds: { walk: 50 }, str: 11, dex: 16, con: 11, page: 352,
    attacks: [hit('Ram', 2, '1d4', 0, 2, 'Bludgeoning')],
    features: ["Agile: Doesn't provoke an Opportunity Attack when it moves out of an enemy's reach."],
  },
  {
    id: 'dire-wolf', name: 'Dire Wolf', size: 'Large', cr: '1', crValue: 1, ac: 14, hp: { average: 22, dice: '3d10 + 6' },
    speeds: { walk: 50 }, str: 17, dex: 15, con: 15, page: 352,
    attacks: [hit('Bite', 5, '1d10', 3, 8, 'Piercing', PRONE_LARGE)],
    features: ['Pack Tactics: Advantage on an attack roll against a creature if an ally of the wolf is within 5 feet of it and not Incapacitated.'],
  },
  {
    id: 'draft-horse', name: 'Draft Horse', size: 'Large', cr: '1/4', crValue: 0.25, ac: 10, hp: { average: 15, dice: '2d10 + 4' },
    speeds: { walk: 40 }, str: 18, dex: 10, con: 12, page: 352,
    attacks: [hit('Hooves', 6, '1d4', 4, 6, 'Bludgeoning')],
  },
  {
    id: 'eagle', name: 'Eagle', size: 'Small', cr: '0', crValue: 0, ac: 12, hp: { average: 4, dice: '1d6 + 1' },
    speeds: { walk: 10, fly: 60 }, str: 6, dex: 15, con: 12, page: 353,
    attacks: [hit('Talons', 4, '1d4', 2, 4, 'Slashing')],
  },
  {
    id: 'elk', name: 'Elk', size: 'Large', cr: '1/4', crValue: 0.25, ac: 10, hp: { average: 11, dice: '2d10' },
    speeds: { walk: 50 }, str: 16, dex: 10, con: 11, page: 353,
    attacks: [
      hit('Ram', 5, '1d6', 3, 6, 'Bludgeoning',
        'If the target is a Large or smaller creature and the elk moved 20+ feet straight toward it immediately before the hit, the target takes an extra 3 (1d6) Bludgeoning damage and has the Prone condition.'),
    ],
  },
  {
    id: 'owl', name: 'Owl', size: 'Tiny', cr: '0', crValue: 0, ac: 11, hp: { average: 1, dice: '1d4 - 1' },
    speeds: { walk: 5, fly: 60 }, str: 3, dex: 13, con: 8, page: 366,
    attacks: [hit('Talons', 3, '1', 0, 1, 'Slashing')],
    features: ["Flyby: Doesn't provoke an Opportunity Attack when it flies out of an enemy's reach."],
  },
  {
    id: 'panther', name: 'Panther', size: 'Medium', cr: '1/4', crValue: 0.25, ac: 13, hp: { average: 13, dice: '3d8' },
    speeds: { walk: 50, climb: 40 }, str: 14, dex: 16, con: 10, page: 366,
    attacks: [hit('Rend', 5, '1d6', 3, 6, 'Slashing')],
    features: ['Nimble Escape (Bonus Action): Takes the Disengage or Hide action.'],
  },
  {
    id: 'pony', name: 'Pony', size: 'Medium', cr: '1/8', crValue: 0.125, ac: 10, hp: { average: 11, dice: '2d8 + 2' },
    speeds: { walk: 40 }, str: 15, dex: 10, con: 13, page: 367,
    attacks: [hit('Hooves', 4, '1d4', 2, 4, 'Bludgeoning')],
  },
  {
    id: 'pteranodon', name: 'Pteranodon', size: 'Medium', cr: '1/4', crValue: 0.25, ac: 13, hp: { average: 13, dice: '3d8' },
    speeds: { walk: 10, fly: 60 }, str: 12, dex: 15, con: 10, page: 367,
    attacks: [hit('Bite', 4, '1d8', 2, 6, 'Piercing')],
    features: ["Flyby: Doesn't provoke an Opportunity Attack when it flies out of an enemy's reach."],
  },
  {
    id: 'rat', name: 'Rat', size: 'Tiny', cr: '0', crValue: 0, ac: 10, hp: { average: 1, dice: '1d4 - 1' },
    speeds: { walk: 20, climb: 20 }, str: 2, dex: 11, con: 9, page: 367,
    attacks: [hit('Bite', 2, '1', 0, 1, 'Piercing')],
    features: ["Agile: Doesn't provoke an Opportunity Attack when it moves out of an enemy's reach."],
  },
  {
    id: 'raven', name: 'Raven', size: 'Tiny', cr: '0', crValue: 0, ac: 12, hp: { average: 2, dice: '1d4' },
    speeds: { walk: 10, fly: 50 }, str: 2, dex: 14, con: 10, page: 368,
    attacks: [hit('Beak', 4, '1', 0, 1, 'Piercing')],
  },
  {
    id: 'reef-shark', name: 'Reef Shark', size: 'Medium', cr: '1/2', crValue: 0.5, ac: 12, hp: { average: 22, dice: '4d8 + 4' },
    speeds: { walk: 5, swim: 30 }, str: 14, dex: 15, con: 13, page: 368,
    attacks: [hit('Bite', 4, '2d4', 2, 7, 'Piercing')],
    features: [
      'Pack Tactics: Advantage on an attack roll against a creature if an ally of the shark is within 5 feet of it and not Incapacitated.',
      'Water Breathing: Can breathe only underwater.',
    ],
  },
  {
    id: 'riding-horse', name: 'Riding Horse', size: 'Large', cr: '1/4', crValue: 0.25, ac: 11, hp: { average: 13, dice: '2d10 + 2' },
    speeds: { walk: 60 }, str: 16, dex: 13, con: 12, page: 368,
    attacks: [hit('Hooves', 5, '1d8', 3, 7, 'Bludgeoning')],
  },
  {
    id: 'warhorse', name: 'Warhorse', size: 'Large', cr: '1/2', crValue: 0.5, ac: 11, hp: { average: 19, dice: '3d10 + 3' },
    speeds: { walk: 60 }, str: 18, dex: 12, con: 13, page: 373,
    attacks: [
      hit('Hooves', 6, '2d4', 4, 9, 'Bludgeoning',
        'If the target is a Large or smaller creature and the horse moved 20+ feet straight toward it immediately before the hit, the target takes an extra 5 (2d4) Bludgeoning damage and has the Prone condition.'),
    ],
  },
  {
    id: 'weasel', name: 'Weasel', size: 'Tiny', cr: '0', crValue: 0, ac: 13, hp: { average: 1, dice: '1d4 - 1' },
    speeds: { walk: 30, climb: 30 }, str: 3, dex: 16, con: 8, page: 373,
    attacks: [hit('Bite', 5, '1', 0, 1, 'Piercing')],
  },
  {
    id: 'wolf', name: 'Wolf', size: 'Medium', cr: '1/4', crValue: 0.25, ac: 12, hp: { average: 11, dice: '2d8 + 2' },
    speeds: { walk: 40 }, str: 14, dex: 15, con: 12, page: 373,
    attacks: [hit('Bite', 4, '1d6', 2, 5, 'Piercing', PRONE_MEDIUM)],
    features: ['Pack Tactics: Advantage on attack rolls against a creature if an ally of the wolf is within 5 feet of it and not Incapacitated.'],
  },
  {
    id: 'plesiosaurus', name: 'Plesiosaurus', size: 'Large', cr: '2', crValue: 2, ac: 13, hp: { average: 68, dice: '8d10 + 24' },
    speeds: { walk: 20, swim: 40 }, str: 18, dex: 15, con: 16, page: 366,
    attacks: [hit('Bite', 6, '2d6', 4, 11, 'Piercing', undefined, 10)],
    features: ['Hold Breath: Can hold its breath for 1 hour.'],
  },
  {
    id: 'polar-bear', name: 'Polar Bear', size: 'Large', cr: '2', crValue: 2, ac: 12, hp: { average: 42, dice: '5d10 + 15' },
    speeds: { walk: 40, swim: 40 }, str: 20, dex: 14, con: 16, page: 367,
    multiattack: 'Two Rend attacks.',
    attacks: [hit('Rend', 7, '1d8', 5, 9, 'Slashing')],
  },
  {
    id: 'rhinoceros', name: 'Rhinoceros', size: 'Large', cr: '2', crValue: 2, ac: 13, hp: { average: 45, dice: '6d10 + 12' },
    speeds: { walk: 40 }, str: 21, dex: 8, con: 15, page: 368,
    attacks: [
      hit('Gore', 7, '2d8', 5, 14, 'Piercing',
        'If the target is a Large or smaller creature and the rhinoceros moved 20+ feet straight toward it immediately before the hit, the target takes an extra 9 (2d8) Piercing damage and has the Prone condition.'),
    ],
  },
  {
    id: 'saber-toothed-tiger', name: 'Saber-Toothed Tiger', size: 'Large', cr: '2', crValue: 2, ac: 13, hp: { average: 52, dice: '7d10 + 14' },
    speeds: { walk: 40 }, str: 18, dex: 17, con: 15, page: 369,
    multiattack: 'Two Rend attacks.',
    attacks: [hit('Rend', 6, '2d6', 4, 11, 'Slashing')],
    features: [
      'Running Leap: With a 10-foot running start, can Long Jump up to 25 feet.',
      'Nimble Escape (Bonus Action): Takes the Disengage or Hide action.',
    ],
  },
  {
    id: 'archelon', name: 'Archelon', size: 'Huge', cr: '4', crValue: 4, ac: 17, hp: { average: 90, dice: '12d12 + 12' },
    speeds: { walk: 20, swim: 80 }, str: 18, dex: 16, con: 13, page: 349,
    multiattack: 'Two Bite attacks.',
    attacks: [hit('Bite', 6, '3d6', 4, 14, 'Piercing')],
    features: ['Amphibious: Can breathe air and water.'],
  },
  {
    id: 'elephant', name: 'Elephant', size: 'Huge', cr: '4', crValue: 4, ac: 12, hp: { average: 76, dice: '8d12 + 24' },
    speeds: { walk: 40 }, str: 22, dex: 9, con: 17, page: 353,
    multiattack: 'Two Gore attacks.',
    attacks: [
      hit('Gore', 8, '2d8', 6, 15, 'Piercing',
        'If the target is a Huge or smaller creature and the elephant moved 20+ feet straight toward it immediately before the hit, the target has the Prone condition.'),
    ],
    features: [
      'Trample (Bonus Action): Dexterity Saving Throw, DC 16, one creature within 5 feet that has the Prone condition. Failure: 17 (2d10 + 6) Bludgeoning damage. Success: Half damage.',
    ],
  },
  // Added in the final integration step (A5): every other Beast within a Druid's reach, read from the page image.
  // Left out on purpose: Beasts whose hit deals two damage types, the Celestial and Monstrosity stat blocks (not the
  // Beast type), Swarms (type Swarm), and Beasts above Challenge Rating 6 (see wild-shape-unreadable.md).
  {
    id: 'allosaurus', name: 'Allosaurus', size: 'Large', cr: '2', crValue: 2, ac: 13, hp: { average: 51, dice: '6d10 + 18' },
    speeds: { walk: 60 }, str: 19, dex: 13, con: 17, page: 348,
    attacks: [
      hit('Bite', 6, '2d10', 4, 15, 'Piercing'),
      hit('Claws', 6, '1d8', 4, 8, 'Slashing',
        'If the target is a Large or smaller creature and the allosaurus moved 30+ feet straight toward it immediately before the hit, the target has the Prone condition, and the allosaurus can make one Bite attack against it.'),
    ],
  },
  {
    id: 'ankylosaurus', name: 'Ankylosaurus', size: 'Huge', cr: '3', crValue: 3, ac: 15, hp: { average: 68, dice: '8d12 + 16' },
    speeds: { walk: 30 }, str: 19, dex: 11, con: 15, page: 348,
    multiattack: 'Two Tail attacks.',
    attacks: [hit('Tail', 6, '1d10', 4, 9, 'Bludgeoning', 'If the target is a Huge or smaller creature, it has the Prone condition.', 10)],
  },
  {
    id: 'ape', name: 'Ape', size: 'Medium', cr: '1/2', crValue: 0.5, ac: 12, hp: { average: 19, dice: '3d8 + 6' },
    speeds: { walk: 30, climb: 30 }, str: 16, dex: 14, con: 14, page: 348,
    multiattack: 'Two Fist attacks.',
    attacks: [hit('Fist', 5, '1d4', 3, 5, 'Bludgeoning')],
    features: ['Rock (Recharge 6): Ranged Attack Roll +5, range 25/50 feet. Hit: 10 (2d6 + 3) Bludgeoning damage.'],
  },
  {
    id: 'frog', name: 'Frog', size: 'Tiny', cr: '0', crValue: 0, ac: 11, hp: { average: 1, dice: '1d4 - 1' },
    speeds: { walk: 20, swim: 20 }, str: 1, dex: 13, con: 8, page: 354,
    attacks: [hit('Bite', 3, '1', 0, 1, 'Piercing')],
    features: ['Amphibious: Can breathe air and water.', 'Standing Leap: Long Jump up to 10 feet and High Jump up to 5 feet with or without a running start.'],
  },
  {
    id: 'giant-badger', name: 'Giant Badger', size: 'Medium', cr: '1/4', crValue: 0.25, ac: 13, hp: { average: 15, dice: '2d8 + 6' },
    speeds: { walk: 30, burrow: 10 }, str: 13, dex: 10, con: 17, page: 354,
    attacks: [hit('Bite', 3, '2d4', 1, 6, 'Piercing')],
  },
  {
    id: 'giant-bat', name: 'Giant Bat', size: 'Large', cr: '1/4', crValue: 0.25, ac: 13, hp: { average: 22, dice: '4d10' },
    speeds: { walk: 10, fly: 60 }, str: 15, dex: 16, con: 11, page: 355,
    attacks: [hit('Bite', 5, '1d6', 3, 6, 'Piercing')],
  },
  {
    id: 'giant-boar', name: 'Giant Boar', size: 'Large', cr: '2', crValue: 2, ac: 13, hp: { average: 42, dice: '5d10 + 15' },
    speeds: { walk: 40 }, str: 17, dex: 10, con: 16, page: 355,
    attacks: [
      hit('Gore', 5, '2d6', 3, 10, 'Piercing',
        'If the target is a Large or smaller creature and the boar moved 20+ feet straight toward it immediately before the hit, the target takes an extra 7 (2d6) Piercing damage and has the Prone condition.'),
    ],
    features: ['Bloodied Fury: While Bloodied, Advantage on melee attack rolls.'],
  },
  {
    id: 'giant-centipede', name: 'Giant Centipede', size: 'Small', cr: '1/4', crValue: 0.25, ac: 14, hp: { average: 9, dice: '2d6 + 2' },
    speeds: { walk: 30, climb: 30 }, str: 5, dex: 14, con: 12, page: 355,
    attacks: [hit('Bite', 4, '1d4', 2, 4, 'Piercing', "The target has the Poisoned condition until the start of the centipede's next turn.")],
  },
  {
    id: 'constrictor-snake', name: 'Constrictor Snake', size: 'Large', cr: '1/4', crValue: 0.25, ac: 13, hp: { average: 13, dice: '2d10 + 2' },
    speeds: { walk: 30, swim: 30 }, str: 15, dex: 14, con: 12, page: 351,
    attacks: [hit('Bite', 4, '1d8', 2, 6, 'Piercing')],
    features: [
      'Constrict: Strength Saving Throw, DC 12, one Medium or smaller creature the snake can see within 5 feet. Failure: 7 (3d4) Bludgeoning damage, and the target has the Grappled condition (escape DC 12).',
    ],
  },
  {
    id: 'giant-constrictor-snake', name: 'Giant Constrictor Snake', size: 'Huge', cr: '2', crValue: 2, ac: 12, hp: { average: 60, dice: '8d12 + 8' },
    speeds: { walk: 30, swim: 30 }, str: 19, dex: 14, con: 12, page: 355,
    multiattack: 'One Bite attack and uses Constrict.',
    attacks: [hit('Bite', 6, '2d6', 4, 11, 'Piercing', undefined, 10)],
    features: [
      'Constrict: Strength Saving Throw, DC 14, one Large or smaller creature the snake can see within 10 feet. Failure: 13 (2d8 + 4) Bludgeoning damage, and the target has the Grappled condition (escape DC 14).',
    ],
  },
  {
    id: 'giant-crab', name: 'Giant Crab', size: 'Medium', cr: '1/8', crValue: 0.125, ac: 15, hp: { average: 13, dice: '3d8' },
    speeds: { walk: 30, swim: 30 }, str: 13, dex: 13, con: 11, page: 356,
    attacks: [hit('Claw', 3, '1d6', 1, 4, 'Bludgeoning', 'If the target is a Medium or smaller creature, it has the Grappled condition (escape DC 11) from one of two claws.')],
    features: ['Amphibious: Can breathe air and water.'],
  },
  {
    id: 'giant-fire-beetle', name: 'Giant Fire Beetle', size: 'Small', cr: '0', crValue: 0, ac: 13, hp: { average: 4, dice: '1d6 + 1' },
    speeds: { walk: 30, climb: 30 }, str: 8, dex: 10, con: 12, page: 357,
    attacks: [hit('Bite', 1, '1', 0, 1, 'Fire')],
    features: ['Illumination: Sheds Bright Light in a 10-foot radius and Dim Light for an additional 10 feet.'],
  },
  {
    id: 'giant-frog', name: 'Giant Frog', size: 'Medium', cr: '1/4', crValue: 0.25, ac: 11, hp: { average: 18, dice: '4d8' },
    speeds: { walk: 30, swim: 30 }, str: 12, dex: 13, con: 10, page: 357,
    // The page prints +4 and 1d6 + 2 for a Strength and Dexterity modifier of +1; carried as printed (ambiguities.md).
    attacks: [hit('Bite', 4, '1d6', 2, 5, 'Piercing', 'If the target is a Medium or smaller creature, it has the Grappled condition (escape DC 11).')],
    features: [
      'Amphibious: Can breathe air and water.',
      'Standing Leap: Long Jump up to 20 feet and High Jump up to 10 feet with or without a running start.',
      'Swallow: Swallows a Small or smaller target it is grappling (Blinded, Restrained, Total Cover; 5 (2d4) Acid damage at the end of the frog\'s next turn).',
    ],
  },
  {
    id: 'giant-goat', name: 'Giant Goat', size: 'Large', cr: '1/2', crValue: 0.5, ac: 11, hp: { average: 19, dice: '3d10 + 3' },
    speeds: { walk: 40, climb: 30 }, str: 17, dex: 13, con: 12, page: 357,
    attacks: [
      hit('Ram', 5, '1d6', 3, 6, 'Bludgeoning',
        'If the target is a Large or smaller creature and the goat moved 20+ feet straight toward it immediately before the hit, the target takes an extra 5 (2d4) Bludgeoning damage and has the Prone condition.'),
    ],
  },
  {
    id: 'giant-hyena', name: 'Giant Hyena', size: 'Large', cr: '1', crValue: 1, ac: 12, hp: { average: 45, dice: '6d10 + 12' },
    speeds: { walk: 50 }, str: 16, dex: 14, con: 14, page: 357,
    attacks: [hit('Bite', 5, '2d6', 3, 10, 'Piercing')],
    features: ['Rampage (1/Day, Bonus Action): Immediately after dealing damage to a creature that was already Bloodied, move up to half its Speed and make one Bite attack.'],
  },
  {
    id: 'giant-lizard', name: 'Giant Lizard', size: 'Large', cr: '1/4', crValue: 0.25, ac: 12, hp: { average: 19, dice: '3d10 + 3' },
    speeds: { walk: 40, climb: 40 }, str: 15, dex: 12, con: 13, page: 358,
    attacks: [hit('Bite', 4, '1d8', 2, 6, 'Piercing')],
    features: ['Spider Climb: Can climb difficult surfaces, including along ceilings, without an ability check.'],
  },
  {
    id: 'giant-octopus', name: 'Giant Octopus', size: 'Large', cr: '1', crValue: 1, ac: 11, hp: { average: 45, dice: '7d10 + 7' },
    speeds: { walk: 10, swim: 60 }, str: 17, dex: 13, con: 13, page: 358,
    attacks: [
      hit('Tentacles', 5, '2d6', 3, 10, 'Bludgeoning',
        'If the target is a Medium or smaller creature, it has the Grappled condition (escape DC 13) from all eight tentacles. While Grappled, the target has the Restrained condition.', 10),
    ],
    features: ['Water Breathing: Can breathe only underwater; can hold its breath for 1 hour outside water.', 'Ink Cloud (Reaction, 1/Day): 10-foot Cube of ink, Heavily Obscured for 1 minute; moves up to its Swim Speed.'],
  },
  {
    id: 'giant-rat', name: 'Giant Rat', size: 'Small', cr: '1/8', crValue: 0.125, ac: 13, hp: { average: 7, dice: '2d6' },
    speeds: { walk: 30, climb: 30 }, str: 7, dex: 16, con: 11, page: 358,
    attacks: [hit('Bite', 5, '1d4', 3, 5, 'Piercing')],
    features: ['Pack Tactics: Advantage on an attack roll against a creature if an ally of the rat is within 5 feet of it and not Incapacitated.'],
  },
  {
    id: 'giant-seahorse', name: 'Giant Seahorse', size: 'Large', cr: '1/2', crValue: 0.5, ac: 14, hp: { average: 16, dice: '3d10' },
    speeds: { walk: 5, swim: 40 }, str: 15, dex: 12, con: 11, page: 359,
    attacks: [hit('Ram', 4, '2d6', 2, 9, 'Bludgeoning', 'Deals 11 (2d8 + 2) Bludgeoning damage if the seahorse moved 20+ feet straight toward the target immediately before the hit.')],
    features: ['Water Breathing: Can breathe only underwater.', 'Bubble Dash (Bonus Action): While underwater, moves up to half its Swim Speed without provoking Opportunity Attacks.'],
  },
  {
    id: 'giant-weasel', name: 'Giant Weasel', size: 'Medium', cr: '1/8', crValue: 0.125, ac: 13, hp: { average: 9, dice: '2d8' },
    speeds: { walk: 40, climb: 30 }, str: 11, dex: 17, con: 10, page: 361,
    attacks: [hit('Bite', 5, '1d4', 3, 5, 'Piercing')],
  },
  {
    id: 'goat', name: 'Goat', size: 'Medium', cr: '0', crValue: 0, ac: 10, hp: { average: 4, dice: '1d8' },
    speeds: { walk: 40, climb: 30 }, str: 11, dex: 10, con: 11, page: 362,
    attacks: [hit('Ram', 2, '1', 0, 1, 'Bludgeoning', 'Deals 2 (1d4) Bludgeoning damage if the goat moved 20+ feet straight toward the target immediately before the hit.')],
  },
  {
    id: 'hawk', name: 'Hawk', size: 'Tiny', cr: '0', crValue: 0, ac: 13, hp: { average: 1, dice: '1d4 - 1' },
    speeds: { walk: 10, fly: 60 }, str: 5, dex: 16, con: 8, page: 362,
    attacks: [hit('Talons', 5, '1', 0, 1, 'Slashing')],
  },
  {
    id: 'hippopotamus', name: 'Hippopotamus', size: 'Large', cr: '4', crValue: 4, ac: 14, hp: { average: 82, dice: '11d10 + 22' },
    speeds: { walk: 30, swim: 30 }, str: 21, dex: 7, con: 15, page: 362,
    multiattack: 'Two Bite attacks.',
    attacks: [hit('Bite', 7, '2d10', 5, 16, 'Piercing')],
    features: ['Hold Breath: Can hold its breath for 10 minutes.'],
  },
  {
    id: 'hunter-shark', name: 'Hunter Shark', size: 'Large', cr: '2', crValue: 2, ac: 12, hp: { average: 45, dice: '6d10 + 12' },
    speeds: { walk: 5, swim: 40 }, str: 18, dex: 14, con: 15, page: 363,
    attacks: [hit('Bite', 6, '3d6', 4, 14, 'Piercing', "Advantage on the attack roll if the target doesn't have all its Hit Points.")],
    features: ['Water Breathing: Can breathe only underwater.'],
  },
  {
    id: 'hyena', name: 'Hyena', size: 'Medium', cr: '0', crValue: 0, ac: 11, hp: { average: 5, dice: '1d8 + 1' },
    speeds: { walk: 50 }, str: 11, dex: 13, con: 12, page: 363,
    attacks: [hit('Bite', 2, '1d6', 0, 3, 'Piercing')],
    features: ['Pack Tactics: Advantage on an attack roll against a creature if an ally of the hyena is within 5 feet of it and not Incapacitated.'],
  },
  {
    id: 'jackal', name: 'Jackal', size: 'Small', cr: '0', crValue: 0, ac: 12, hp: { average: 3, dice: '1d6' },
    speeds: { walk: 40 }, str: 8, dex: 14, con: 11, page: 364,
    attacks: [hit('Bite', 1, '1d4', -1, 1, 'Piercing')],
  },
  {
    id: 'killer-whale', name: 'Killer Whale', size: 'Huge', cr: '3', crValue: 3, ac: 12, hp: { average: 90, dice: '12d12 + 12' },
    speeds: { walk: 5, swim: 60 }, str: 19, dex: 14, con: 13, page: 364,
    attacks: [hit('Bite', 6, '5d6', 4, 21, 'Piercing')],
    features: ['Hold Breath: Can hold its breath for 30 minutes.'],
  },
  {
    id: 'lion', name: 'Lion', size: 'Large', cr: '1', crValue: 1, ac: 12, hp: { average: 22, dice: '4d10' },
    speeds: { walk: 50 }, str: 17, dex: 15, con: 11, page: 364,
    multiattack: 'Two Rend attacks. It can replace one attack with a use of Roar.',
    attacks: [hit('Rend', 5, '1d8', 3, 7, 'Slashing')],
    features: [
      'Pack Tactics: Advantage on an attack roll against a creature if an ally of the lion is within 5 feet of it and not Incapacitated.',
      'Running Leap: With a 10-foot running start, can Long Jump up to 25 feet.',
      "Roar: Wisdom Saving Throw, DC 11, one creature within 15 feet. Failure: Frightened until the start of the lion's next turn.",
    ],
  },
  {
    id: 'lizard', name: 'Lizard', size: 'Tiny', cr: '0', crValue: 0, ac: 10, hp: { average: 2, dice: '1d4' },
    speeds: { walk: 20, climb: 20 }, str: 2, dex: 11, con: 10, page: 364,
    attacks: [hit('Bite', 2, '1', 0, 1, 'Piercing')],
    features: ['Spider Climb: Can climb difficult surfaces, including along ceilings, without an ability check.'],
  },
  {
    id: 'mastiff', name: 'Mastiff', size: 'Medium', cr: '1/8', crValue: 0.125, ac: 12, hp: { average: 5, dice: '1d8 + 1' },
    speeds: { walk: 40 }, str: 13, dex: 14, con: 12, page: 365,
    attacks: [hit('Bite', 3, '1d6', 1, 4, 'Piercing', 'If the target is a Medium or smaller creature, it has the Prone condition.')],
  },
  {
    id: 'mule', name: 'Mule', size: 'Medium', cr: '1/8', crValue: 0.125, ac: 10, hp: { average: 11, dice: '2d8 + 2' },
    speeds: { walk: 40 }, str: 14, dex: 10, con: 13, page: 365,
    attacks: [hit('Hooves', 4, '1d4', 2, 4, 'Bludgeoning')],
    features: ['Beast of Burden: Counts as one size larger for carrying capacity.'],
  },
  {
    id: 'octopus', name: 'Octopus', size: 'Small', cr: '0', crValue: 0, ac: 12, hp: { average: 3, dice: '1d6' },
    speeds: { walk: 5, swim: 30 }, str: 4, dex: 15, con: 11, page: 365,
    attacks: [hit('Tentacles', 4, '1', 0, 1, 'Bludgeoning')],
    features: [
      'Compression: Can move through a space as narrow as 1 inch without extra movement.',
      'Water Breathing: Can breathe only underwater.',
      'Ink Cloud (Reaction, 1/Day): 5-foot Cube of ink, Heavily Obscured for 1 minute; moves up to its Swim Speed.',
    ],
  },
  {
    id: 'piranha', name: 'Piranha', size: 'Tiny', cr: '0', crValue: 0, ac: 13, hp: { average: 1, dice: '1d4 - 1' },
    speeds: { walk: 5, swim: 40 }, str: 2, dex: 16, con: 9, page: 366,
    attacks: [hit('Bite', 5, '1', 0, 1, 'Piercing', "Advantage on the attack roll if the target doesn't have all its Hit Points.")],
    features: ['Water Breathing: Can breathe only underwater.'],
  },
  {
    id: 'tiger', name: 'Tiger', size: 'Large', cr: '1', crValue: 1, ac: 13, hp: { average: 30, dice: '4d10 + 8' },
    speeds: { walk: 40 }, str: 17, dex: 16, con: 14, page: 371,
    attacks: [hit('Rend', 5, '2d6', 3, 10, 'Slashing', PRONE_LARGE)],
    features: ['Nimble Escape (Bonus Action): Takes the Disengage or Hide action.'],
  },
  {
    id: 'vulture', name: 'Vulture', size: 'Medium', cr: '0', crValue: 0, ac: 10, hp: { average: 5, dice: '1d8 + 1' },
    speeds: { walk: 10, fly: 50 }, str: 7, dex: 10, con: 13, page: 372,
    attacks: [hit('Beak', 2, '1d4', 0, 2, 'Piercing')],
    features: ['Pack Tactics: Advantage on an attack roll against a creature if an ally of the vulture is within 5 feet of it and not Incapacitated.'],
  },
  // Challenge Rating 5 and 6 (reachable by a Circle of the Moon Druid at level 15 and 18). Proficiency Bonus +3.
  {
    id: 'giant-crocodile', name: 'Giant Crocodile', size: 'Huge', cr: '5', crValue: 5, ac: 14, hp: { average: 85, dice: '9d12 + 27' },
    speeds: { walk: 30, swim: 50 }, str: 21, dex: 9, con: 17, page: 356,
    multiattack: 'One Bite attack and one Tail attack.',
    attacks: [
      hit('Bite', 8, '3d10', 5, 21, 'Piercing',
        'If the target is a Large or smaller creature, it has the Grappled condition (escape DC 15). While Grappled, the target has the Restrained condition and cannot be targeted by the crocodile\'s Tail.'),
      hit('Tail', 8, '3d8', 5, 18, 'Bludgeoning', 'If the target is a Large or smaller creature, it has the Prone condition.', 10),
    ],
    features: ['Hold Breath: Can hold its breath for 1 hour.'],
  },
  {
    id: 'giant-shark', name: 'Giant Shark', size: 'Huge', cr: '5', crValue: 5, ac: 13, hp: { average: 92, dice: '8d12 + 40' },
    speeds: { walk: 5, swim: 60 }, str: 23, dex: 11, con: 21, page: 359,
    multiattack: 'Two Bite attacks.',
    attacks: [hit('Bite', 9, '3d10', 6, 22, 'Piercing', "Advantage on the attack roll if the target doesn't have all its Hit Points.")],
    features: ['Water Breathing: Can breathe only underwater.'],
  },
  {
    id: 'triceratops', name: 'Triceratops', size: 'Huge', cr: '5', crValue: 5, ac: 14, hp: { average: 114, dice: '12d12 + 36' },
    speeds: { walk: 50 }, str: 22, dex: 9, con: 17, page: 372,
    multiattack: 'Two Gore attacks.',
    attacks: [
      hit('Gore', 9, '2d12', 6, 19, 'Piercing',
        'If the target is Huge or smaller and the triceratops moved 20+ feet straight toward it immediately before the hit, the target takes an extra 9 (2d8) Piercing damage and has the Prone condition.'),
    ],
  },
  {
    id: 'giant-squid', name: 'Giant Squid', size: 'Huge', cr: '6', crValue: 6, ac: 12, hp: { average: 120, dice: '16d12 + 16' },
    speeds: { walk: 5, swim: 80 }, str: 23, dex: 14, con: 12, page: 360,
    multiattack: 'One Bite attack and one Tentacle attack.',
    attacks: [
      hit('Bite', 9, '4d10', 6, 28, 'Piercing'),
      hit('Tentacle', 9, '3d8', 6, 19, 'Bludgeoning',
        'If the target is a Huge or smaller creature, it has the Grappled condition (escape DC 16) from one of two tentacles, and the squid can pull the target up to 10 feet straight toward itself.', 15),
    ],
    features: ['Water Breathing: Can breathe only underwater.', 'Ink Cloud (Reaction, 1/Day): 15-foot Cube of ink, Heavily Obscured for 1 minute; moves up to its Swim Speed.'],
  },
  {
    id: 'mammoth', name: 'Mammoth', size: 'Huge', cr: '6', crValue: 6, ac: 13, hp: { average: 126, dice: '11d12 + 55' },
    speeds: { walk: 50 }, str: 24, dex: 9, con: 21, page: 365,
    multiattack: 'Two Gore attacks.',
    attacks: [
      hit('Gore', 10, '2d10', 7, 18, 'Piercing',
        'If the target is a Huge or smaller creature and the mammoth moved 20+ feet straight toward it immediately before the hit, the target has the Prone condition.', 10),
    ],
    features: ['Trample (Bonus Action): Dexterity Saving Throw, DC 18, one creature within 5 feet that has the Prone condition. Failure: 29 (4d10 + 7) Bludgeoning damage. Success: Half damage.'],
  },
];

export function getBeast(id: string | undefined): BeastRecord | undefined {
  return id === undefined ? undefined : BEASTS.find((b) => b.id === id);
}
