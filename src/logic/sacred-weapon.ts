/**
 * Oath of Devotion "Sacred Weapon" (attack-entries audit, final integration).
 *
 * RULES (PHB 2024 "Paladin: Oath of Devotion", level 3 Channel Divinity: Sacred Weapon, Docs/PlayersHandbook.md L5123-5125):
 * when you take the Attack action you expend one use of Channel Divinity to imbue one Melee weapon you are holding.
 * For 10 minutes or until you use the feature again, you add your Charisma modifier to attack rolls you make with that
 * weapon (minimum bonus of +1), and each hit deals its normal damage type or Radiant damage.
 *
 * The timer is the existing Sacred Weapon timed effect (data/feature-active.ts). The imbued weapon is the inventory item
 * stored at `equipped.sacredWeaponItemId`, picked on the weapon card like the Pact of the Blade weapon. One weapon at a
 * time, because using the feature again ends the earlier imbuing.
 *
 * Pure: no React, no storage.
 */
import type { Character } from '../types/character';
import type { WeaponData } from '../data/weapons';
import { abilityModifier } from './abilities';
import type { BreakdownComponent } from './breakdown';
import { entrySubclass, resolveClasses } from './classes';
import { trackedEffects } from './combat-effects';
import { effectiveAbilityScores } from './feats';
const FEATURE_ID = 'paladin/sacred-weapon';
/** The character is a level 3 or higher Oath of Devotion Paladin, so Sacred Weapon is a feature they have. */
export function hasSacredWeapon(character: Character): boolean {
  return resolveClasses(character).some(
    ({ entry, data }) => data.id === 'paladin' && entry.level >= 3 && entrySubclass(entry)?.id === 'devotion',
  );
}
/** The Sacred Weapon timer is running. */
export function sacredWeaponActive(character: Character): boolean {
  return hasSacredWeapon(character) && trackedEffects(character).some((e) => e.featureId === FEATURE_ID);
}
/** Whether this inventory item is the imbued weapon (a Melee weapon picked on its card). */
export function isSacredWeapon(character: Character, itemId: string, weapon: WeaponData): boolean {
  return hasSacredWeapon(character) && weapon.range === 'melee' && character.equipped?.sacredWeaponItemId === itemId;
}
/**
 * The attack-roll component for the imbued weapon: the Charisma modifier with a minimum of +1 while the timer runs,
 * 0 while it does not (listed anyway so the reason is visible). Undefined for any other weapon.
 */
export function sacredWeaponAttackComponent(
  character: Character,
  itemId: string,
  weapon: WeaponData,
): BreakdownComponent | undefined {
  if (!isSacredWeapon(character, itemId, weapon)) return undefined;
  const bonus = Math.max(1, abilityModifier(effectiveAbilityScores(character).cha));
  return { label: 'Sacred Weapon (Charisma mod, minimum +1)', value: sacredWeaponActive(character) ? bonus : 0 };
}
/** Imbue (or release with `undefined`) one weapon. One at a time (PHB: until you use the feature again). */
export function setSacredWeapon(character: Character, itemId: string | undefined): Character {
  const { sacredWeaponItemId: _previous, ...rest } = character.equipped ?? {};
  const equipped = itemId === undefined ? rest : { ...rest, sacredWeaponItemId: itemId };
  return { ...character, equipped };
}