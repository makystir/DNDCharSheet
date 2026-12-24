/**
 * Soulknife Psychic Blades as attack rows.
 *
 * RULES (PHB 2024 Rogue, Soulknife, Level 3 "Psychic Blades", L6139-6151):
 *  - Whenever you take the Attack action or make an Opportunity Attack, you can manifest a Psychic Blade in your
 *    free hand and make the attack with it. Weapon Category: Simple Melee. Damage on a Hit: 1d6 Psychic plus the
 *    ability modifier used for the attack roll. Properties: Finesse, Thrown (range 60/120 feet). Mastery: Vex
 *    (usable without counting against the number of properties you can use with Weapon Mastery).
 *  - After you attack with the blade on your turn, you can make a melee or ranged attack with a second blade as a
 *    Bonus Action if your other hand is free. The damage die of that attack is 1d4 instead of 1d6.
 *
 * Attack roll = ability modifier (Strength or Dexterity, Finesse: the player's choice, default the higher) +
 * Proficiency Bonus when proficient ("Attack Roll Abilities", L436-453). The book calls the blade a Simple weapon but
 * does not say it grants proficiency, so proficiency comes from the character's class weapon proficiencies like any
 * Simple weapon (a Rogue as the first class has it, a Rogue gained by multiclassing does not).
 */
import type { Character } from '../types/character';
import type { WeaponData } from '../data/weapons';
import { proficiencyBonus } from './abilities';
import { allClasses, entrySubclass, weaponProficiencyRules } from './classes';
import { effectiveAbilityScores } from './feats';
import {
  attackBonusBreakdown,
  classProficientWithWeapon,
  weaponDamage,
  type AttackBonus,
  type WeaponDamage,
} from './attacks';

export type PsychicBladeId = 'psychic-blade' | 'psychic-blade-bonus';

export interface PsychicBladeProfile {
  id: PsychicBladeId;
  /** Row name. */
  name: string;
  /** The weapon the blade is, for property chips and the Vex mastery. */
  weapon: WeaponData;
  proficient: boolean;
  attack: AttackBonus;
  damage: WeaponDamage;
  /** Short line saying when the blade can be made. */
  timing: string;
}

/** The Psychic Blade as a weapon (PHB 2024 Soulknife, L6139-6147). Damage type is Psychic (see `damageType`). */
function bladeWeapon(die: '1d6' | '1d4'): WeaponData {
  return {
    id: 'psychic-blade',
    name: 'Psychic Blade',
    category: 'simple',
    range: 'melee',
    damageDice: die,
    damageType: 'piercing', // placeholder: the damage is Psychic, set on the profile
    properties: ['finesse', 'thrown'],
    normalRange: 60,
    longRange: 120,
    mastery: 'vex',
    weightLb: 0,
    costGp: 0,
    source: 'PHB 2024 "Soulknife: Psychic Blades"',
  };
}

/** Whether the character is a Soulknife of level 3 or more (the feature is a level 3 subclass feature). */
export function isSoulknife(character: Character): boolean {
  return allClasses(character).some((c) => c.id === 'rogue' && c.level >= 3 && entrySubclass(c)?.id === 'soulknife');
}

/**
 * The two Psychic Blade rows for a Soulknife, or [] for anyone else. `abilityChoice` is the Finesse choice
 * (Strength or Dexterity); by default the higher modifier is used.
 */
export function psychicBladeProfiles(character: Character, abilityChoice?: 'str' | 'dex'): PsychicBladeProfile[] {
  if (!isSoulknife(character)) return [];
  const scores = effectiveAbilityScores(character);
  const pb = proficiencyBonus(character.level);
  const rows: Array<{ id: PsychicBladeId; name: string; die: '1d6' | '1d4'; timing: string }> = [
    { id: 'psychic-blade', name: 'Psychic Blade', die: '1d6', timing: 'When you take the Attack action or an Opportunity Attack.' },
    {
      id: 'psychic-blade-bonus',
      name: 'Psychic Blade (Bonus Action)',
      die: '1d4',
      timing: 'Bonus Action after you attack with a blade on your turn, with your other hand free.',
    },
  ];
  return rows.map((row) => {
    const weapon = bladeWeapon(row.die);
    const proficient = weaponProficiencyRules(character).some((r) => classProficientWithWeapon(r.rule, weapon));
    const attack = attackBonusBreakdown({ weapon, scores, proficient, pb, abilityChoice });
    const damage = weaponDamage({ weapon, mod: attack.abilityMod, ability: attack.ability === 'cha' ? undefined : attack.ability });
    return {
      id: row.id,
      name: row.name,
      weapon,
      proficient,
      attack,
      // The blade deals Psychic damage, not the placeholder physical type.
      damage: { ...damage, damageType: 'psychic' },
      timing: row.timing,
    };
  });
}
