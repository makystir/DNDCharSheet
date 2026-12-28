import type { Character } from '../types/character';
import type { BreakdownComponent } from './breakdown';
import { getArmor } from '../data/armor';
import { allClasses } from './classes';

/**
 * Class speed bonuses added to Speed (Barbarian Fast Movement, Ranger Roving, Monk Unarmored
 * Movement). They were stored as `mechanics.speedBonusFt` but never reached the Speed total.
 *
 * - Barbarian "Fast Movement" (PHB 2024 Barbarian class features, level 5): "Your speed increases by 10 feet
 *   while you aren't wearing Heavy armor."
 * - Ranger "Roving" (PHB 2024 Ranger class features, level 6): Speed increases by 10 feet while not wearing
 *   Heavy armor (the Climb and Swim Speeds it also grants are not part of the walking Speed).
 * - Monk "Unarmored Movement" (PHB 2024 Monk class features, level 2): "Your speed increases by 10 feet
 *   while you aren't wearing armor or wielding a Shield", scaling with the Monk Features table:
 *   +10 ft (levels 2-5), +15 (6-9), +20 (10-13), +25 (14-17), +30 (18-20).
 *
 * Several bonuses from different classes are each listed and added (the book gives no
 * non-stacking rule for Speed bonuses from differently named features).
 */
export function monkUnarmoredMovementFt(monkLevel: number): number {
  if (monkLevel >= 18) return 30;
  if (monkLevel >= 14) return 25;
  if (monkLevel >= 10) return 20;
  if (monkLevel >= 6) return 15;
  if (monkLevel >= 2) return 10;
  return 0;
}

/** Speed components from class features, for the current armor and Shield. */
export function classSpeedComponents(character: Character): BreakdownComponent[] {
  const inventory = character.inventory ?? [];
  const armorItemId = character.equipped?.armorItemId;
  const wearingArmor = armorItemId !== undefined && inventory.some((i) => i.id === armorItemId);
  const worn = wearingArmor ? inventory.find((i) => i.id === armorItemId) : undefined;
  const wearingHeavy = worn?.catalogId !== undefined && getArmor(worn.catalogId)?.category === 'heavy';
  const shieldItemId = character.equipped?.shieldItemId;
  const wieldingShield = shieldItemId !== undefined && inventory.some((i) => i.id === shieldItemId);

  const components: BreakdownComponent[] = [];
  for (const entry of allClasses(character)) {
    if (entry.id === 'barbarian' && entry.level >= 5) {
      components.push({ label: 'Barbarian Fast Movement', value: wearingHeavy ? 0 : 10 });
    } else if (entry.id === 'ranger' && entry.level >= 6) {
      components.push({ label: 'Ranger Roving', value: wearingHeavy ? 0 : 10 });
    } else if (entry.id === 'monk' && entry.level >= 2) {
      const ft = monkUnarmoredMovementFt(entry.level);
      components.push({
        label: `Monk Unarmored Movement (level ${entry.level})`,
        value: wearingArmor || wieldingShield ? 0 : ft,
      });
    }
  }
  return components;
}
