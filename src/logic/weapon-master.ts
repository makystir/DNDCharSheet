/**
 * Weapon Master feat: the one weapon kind whose mastery property the feat unlocks.
 *
 * PHB 2024 "Weapon Master" (Docs/PlayersHandbook.md L9056-9062, General feat, Prerequisite: Level 4+):
 * "Your training with weapons allows you to use the mastery property of one kind of Simple or Martial weapon of
 * your choice, provided you have proficiency with it. Whenever you finish a Long Rest, you can change the kind
 * of weapon to another eligible kind."
 *
 * The choice is stored on the feat selection as `choices.weaponMastery` (a weapon catalog id). It is a separate
 * entry from the class Weapon Mastery list (`Character.weaponMasteries`) and does not change the class cap, so
 * it works for a class with no Weapon Mastery feature. The same kind is not taken twice: a kind already in the
 * class list is refused (a second source of the same unlock is wasted, the duplicate-pick decision of the wizard
 * audit, Q2).
 *
 * Changing the kind is the printed rule, not a house rule: it is allowed once a Long Rest has finished since the
 * kind was chosen. `choices.weaponMasteryRestAt` records `Character.lastLongRestAt` (0 when none) at the moment
 * of the pick; a later `lastLongRestAt` unlocks one change. The first pick, made when the feat is taken, is free.
 *
 * Pure: no React, no storage.
 */
import type { Character, FeatSelection } from '../types/character';
import { getWeapon, WEAPON_LIST, type WeaponData } from '../data/weapons';
import { characterProficientWithWeapon } from './attacks';
import { storedFeats } from './feats';

export const WEAPON_MASTER_FEAT_ID = 'weapon-master';
/** The feat's Prerequisite: Level 4+ (PHB 2024 L9056). */
export const WEAPON_MASTER_MIN_LEVEL = 4;

/** The Weapon Master feat taken in a feat slot, if any (not repeatable, so at most one). */
export function weaponMasterSelection(character: Character): FeatSelection | undefined {
  return storedFeats(character).find((f) => f.featId === WEAPON_MASTER_FEAT_ID && f.level > 0 && f.grantedBy === undefined);
}

/** The saved kind of the feat selection, when it names a real catalog weapon. */
export function weaponMasterKindOf(selection: FeatSelection | undefined): string | undefined {
  const id = selection?.choices?.weaponMastery;
  return typeof id === 'string' && getWeapon(id) !== undefined ? id : undefined;
}

/** The weapon kind the character's Weapon Master feat unlocks, or undefined when the feat is absent or no kind is chosen. */
export function weaponMasterKind(character: Character): string | undefined {
  return weaponMasterKindOf(weaponMasterSelection(character));
}

/** Simple or Martial weapon with which the character is proficient (PHB 2024 L9056-9062). */
export function weaponMasterEligible(character: Character, weapon: WeaponData): boolean {
  return (weapon.category === 'simple' || weapon.category === 'martial') && characterProficientWithWeapon(character, weapon);
}

/** Weapon kinds another source already unlocks, with the source in words (the class Weapon Mastery list). */
export function weaponMasterTakenElsewhere(character: Character): Record<string, string> {
  const out: Record<string, string> = {};
  for (const id of character.weaponMasteries ?? []) out[id] = 'your class Weapon Mastery list';
  return out;
}

export interface WeaponMasterOption {
  weapon: WeaponData;
  /** Why the kind cannot be picked (the source named), when it cannot. */
  blockedBy?: string;
}

/** Every eligible weapon with, for those already unlocked by the class list, the source that blocks it. */
export function weaponMasterOptions(character: Character): WeaponMasterOption[] {
  const taken = weaponMasterTakenElsewhere(character);
  return WEAPON_LIST.filter((weapon) => weaponMasterEligible(character, weapon)).map((weapon) => ({
    weapon,
    ...(taken[weapon.id] !== undefined ? { blockedBy: taken[weapon.id] } : {}),
  }));
}

/** Whether a kind can be picked for a feat selection that is not yet stored; the reason when it cannot. */
export function invalidWeaponMasterPick(character: Character, selection: FeatSelection): string | undefined {
  if (selection.featId !== WEAPON_MASTER_FEAT_ID) return undefined;
  const id = selection.choices?.weaponMastery;
  if (id === undefined) return undefined;
  const weapon = getWeapon(id);
  if (!weapon) return 'That weapon is not in the catalog.';
  if (!weaponMasterEligible(character, weapon)) return 'Choose a Simple or Martial weapon you are proficient with.';
  const taken = weaponMasterTakenElsewhere(character)[id];
  if (taken !== undefined) return `${weapon.name} is already unlocked by ${taken}.`;
  return undefined;
}

/** Whether the saved kind can be changed now: a Long Rest has finished since it was chosen (PHB 2024 L9056-9062). */
export function weaponMasterCanChange(character: Character, selection: FeatSelection | undefined = weaponMasterSelection(character)): boolean {
  if (!selection) return false;
  const since = selection.choices?.weaponMasteryRestAt ?? 0;
  return (character.lastLongRestAt ?? 0) > since;
}

/**
 * Choose, or change, the kind of the Weapon Master feat taken at `ref.level`. Returns the character unchanged (same
 * reference) when the feat is not in that slot, the slot is below level 4, the weapon is unknown, not Simple or
 * Martial, not one the character is proficient with, already unlocked by the class Weapon Mastery list, or a
 * different kind is already chosen and no Long Rest has finished since.
 */
export function applyWeaponMasterKind(character: Character, ref: { level: number }, weaponId: string): Character {
  const feats = storedFeats(character);
  const index = feats.findIndex((f) => f.featId === WEAPON_MASTER_FEAT_ID && f.level === ref.level && f.grantedBy === undefined);
  if (index < 0 || ref.level < WEAPON_MASTER_MIN_LEVEL) return character;
  const selection = feats[index];
  const current = weaponMasterKindOf(selection);
  if (current === weaponId) return character;
  if (current !== undefined && !weaponMasterCanChange(character, selection)) return character;
  const next: FeatSelection = {
    ...selection,
    choices: { ...selection.choices, weaponMastery: weaponId, weaponMasteryRestAt: character.lastLongRestAt ?? 0 },
  };
  if (invalidWeaponMasterPick(character, next) !== undefined) return character;
  const updated = [...feats];
  updated[index] = next;
  return { ...character, advancement: { ...character.advancement, feats: updated } };
}
