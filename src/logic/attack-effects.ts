/**
 * Readers for the effects that change attack and damage numbers: Fighting Style
 * feats, Martial Arts, Rage Damage, Tavern Brawler, Unarmed Fighting, Savage
 * Attacker and the armor Stealth note (FEAT-004). Pure; `attacks.ts` consumes them.
 *
 * RULES (PHB 2024, printed page numbers):
 *  - Fighting Style feats (pp.209-210): Archery, Dueling, Great Weapon Fighting,
 *    Thrown Weapon Fighting, Two-Weapon Fighting, Unarmed Fighting, Blind Fighting.
 *  - Barbarian "Rage" (p.51) and the Barbarian Features table (p.52): Rage Damage
 *    +2 (levels 1-8), +3 (9-15), +4 (16-20), added to damage of an attack made using
 *    Strength, with a weapon or an Unarmed Strike, while the Rage is active.
 *  - Monk "Martial Arts" (p.101) and the Monk Features table (p.102): Martial Arts
 *    die d6 (1-4), d8 (5-10), d10 (11-16), d12 (17-20); the benefits apply while
 *    unarmed or wielding only Monk weapons and not wearing armor or wielding a Shield.
 *  - Origin feats (p.202): Savage Attacker, Tavern Brawler.
 *  - "Armor" table (p.219): Stealth Disadvantage.
 */
import type { Character } from '../types/character';
import type { WeaponData } from '../data/weapons';
import { getArmor } from '../data/armor';
import { allClasses } from './classes';
import { armorTrainings, characterFeats } from './feats';
import { addEffect, removeEffect, trackedEffects } from './combat-effects';

/** True when the character holds the feat (origin feat, ASI feat or Fighting Style pick). */
export function hasFeat(character: Character, featId: string): boolean {
  return characterFeats(character).some((f) => f.featId === featId);
}

// ─── Rage Damage ─────────────────────────────────────────────────────────────

const RAGE_FEATURE_ID = 'barbarian/rage';

/** Barbarian class level (0 when none). */
export function barbarianLevel(character: Character): number {
  return allClasses(character)
    .filter((c) => c.id === 'barbarian')
    .reduce((sum, c) => sum + c.level, 0);
}

/** PHB 2024 Barbarian Features table (p.52), Rage Damage column. */
export function rageDamageForLevel(level: number): number {
  if (level >= 16) return 4;
  if (level >= 9) return 3;
  return level >= 1 ? 2 : 0;
}

/** True while a tracked Rage effect (started from the Rage chip) is running. */
export function rageActive(character: Character): boolean {
  return trackedEffects(character).some((e) => e.featureId === RAGE_FEATURE_ID);
}

/** The Rage Damage bonus now in force (0 when not raging or not a Barbarian). */
export function activeRageDamage(character: Character): number {
  return rageActive(character) ? rageDamageForLevel(barbarianLevel(character)) : 0;
}

// ─── Martial Arts ────────────────────────────────────────────────────────────

/** Monk class level (0 when none). */
export function monkLevel(character: Character): number {
  return allClasses(character)
    .filter((c) => c.id === 'monk')
    .reduce((sum, c) => sum + c.level, 0);
}

/** Martial Arts die size by Monk level (PHB 2024 Monk Features table, p.102). */
export function martialArtsDieSize(level: number): number {
  if (level >= 17) return 12;
  if (level >= 11) return 10;
  if (level >= 5) return 8;
  return level >= 1 ? 6 : 0;
}

/** Monk weapons: Simple Melee weapons and Martial Melee weapons with the Light property (p.101). */
export function isMonkWeapon(weapon: WeaponData): boolean {
  if (weapon.range !== 'melee') return false;
  return weapon.category === 'simple' || weapon.properties.includes('light');
}

export interface MartialArtsStatus {
  /** The Martial Arts benefits apply (Monk, no armor, no Shield wielded). */
  active: boolean;
  /** Die size (6, 8, 10 or 12), 0 for a non-Monk. */
  die: number;
  /** Why it is off, when it is. */
  reason?: string;
}

/**
 * Whether Martial Arts applies. A Shield counts as wielded only with Shield training
 * (the same reading as Unarmored Defense in armor-class.ts, FEAT-003). Weapons are
 * checked per weapon (`isMonkWeapon`); the "wielding only Monk weapons" clause is not
 * enforced across the equipped list because equipped is not the same as wielded.
 */
export function martialArtsStatus(character: Character): MartialArtsStatus {
  const level = monkLevel(character);
  if (level < 1) return { active: false, die: 0 };
  const die = martialArtsDieSize(level);
  const equipped = character.equipped;
  if (equipped?.armorItemId) {
    return { active: false, die, reason: 'Martial Arts needs you to wear no armor (PHB Monk: Martial Arts).' };
  }
  if (equipped?.shieldItemId && armorTrainings(character).has('shield')) {
    return { active: false, die, reason: 'Martial Arts needs you to wield no Shield (PHB Monk: Martial Arts).' };
  }
  return { active: true, die };
}

// ─── Bard: College of Dance, Bardic Damage ───────────────────────────────────

/** Bard class level (0 when none). */
export function bardLevel(character: Character): number {
  return allClasses(character)
    .filter((c) => c.id === 'bard')
    .reduce((sum, c) => sum + c.level, 0);
}

/**
 * Bardic Inspiration die size by Bard level. PHB 2024 Bard "Bardic Inspiration": the die is a d6, becomes a
 * d8 at level 5, a d10 at level 10 and a d12 at level 15 (Bard Features table, Bardic Die column).
 */
export function bardicInspirationDieSize(level: number): number {
  if (level >= 15) return 12;
  if (level >= 10) return 10;
  if (level >= 5) return 8;
  return level >= 1 ? 6 : 0;
}

export interface BardicDamageStatus {
  /** The College of Dance benefit applies now (Dance subclass, no armor, no Shield). */
  active: boolean;
  /** Bardic Inspiration die size (6, 8, 10 or 12), 0 when the character is not a Dance Bard. */
  die: number;
  /** Why it is off, when it is. */
  reason?: string;
}

/**
 * Whether College of Dance "Dazzling Footwork: Bardic Damage" applies (PHB 2024 College of Dance, level 3:
 * "While you aren't wearing armor or wielding a Shield"). The Shield test matches `martialArtsStatus`: a Shield
 * counts as wielded only with Shield training.
 */
export function bardicDamageStatus(character: Character): BardicDamageStatus {
  const entry = allClasses(character).find((c) => c.id === 'bard' && c.subclassId === 'dance' && c.level >= 3);
  if (!entry) return { active: false, die: 0 };
  const die = bardicInspirationDieSize(bardLevel(character));
  const equipped = character.equipped;
  if (equipped?.armorItemId) {
    return { active: false, die, reason: 'Bardic Damage needs you to wear no armor (PHB College of Dance).' };
  }
  if (equipped?.shieldItemId && armorTrainings(character).has('shield')) {
    return { active: false, die, reason: 'Bardic Damage needs you to wield no Shield (PHB College of Dance).' };
  }
  return { active: true, die };
}

// ─── Fighting Style notes ────────────────────────────────────────────────────

/** Display-only reminders for Fighting Style effects that need a roll or a choice. */
export function fightingStyleNotes(character: Character): string[] {
  const notes: string[] = [];
  if (hasFeat(character, 'great-weapon-fighting')) {
    notes.push(
      'Great Weapon Fighting: when you roll damage with a Melee weapon held in two hands (Two-Handed or Versatile), you can treat a 1 or 2 on a damage die as a 3.',
    );
  }
  if (hasFeat(character, 'two-weapon-fighting')) {
    notes.push('Two-Weapon Fighting: the Light extra attack adds your ability modifier to damage.');
  }
  if (hasFeat(character, 'unarmed-fighting')) {
    notes.push(
      'Unarmed Fighting: at the start of each of your turns you can deal 1d4 Bludgeoning damage to one creature you are Grappling.',
    );
  }
  if (hasFeat(character, 'blind-fighting')) {
    notes.push('Blind Fighting: you have Blindsight with a range of 10 feet.');
  }
  return notes;
}

// ─── Savage Attacker (once per turn) ─────────────────────────────────────────

const SAVAGE_FEATURE_ID = 'feat/savage-attacker';

/** Savage Attacker: whether it is held and whether this turn's use is marked. */
export function savageAttackerState(character: Character): { held: boolean; used: boolean } {
  return {
    held: hasFeat(character, 'savage-attacker'),
    used: trackedEffects(character).some((e) => e.featureId === SAVAGE_FEATURE_ID),
  };
}

/**
 * Mark or clear the once-per-turn use as a one-round tracked effect, so the usual
 * end-of-round tick clears it (PHB p.202 "Once per turn"). Bookkeeping only.
 */
export function toggleSavageAttackerUsed(character: Character, effectId: string): Character {
  const existing = trackedEffects(character).find((e) => e.featureId === SAVAGE_FEATURE_ID);
  if (existing) return removeEffect(character, existing.id);
  return addEffect(
    character,
    {
      name: 'Savage Attacker used',
      rounds: 1,
      note: 'Once per turn: roll the weapon damage dice twice and use either roll.',
      featureId: SAVAGE_FEATURE_ID,
    },
    effectId,
  );
}

// ─── Stealth Disadvantage ────────────────────────────────────────────────────

/** The worn armor's name when it imposes Disadvantage on Dexterity (Stealth) checks (PHB p.219). */
export function stealthDisadvantageArmor(character: Character): string | undefined {
  const id = character.equipped?.armorItemId;
  if (!id) return undefined;
  const item = (character.inventory ?? []).find((i) => i.id === id);
  const armor = item?.catalogId ? getArmor(item.catalogId) : undefined;
  return armor?.stealthDisadvantage ? armor.name : undefined;
}
