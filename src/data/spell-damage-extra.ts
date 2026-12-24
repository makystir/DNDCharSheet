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

export interface ExtraSpellDamage {
  /** The dice and the fixed amount of one hit (one projectile for a projectile spell). */
  dice: string;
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
};
