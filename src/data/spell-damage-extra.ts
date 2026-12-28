/**
 * Damage data for the spells the generated src/data/spell-damage.ts cannot hold (they sit in its
 * SPELL_DAMAGE_UNPARSED list): spells that make several beams, darts or rays, and spells where the player
 * picks the damage type or the damage die. Hand written from the PHB 2024 spell text (Docs/PlayersHandbook.md
 * and the verbatim `effect` prose in src/data/spells.ts). Nothing here is guessed; each entry cites its spell.
 */
import type { DamageType } from './damage-types';

export interface ExtraProjectiles {
  /** What one projectile is called ('beam', 'dart' or 'ray'). */
  noun: 'beam' | 'dart' | 'ray';
  /** How many there are with no scaling (a cantrip, or a spell cast with a slot of its own level). */
  base: number;
  /** Cantrip upgrade: one more at each of these character levels. */
  cantripLevels?: number[];
  /** Spell slot: one more for each slot level above the spell's level. */
  perSlotLevelAbove?: boolean;
  /** True when each projectile needs its own attack roll (Eldritch Blast, Scorching Ray). */
  separateAttackRolls: boolean;
}

export interface ExtraVariant {
  id: string;
  label: string;
  /** One die, e.g. '1d12'; the cantrip upgrade adds one more of the same die per step. */
  dice: string;
}

export interface ExtraExplode {
  /** A die showing this many faces lets the caster roll another (Sorcerous Burst: an 8 on a d8). */
  face: number;
}

/** A second damage roll of the same spell (Flame Strike's Radiant half, Lightning Arrow's burst). */
export interface ExtraMoreHit {
  /** Names the roll, e.g. 'Creatures within 10 feet'. */
  label: string;
  dice: string;
  /** 'same' uses the type of the first roll (the one the player picked from 	ypeChoices). */
  type: DamageType | 'same';
  upcast?: { perSlotLevel: string; fromLevel: number };
  /** True when the damage comes later (a later turn, or another trigger), so it is listed and not rolled with the cast. */
  later?: boolean;
}
/** The die a spell uses from a level on, replacing the base dice (slot level for a spell, character level for a cantrip). */
export interface ExtraTier {
  fromLevel: number;
  dice: string;
}
export interface ExtraSpellDamage {
  /** The dice and the fixed amount of one hit (one projectile for a projectile spell). */
  dice: string;
  /** Names the first roll when the spell has more than one (see moreHits). */
  label?: string;
  /** Further damage rolls of the same spell. Each has its own dice, type and slot scaling. */
  moreHits?: ExtraMoreHit[];
  /** Dice that replace dice from a slot or character level on (Elemental Weapon, Shillelagh). */
  tiers?: ExtraTier[];
  /** True when the spell adds your spellcasting ability modifier to the first roll. */
  abilityMod?: boolean;
  /** How the spell delivers the damage, in plain words: the attack roll or saving throw and what a success does. */
  how?: string;
  flat?: number;
  /** The damage type; absent when `typeChoices` lists the types the player picks from. */
  type?: DamageType;
  typeChoices?: DamageType[];
  /** Alternative dice the player picks between (Toll the Dead); the first is the default. */
  variants?: ExtraVariant[];
  projectiles?: ExtraProjectiles;
  upcast?: { perSlotLevel: string; fromLevel: number };
  cantripScaling?: { atLevels: number[]; dicePerStep: string };
  explode?: ExtraExplode;
  /** Short reminder shown with the roll for the parts the roller does not apply. */
  note?: string;
  cite: string;
}


/**
 * Conjure Elemental (PHB 2024, level 5): the printed upcast line says only "The damage increases by 2d8 for each
 * spell slot level above 5" and does not say which of its two amounts (8d8 on the first failed save, 4d8 on each
 * repeat save) grows. The owner decided on 'both' (an interpretation of the book). To read it as the first amount
 * only, change this one constant to 'first'; the data, the roll, the 'Later:' text and the tests all follow it.
 */
export const CONJURE_ELEMENTAL_UPCAST_APPLIES_TO: 'both' | 'first' = 'both';
const CONJURE_ELEMENTAL_UPCAST = { perSlotLevel: '2d8', fromLevel: 6 };
export const CONJURE_ELEMENTAL_NOTE =
  'The book says the damage increases by 2d8 per slot level above 5 and does not say which amount; the app applies it to both.';
export const CONJURE_ELEMENTAL_NOTE_FIRST_ONLY =
  'The book says the damage increases by 2d8 per slot level above 5 and does not say which amount; the app applies it to the first amount only.';
export const SPELL_DAMAGE_EXTRA: Record<string, ExtraSpellDamage> = {
  // PHB 2024 "Spell Descriptions": Eldritch Blast (L12805-12813). 1d10 Force per beam; two beams at level 5,
  // three at level 11, four at level 17; a separate attack roll for each beam.
  'eldritch-blast': {
    dice: '1d10',
    type: 'Force',
    projectiles: { noun: 'beam', base: 1, cantripLevels: [5, 11, 17], separateAttackRolls: true },
    cite: 'PHB 2024 "Spell Descriptions": Eldritch Blast',
  },
  // Magic Missile: three darts, each 1d4 + 1 Force; one more dart per slot level above 1.
  'magic-missile': {
    dice: '1d4',
    flat: 1,
    type: 'Force',
    projectiles: { noun: 'dart', base: 3, perSlotLevelAbove: true, separateAttackRolls: false },
    cite: 'PHB 2024 "Spell Descriptions": Magic Missile',
  },
  // Scorching Ray: three rays, a ranged spell attack for each, 2d6 Fire on a hit; one more ray per slot level above 2.
  'scorching-ray': {
    dice: '2d6',
    type: 'Fire',
    projectiles: { noun: 'ray', base: 3, perSlotLevelAbove: true, separateAttackRolls: true },
    cite: 'PHB 2024 "Spell Descriptions": Scorching Ray',
  },
  // Toll the Dead: 1d8 Necrotic, or 1d12 if the target is missing any Hit Points; one more die at levels 5, 11, 17.
  'toll-the-dead': {
    dice: '1d8',
    type: 'Necrotic',
    variants: [
      { id: 'unhurt', label: 'Target is not missing Hit Points (d8)', dice: '1d8' },
      { id: 'hurt', label: 'Target is missing Hit Points (d12)', dice: '1d12' },
    ],
    cantripScaling: { atLevels: [5, 11, 17], dicePerStep: '1d8' },
    cite: 'PHB 2024 "Spell Descriptions": Toll the Dead',
  },
  // Chromatic Orb: 3d8 of a chosen type (Acid, Cold, Fire, Lightning, Poison or Thunder); +1d8 per slot level above 1.
  'chromatic-orb': {
    dice: '3d8',
    typeChoices: ['Acid', 'Cold', 'Fire', 'Lightning', 'Poison', 'Thunder'],
    upcast: { perSlotLevel: '1d8', fromLevel: 2 },
    note: 'If two or more of the d8s show the same number, the orb leaps to another target (new attack roll and new damage roll).',
    cite: 'PHB 2024 "Spell Descriptions": Chromatic Orb',
  },
  // Sorcerous Burst: 1d8 of a chosen type; an 8 on a d8 lets you roll another d8 and add it, up to your
  // spellcasting ability modifier extra dice; +1d8 at levels 5, 11, 17.
  'sorcerous-burst': {
    dice: '1d8',
    typeChoices: ['Acid', 'Cold', 'Fire', 'Lightning', 'Poison', 'Psychic', 'Thunder'],
    cantripScaling: { atLevels: [5, 11, 17], dicePerStep: '1d8' },
    explode: { face: 8 },
    cite: 'PHB 2024 "Spell Descriptions": Sorcerous Burst',
  },
  // ---- Spells that were listed as text only (follow-up program, group G3). Every number is from the verbatim
  // effect prose in src/data/spells.ts (PHB 2024 "Spell Descriptions"). ----
  // Spiritual Weapon: melee spell attack, Force damage equal to 1d8 + spellcasting modifier; +1d8 per slot level above 2.
  'spiritual-weapon': {
    dice: '1d8',
    type: 'Force',
    abilityMod: true,
    upcast: { perSlotLevel: '1d8', fromLevel: 3 },
    how: 'Melee spell attack. You repeat it as a Bonus Action on your later turns.',
    cite: 'PHB 2024 "Spell Descriptions": Spiritual Weapon',
  },
  // Flame Blade: melee spell attack, 3d6 Fire + spellcasting modifier; +1d6 per slot level above 2.
  'flame-blade': {
    dice: '3d6',
    type: 'Fire',
    abilityMod: true,
    upcast: { perSlotLevel: '1d6', fromLevel: 3 },
    how: 'Melee spell attack with the blade, as a Magic action each turn.',
    cite: 'PHB 2024 "Spell Descriptions": Flame Blade',
  },
  // Witch Bolt: ranged spell attack, 2d12 Lightning; 1d12 each later turn with no attack roll; the first damage gains 1d12 per slot level above 1.
  'witch-bolt': {
    dice: '2d12',
    type: 'Lightning',
    label: 'First hit',
    upcast: { perSlotLevel: '1d12', fromLevel: 2 },
    moreHits: [{ label: 'Each later turn (Bonus Action, no attack roll)', dice: '1d12', type: 'Lightning', later: true }],
    how: 'Ranged spell attack for the first hit. The later damage needs no attack roll.',
    cite: 'PHB 2024 "Spell Descriptions": Witch Bolt',
  },
  // Dragon's Breath: the target's breath is a Dexterity save, 3d6 of the chosen type, half on a success; +1d6 per slot level above 2.
  'dragon-s-breath': {
    dice: '3d6',
    typeChoices: ['Acid', 'Cold', 'Fire', 'Lightning', 'Poison'],
    upcast: { perSlotLevel: '1d6', fromLevel: 3 },
    how: 'The target breathes a 15-foot Cone as a Magic action. Dexterity saving throw; half damage on a success.',
    cite: 'PHB 2024 "Spell Descriptions": Dragon\'s Breath',
  },
  // Lightning Arrow: 4d8 on a hit (half on a miss), then 2d8 to creatures within 10 feet on a Dexterity save; both +1d8 per slot level above 3.
  'lightning-arrow': {
    dice: '4d8',
    type: 'Lightning',
    label: 'Target',
    upcast: { perSlotLevel: '1d8', fromLevel: 4 },
    moreHits: [
      {
        label: 'Creatures within 10 feet',
        dice: '2d8',
        type: 'Lightning',
        upcast: { perSlotLevel: '1d8', fromLevel: 4 },
      },
    ],
    how: 'The target takes the full damage if your attack hits and half if it misses. Other creatures within 10 feet make a Dexterity saving throw; half damage on a success.',
    cite: 'PHB 2024 "Spell Descriptions": Lightning Arrow',
  },
  // Spirit Guardians: Wisdom save, 3d8 Radiant (good or neutral) or Necrotic (evil), half on a success; +1d8 per slot level above 3.
  'spirit-guardians': {
    dice: '3d8',
    typeChoices: ['Radiant', 'Necrotic'],
    upcast: { perSlotLevel: '1d8', fromLevel: 4 },
    how: 'Wisdom saving throw; half damage on a success. A creature makes this save once per turn. Radiant if you are good or neutral, Necrotic if you are evil.',
    cite: 'PHB 2024 "Spell Descriptions": Spirit Guardians',
  },
  // Flame Strike: Dexterity save, 5d6 Fire and 5d6 Radiant, half on a success; both +1d6 per slot level above 5.
  'flame-strike': {
    dice: '5d6',
    type: 'Fire',
    upcast: { perSlotLevel: '1d6', fromLevel: 6 },
    moreHits: [{ label: 'Radiant', dice: '5d6', type: 'Radiant', upcast: { perSlotLevel: '1d6', fromLevel: 6 } }],
    how: 'Dexterity saving throw; half of both damage amounts on a success.',
    cite: 'PHB 2024 "Spell Descriptions": Flame Strike',
  },
  // Jallarzi's Storm of Radiance: Constitution save, 2d10 Radiant and 2d10 Thunder, half on a success; both +1d10 per slot level above 5.
  'jallarzi-s-storm-of-radiance': {
    dice: '2d10',
    type: 'Radiant',
    upcast: { perSlotLevel: '1d10', fromLevel: 6 },
    moreHits: [{ label: 'Thunder', dice: '2d10', type: 'Thunder', upcast: { perSlotLevel: '1d10', fromLevel: 6 } }],
    how: 'Constitution saving throw; half of both damage amounts on a success. A creature also saves when it first enters the area on a turn or ends its turn there, once per turn.',
    cite: 'PHB 2024 "Spell Descriptions": Jallarzi\'s Storm of Radiance',
  },
  // Melf's Acid Arrow: ranged spell attack, 4d4 Acid, then 2d4 Acid at the end of the target's next turn; half the first on a miss; both +1d4 per slot level above 2.
  'melf-s-acid-arrow': {
    dice: '4d4',
    type: 'Acid',
    label: 'First hit',
    upcast: { perSlotLevel: '1d4', fromLevel: 3 },
    moreHits: [
      {
        label: 'End of its next turn',
        dice: '2d4',
        type: 'Acid',
        upcast: { perSlotLevel: '1d4', fromLevel: 3 },
        later: true,
      },
    ],
    how: 'Ranged spell attack. On a miss the target takes half of the first damage only.',
    cite: 'PHB 2024 "Spell Descriptions": Melf\'s Acid Arrow',
  },
  // Vitriolic Sphere: Dexterity save, 10d4 Acid, plus 5d4 Acid at the end of the target's next turn; half the first on a success;
  // only the initial damage gains 2d4 per slot level above 4.
  'vitriolic-sphere': {
    dice: '10d4',
    type: 'Acid',
    label: 'First damage',
    upcast: { perSlotLevel: '2d4', fromLevel: 5 },
    moreHits: [{ label: 'End of its next turn (failed save only)', dice: '5d4', type: 'Acid', later: true }],
    how: 'Dexterity saving throw. On a failed save the creature takes the first damage and the later damage; on a success it takes half of the first damage only.',
    cite: 'PHB 2024 "Spell Descriptions": Vitriolic Sphere',
  },
  // Conjure Fey: melee spell attack by the spirit, 3d12 Psychic + spellcasting modifier; +2d12 per slot level above 6.
  'conjure-fey': {
    dice: '3d12',
    type: 'Psychic',
    abilityMod: true,
    upcast: { perSlotLevel: '2d12', fromLevel: 7 },
    how: 'Melee spell attack. You repeat it as a Bonus Action on your later turns. A hit also leaves the target Frightened until the start of your next turn.',
    cite: 'PHB 2024 "Spell Descriptions": Conjure Fey',
  },
  // Conjure Celestial: Searing Light is a Dexterity save, 6d12 Radiant, half on a success; +1d12 per slot level above 7 (healing is separate).
  'conjure-celestial': {
    dice: '6d12',
    type: 'Radiant',
    label: 'Searing Light',
    upcast: { perSlotLevel: '1d12', fromLevel: 8 },
    how: 'Searing Light: Dexterity saving throw; half damage on a success. Healing Light heals 4d12 + your spellcasting modifier instead, plus 1d12 per slot level above 7. That healing is not rolled here.',
    cite: 'PHB 2024 "Spell Descriptions": Conjure Celestial',
  },
  // Conjure Minor Elementals: extra 2d8 damage to an attack that hits a creature in the Emanation (type chosen per attack); +2d8 per slot level above 4.
  'conjure-minor-elementals': {
    dice: '2d8',
    typeChoices: ['Acid', 'Cold', 'Fire', 'Lightning'],
    upcast: { perSlotLevel: '2d8', fromLevel: 5 },
    how: 'Extra damage added to one of your attacks when it hits a creature in the Emanation. It has no attack roll or saving throw of its own.',
    cite: 'PHB 2024 "Spell Descriptions": Conjure Minor Elementals',
  },
  // Conjure Elemental: Dexterity save. 8d8 on a failed save (the target is also Restrained); the Restrained target repeats the save at the
  // start of each of its turns and takes 4d8 on a failure. The type is the spirit's element: air Lightning, earth Thunder, fire Fire, water Cold.
  // The upcast (2d8 per slot level above 5) applies as CONJURE_ELEMENTAL_UPCAST_APPLIES_TO says (see the note above it).
  'conjure-elemental': {
    dice: '8d8',
    typeChoices: ['Lightning', 'Thunder', 'Fire', 'Cold'],
    label: 'First failed save',
    upcast: CONJURE_ELEMENTAL_UPCAST,
    moreHits: [
      {
        label: 'Each repeat failed save, at the start of the Restrained target\'s turn',
        dice: '4d8',
        type: 'same',
        ...(CONJURE_ELEMENTAL_UPCAST_APPLIES_TO === 'both' ? { upcast: CONJURE_ELEMENTAL_UPCAST } : {}),
        later: true,
      },
    ],
    how: 'Dexterity saving throw against your spell save DC (no damage on a success). The element sets the type: air Lightning, earth Thunder, fire Fire, water Cold.',
    note: CONJURE_ELEMENTAL_UPCAST_APPLIES_TO === 'both' ? CONJURE_ELEMENTAL_NOTE : CONJURE_ELEMENTAL_NOTE_FIRST_ONLY,
    cite: 'PHB 2024 "Spell Descriptions": Conjure Elemental',
  },  // Delayed Blast Fireball: Dexterity save, base 12d6 Fire (half on a success); base +1d6 per slot level above 7; grows 1d6 each time your turn ends.
  'delayed-blast-fireball': {
    dice: '12d6',
    type: 'Fire',
    upcast: { perSlotLevel: '1d6', fromLevel: 8 },
    how: 'Dexterity saving throw; half damage on a success.',
    note: 'This is the base damage. Add 1d6 each time your turn ends before the bead explodes.',
    cite: 'PHB 2024 "Spell Descriptions": Delayed Blast Fireball',
  },
  // Wall of Ice: Dexterity save, 10d6 Cold when it appears (half on a success), and 5d6 Cold (Constitution save, half) for a creature
  // passing through the frigid air; the first gains 2d6 and the second 1d6 per slot level above 6.
  'wall-of-ice': {
    dice: '10d6',
    type: 'Cold',
    label: 'When the wall appears',
    upcast: { perSlotLevel: '2d6', fromLevel: 7 },
    moreHits: [
      {
        label: 'Moving through the frigid air (first time on a turn)',
        dice: '5d6',
        type: 'Cold',
        upcast: { perSlotLevel: '1d6', fromLevel: 7 },
        later: true,
      },
    ],
    how: 'When the wall appears: Dexterity saving throw, half on a success. Frigid air: Constitution saving throw, half on a success.',
    cite: 'PHB 2024 "Spell Descriptions": Wall of Ice',
  },
  // Wall of Thorns: Dexterity save, 7d8 Piercing when it appears and 7d8 Slashing for a creature that enters or ends its turn in it
  // (half on a success); both +1d8 per slot level above 6.
  'wall-of-thorns': {
    dice: '7d8',
    type: 'Piercing',
    label: 'When the wall appears',
    upcast: { perSlotLevel: '1d8', fromLevel: 7 },
    moreHits: [
      {
        label: 'Entering or ending a turn in the wall (once per turn)',
        dice: '7d8',
        type: 'Slashing',
        upcast: { perSlotLevel: '1d8', fromLevel: 7 },
        later: true,
      },
    ],
    how: 'Dexterity saving throw each time; half damage on a success.',
    cite: 'PHB 2024 "Spell Descriptions": Wall of Thorns',
  },
  // Elemental Weapon: extra 1d4 of the chosen type on a hit; 2d4 with a level 5-6 slot; 3d4 with a level 7+ slot.
  'elemental-weapon': {
    dice: '1d4',
    typeChoices: ['Acid', 'Cold', 'Fire', 'Lightning', 'Thunder'],
    tiers: [
      { fromLevel: 5, dice: '2d4' },
      { fromLevel: 7, dice: '3d4' },
    ],
    how: 'Extra damage added to each hit with the weapon. It has no attack roll or saving throw of its own.',
    cite: 'PHB 2024 "Spell Descriptions": Elemental Weapon',
  },
  // Shillelagh: the weapon's damage die becomes d8 (d10 at level 5, d12 at 11, 2d6 at 17); spellcasting modifier instead of Strength;
  // Force or the weapon's normal type (a Club or Quarterstaff deals Bludgeoning).
  'shillelagh': {
    dice: '1d8',
    typeChoices: ['Force', 'Bludgeoning'],
    abilityMod: true,
    tiers: [
      { fromLevel: 5, dice: '1d10' },
      { fromLevel: 11, dice: '1d12' },
      { fromLevel: 17, dice: '2d6' },
    ],
    how: 'Melee weapon attack with the club or quarterstaff, using your spellcasting ability for the attack and damage.',
    cite: 'PHB 2024 "Spell Descriptions": Shillelagh',
  },
  // Glyph of Warding (explosive rune only): Dexterity save, 5d8 of the chosen type, half on a success; +1d8 per slot level above 3.
  'glyph-of-warding': {
    dice: '5d8',
    typeChoices: ['Acid', 'Cold', 'Fire', 'Lightning', 'Thunder'],
    upcast: { perSlotLevel: '1d8', fromLevel: 4 },
    how: 'Explosive rune only. Dexterity saving throw; half damage on a success. A spell glyph stores a spell instead.',
    cite: 'PHB 2024 "Spell Descriptions": Glyph of Warding',
  },
};