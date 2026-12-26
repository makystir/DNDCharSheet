import { describe, it, expect } from 'vitest';
import { grantStartingEquipment, autoEquipWeapons } from '../starting-equipment';
import { characterArmorClassBreakdown } from '../armor-class';
import { equippedWeapons } from '../attacks';
import { createCharacter } from '../../storage/character-store';
import { exportToJSON, importFromJSON } from '../../storage/export-import';
import type { Character, InventoryItem } from '../../types/character';

// Starting gear is readied on the finished character: armor and Shield (already done before) and, new,
// weapons within two hands. PHB 2024 Armor (one suit, one Shield) and Weapons: Properties (Two-Handed).
const w = (id: string, catalogId: string): InventoryItem => ({ id, kind: 'weapon', catalogId, quantity: 1 });
const a = (id: string, catalogId: string): InventoryItem => ({ id, kind: 'armor', catalogId, quantity: 1 });
const hero = (classId: 'fighter' | 'wizard' | 'rogue'): Character => ({
  ...createCharacter('Hero'),
  classes: [{ id: classId, level: 1 }],
  abilities: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 10 },
});
const grant = (c: Character, items: InventoryItem[]) => grantStartingEquipment(c, { items, goldGp: 0, spentCopper: 0 });

describe('starting weapons and armor arrive equipped', () => {
  it('Fighter with chain mail, shield and longsword: AC counts both and the sword is under Attacks', () => {
    const c = grant(hero('fighter'), [a('cm', 'chain-mail'), a('sh', 'shield'), w('ls', 'longsword')]);
    expect(c.equipped?.armorItemId).toBe('cm');
    expect(c.equipped?.shieldItemId).toBe('sh');
    expect(c.equipped?.weaponItemIds).toEqual(['ls']);
    // Chain mail 16 + Shield 2 = 18.
    expect(characterArmorClassBreakdown(c).total).toBe(18);
    expect(equippedWeapons(c).map((e) => e.weapon.id)).toEqual(['longsword']);
  });

  it('Wizard with a dagger and no armor: dagger equipped, AC stays unarmored', () => {
    const c = grant(hero('wizard'), [w('d1', 'dagger')]);
    expect(c.equipped?.armorItemId).toBeUndefined();
    expect(c.equipped?.weaponItemIds).toEqual(['d1']);
    expect(characterArmorClassBreakdown(c).total).toBe(11);
    expect(equippedWeapons(c).map((e) => e.weapon.id)).toEqual(['dagger']);
  });

  it('two armors: only the best trained suit is worn, the other stays in the pack', () => {
    const c = grant(hero('fighter'), [a('sl', 'studded-leather-armor'), a('cm', 'chain-mail'), a('sh', 'shield')]);
    expect(c.equipped?.armorItemId).toBe('cm');
    expect(c.inventory?.some((i) => i.id === 'sl')).toBe(true);
    expect(characterArmorClassBreakdown(c).total).toBe(18);
  });

  it('keeps to two hands: a Shield leaves one hand, a Two-Handed weapon takes both', () => {
    const shielded = grant(hero('fighter'), [a('sh', 'shield'), w('ls', 'longsword'), w('d1', 'dagger')]);
    expect(shielded.equipped?.weaponItemIds).toEqual(['ls']);
    const twoHanded = grant(hero('fighter'), [w('gs', 'greatsword'), w('d1', 'dagger')]);
    expect(twoHanded.equipped?.weaponItemIds).toEqual(['gs']);
    const daggers = grant(hero('rogue'), [w('d1', 'dagger'), w('d2', 'dagger'), w('d3', 'dagger')]);
    expect(daggers.equipped?.weaponItemIds).toEqual(['d1', 'd2']);
  });

  it('readies trained weapons before untrained ones', () => {
    // A Wizard is trained with the Dagger but not the Longsword.
    expect(autoEquipWeapons('wizard', [w('ls', 'longsword'), w('d1', 'dagger')], false)).toEqual(['d1', 'ls']);
    expect(autoEquipWeapons('wizard', [w('ls', 'longsword'), w('gs', 'greatsword'), w('d1', 'dagger')], true)).toEqual(['d1']);
  });

  it('importing a character from a file leaves equipped states as saved', () => {
    const saved: Character = {
      ...grant(hero('fighter'), [w('ls', 'longsword'), w('d1', 'dagger')]),
      equipped: { weaponItemIds: ['d1'] },
    };
    const result = importFromJSON(exportToJSON(saved));
    expect(result.success).toBe(true);
    expect(result.character?.equipped).toEqual({ weaponItemIds: ['d1'] });
  });
});