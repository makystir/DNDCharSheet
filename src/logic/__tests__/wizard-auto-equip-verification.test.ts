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
const grant = (c: Character, items: InventoryItem[], purchasedItemIds: string[] = []) =>
  grantStartingEquipment(c, { items, goldGp: 0, spentCopper: 0, purchasedItemIds });

describe('wizard auto-equip: package plus purchases', () => {
  it('purchases alone, package alone and both together all arrive equipped', () => {
    // Order handed over by the wizard: package items first, then purchases.
    const pkg = [a('cm', 'chain-mail'), w('gs', 'greatsword')];
    const bought = [w('ls', 'longsword'), a('sh', 'shield')];
    const only = grant(hero('fighter'), bought);
    expect(only.equipped?.shieldItemId).toBe('sh');
    expect(only.equipped?.weaponItemIds).toEqual(['ls']);
    const both = grant(hero('fighter'), [...pkg, ...bought], ['ls', 'sh']);
    expect(both.equipped?.armorItemId).toBe('cm');
    // The starting Greatsword (two hands) wins: the bought Shield and Longsword stay in the pack.
    expect(both.equipped?.shieldItemId).toBeUndefined();
    expect(both.equipped?.weaponItemIds).toEqual(['gs']);
    expect(characterArmorClassBreakdown(both).total).toBe(16);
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
  // Two-Handed starting weapon vs bought Shield: a purchase never displaces a starting item. PHB 2024
  // Weapons: Properties (Two-Handed, Versatile) and Armor (Shield held in one hand).
  describe('starting items are not displaced by purchases', () => {
    it('(a) Fighter package A + bought Shield: Greatsword equipped, Shield in the pack, Chain Mail worn', () => {
      const c = grant(hero('fighter'), [a('cm', 'chain-mail'), w('gs', 'greatsword'), w('fl', 'flail'), a('sh', 'shield')], ['sh']);
      expect(c.equipped).toEqual({ armorItemId: 'cm', weaponItemIds: ['gs'] });
      expect(c.inventory?.some((i) => i.id === 'sh')).toBe(true);
    });
    it('(b) Fighter package B + bought Shield: Shield worn with a one-handed weapon', () => {
      // Package B: Studded Leather Armor, Scimitar, Shortsword, Longbow (Two-Handed), ...
      const pkg = [a('sl', 'studded-leather-armor'), w('sc', 'scimitar'), w('ss', 'shortsword'), w('lb', 'longbow')];
      const c = grant(hero('fighter'), [...pkg, a('sh', 'shield')], ['sh']);
      expect(c.equipped).toEqual({ armorItemId: 'sl', shieldItemId: 'sh', weaponItemIds: ['sc'] });
    });
    it('(c) bought Two-Handed weapon + starting Shield: the starting Shield stays worn, the purchase stays in the pack', () => {
      const c = grant(hero('fighter'), [a('sh', 'shield'), w('gs', 'greatsword')], ['gs']);
      expect(c.equipped).toEqual({ shieldItemId: 'sh' });
    });
    it('(c2) bought Two-Handed weapon + bought Shield: the Shield (first bought) is worn, as before', () => {
      const c = grant(hero('fighter'), [a('sh', 'shield'), w('gs', 'greatsword')], ['sh', 'gs']);
      expect(c.equipped).toEqual({ shieldItemId: 'sh' });
    });
    it('(d) only a Shield and a Longsword (Versatile): Shield worn, Longsword in one hand', () => {
      const c = grant(hero('fighter'), [a('sh', 'shield'), w('ls', 'longsword')], ['sh', 'ls']);
      expect(c.equipped).toEqual({ shieldItemId: 'sh', weaponItemIds: ['ls'] });
    });
    it('(e) untrained Shield is not worn, so the starting Greatsword and a bought Shield do not interact', () => {
      const c = grant(hero('wizard'), [a('sh', 'shield'), w('qs', 'quarterstaff'), w('d1', 'dagger')], ['sh']);
      expect(c.equipped?.shieldItemId).toBeUndefined();
      expect(c.equipped?.weaponItemIds).toEqual(['qs', 'd1']);
    });
    it('a bought one-handed weapon still gets the hand next to a bought Shield, ahead of nothing starting', () => {
      const c = grant(hero('fighter'), [w('sc', 'scimitar'), w('ss', 'shortsword'), a('sh', 'shield')], ['sh']);
      expect(c.equipped).toEqual({ shieldItemId: 'sh', weaponItemIds: ['sc'] });
    });
  });
});
