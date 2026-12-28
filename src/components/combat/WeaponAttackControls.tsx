import type { Character } from '../../types/character';
import { fireAmmo, matchingAmmunition, weaponAttackProfile, type EquippedWeapon } from '../../logic/attacks';
import { withAmmoFired } from '../../logic/ammunition';
import { AttackRollControls } from './AttackRollControls';

export interface WeaponAttackControlsProps {
  character: Character;
  entry: EquippedWeapon;
  /** True when a Versatile weapon is wielded in two hands (see isWieldedTwoHanded). */
  twoHanded: boolean;
  onChange?: (next: Character) => void;
}

/** A Versatile weapon (it has a two-handed damage die) that the player ticked as wielded in two hands. */
export function isWieldedTwoHanded(entry: EquippedWeapon, chosen: Readonly<Record<string, boolean>>): boolean {
  const { item, weapon } = entry;
  return weapon.properties.includes('versatile') && weapon.versatileDice !== undefined && chosen[item.id] === true;
}

/**
 * The Attack and Damage controls for one equipped weapon, with its riders, ammunition use and the no-ammunition block.
 * The Attacks card and the pinned quick row at the top of Combat both render this, so a pinned weapon behaves exactly
 * as its main row does (audit I-1, decision D-1). Rules and numbers come from logic/attacks.ts.
 */
export function WeaponAttackControls({ character, entry, twoHanded, onChange }: WeaponAttackControlsProps) {
  const { item, weapon } = entry;
  const profile = weaponAttackProfile(character, item, { twoHanded });
  if (!profile) return null;
  // Ammunition weapons use one piece per attack (PHB 2024 "Ammunition", L9304).
  const usesAmmo = weapon.properties.includes('ammunition');
  const ammoLeft = usesAmmo ? matchingAmmunition(character, weapon).reduce((sum, s) => sum + Math.max(0, s.quantity), 0) : 0;
  return (
    <AttackRollControls
      character={character}
      name={weapon.name}
      attackModifiers={profile.attack.breakdown.components}
      damage={profile.damage}
      riderContext={{
        attack: 'weapon',
        heavy: weapon.properties.includes('heavy'),
        pactWeapon: character.equipped?.pactWeaponItemId === item.id,
        strength: profile.attack.ability === 'str',
      }}
      blockedReason={usesAmmo && ammoLeft === 0 ? `No ${weapon.ammunitionType ?? 'ammunition'} left. Add more on the Inventory page.` : null}
      onCharacterChange={onChange}
      onAttackRolled={(current) => {
        if (!usesAmmo) return;
        const fired = fireAmmo(current, weapon);
        if (fired.consumed) {
          onChange?.(fired.ammoItemId ? withAmmoFired(fired.character, fired.ammoItemId) : fired.character);
        }
      }}
    />
  );
}
