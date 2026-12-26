import { describe, it, expect } from 'vitest';
import { grantStartingEquipment } from '../starting-equipment';
import { characterArmorClassBreakdown } from '../armor-class';
import { equippedWeapons, weaponAttackProfile } from '../attacks';
import { createCharacter } from '../../storage/character-store';
import type { Character, InventoryItem } from '../../types/character';

// Verification of the wizard auto-equip (starting package + shop purchases together). PHB 2024 Armor
// (one suit, one Shield; Armor Training) and Weapons: Properties (Two-Handed).
const w = (id: string, catalogId: string): InventoryItem => ({ id, kind: 'weapon', catalogId, quantity: 1 });
const a = (id: string, catalogId: string): InventoryItem => ({ id, kind: 'armor', catalogId, quantity: 1 });
const hero = (classId: 'fighter' | 'wizard' | 'cleric'): Character => ({
  ...createCharacter('Hero'),
  classes: [{ id: classId, level: 1 }],
  abilities: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 10 },
});
const grant = (c: Character, items: InventoryItem[]) => grantStartingEquipment(c, { items, goldGp: 0, spentCopper: 0 });

describe('wizard auto-equip: package plus purchases', () => {
  it('purchases alone, package alone and both together all arrive equipped', () => {
    // Order handed over by the wizard: package items first, then purchases.
    const pkg = [a('cm', 'chain-mail'), w('gs', 'greatsword')];
    const bought = [w('ls', 'longsword'), a('sh', 'shield')];
    const only = grant(hero('fighter'), bought);
    expect(only.equipped?.shieldItemId).toBe('sh');
    expect(only.equipped?.weaponItemIds).toEqual(['ls']);
    const both = grant(hero('fighter'), [...pkg, ...bought]);
    expect(both.equipped?.armorItemId).toBe('cm');
    expect(both.equipped?.shieldItemId).toBe('sh');
    // The shield leaves one hand: the packaged Greatsword (two hands) is skipped, the bought Longsword fits.
    expect(both.equipped?.weaponItemIds).toEqual(['ls']);
    expect(both.inventory?.some((i) => i.id === 'gs')).toBe(true);
    expect(characterArmorClassBreakdown(both).total).toBe(18);
  });

  it('two suits and two shields: best trained suit, first trained shield, the rest stay in the pack', () => {
    const c = grant(hero('fighter'), [a('sl', 'studded-leather-armor'), a('cm', 'chain-mail'), a('s1', 'shield'), a('s2', 'shield')]);
    expect(c.equipped?.armorItemId).toBe('cm');
    expect(c.equipped?.shieldItemId).toBe('s1');
    expect(c.inventory?.map((i) => i.id)).toEqual(expect.arrayContaining(['sl', 's2']));
    expect(characterArmorClassBreakdown(c).total).toBe(18);
  });

  it('untrained armor is not worn and untrained weapons are equipped after trained ones', () => {
    const c = grant(hero('wizard'), [a('cm', 'chain-mail'), a('sh', 'shield'), w('ls', 'longsword'), w('d1', 'dagger')]);
    expect(c.equipped?.armorItemId).toBeUndefined();
    expect(c.equipped?.shieldItemId).toBeUndefined();
    // Both fit in two hands: trained Dagger first, then the untrained Longsword.
    expect(c.equipped?.weaponItemIds).toEqual(['d1', 'ls']);
    expect(characterArmorClassBreakdown(c).total).toBe(11);
    expect(equippedWeapons(c).map((e) => e.weapon.id)).toEqual(['dagger', 'longsword']);
  });

  it('the equipped Longsword gets the right attack bonus and damage (Str 16, Fighter level 1)', () => {
    const c = grant(hero('fighter'), [a('cm', 'chain-mail'), w('ls', 'longsword')]);
    const item = c.inventory!.find((i) => i.id === 'ls')!;
    const profile = weaponAttackProfile(c, item)!;
    // Str 16 = +3, Proficiency Bonus +2 at level 1 (PHB 2024 Attack Rolls).
    expect(profile.attack.breakdown.total).toBe(5);
    expect(profile.damage.dice).toBe('1d8');
    expect(profile.damage.breakdown.total).toBe(3);
  });

  it('a Wizard with only a dagger: dagger equipped, no armor', () => {
    const c = grant(hero('wizard'), [w('d1', 'dagger')]);
    expect(c.equipped).toEqual({ weaponItemIds: ['d1'] });
  });
});