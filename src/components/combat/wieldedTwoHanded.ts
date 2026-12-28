import type { EquippedWeapon } from '../../logic/attacks';

/** A Versatile weapon (it has a two-handed damage die) that the player ticked as wielded in two hands. */
export function isWieldedTwoHanded(entry: EquippedWeapon, chosen: Readonly<Record<string, boolean>>): boolean {
  const { item, weapon } = entry;
  return weapon.properties.includes('versatile') && weapon.versatileDice !== undefined && chosen[item.id] === true;
}
