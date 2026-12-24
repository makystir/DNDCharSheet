import { describe, expect, it } from 'vitest';
import type { Character } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { startFeatureEffect } from '../feature-active';
import { weaponAttackProfile } from '../attacks';
import { hasSacredWeapon, sacredWeaponActive, setSacredWeapon } from '../sacred-weapon';

/** A level 3 Oath of Devotion Paladin with a Longsword (PHB 2024 p.113: Sacred Weapon). */
function paladin(cha: number, subclassId?: 'devotion' | 'vengeance', picked?: string): Character {
  return {
    ...createCharacter('Pal'),
    level: 3,
    classes: [{ id: 'paladin', level: 3, ...(subclassId ? { subclassId } : {}) }],
    abilities: { str: 16, dex: 10, con: 12, int: 10, wis: 10, cha },
    inventory: [
      { id: 'sw', kind: 'weapon', catalogId: 'longsword', quantity: 1 },
      { id: 'bw', kind: 'weapon', catalogId: 'shortbow', quantity: 1 },
    ],
    equipped: { weaponItemIds: ['sw', 'bw'], ...(picked ? { sacredWeaponItemId: picked } : {}) },
  } as Character;
}
const attack = (c: Character, id = 'sw') => weaponAttackProfile(c, c.inventory!.find((i) => i.id === id)!)!.attack.breakdown;
const sacredPart = (c: Character, id = 'sw') => attack(c, id).components.find((x) => x.label.startsWith('Sacred Weapon'));

describe('Sacred Weapon attack bonus', () => {
  it('only a Devotion Paladin of level 3 has it', () => {
    expect(hasSacredWeapon(paladin(16, 'devotion'))).toBe(true);
    expect(hasSacredWeapon(paladin(16, 'vengeance'))).toBe(false);
    expect(hasSacredWeapon(paladin(16))).toBe(false);
  });
  it('shows a 0 row until the timer runs, then adds the Charisma modifier to the picked Melee weapon', () => {
    const idle = paladin(16, 'devotion', 'sw');
    expect(sacredPart(idle)?.value).toBe(0);
    const base = attack(idle).total; // Str +3, Proficiency +2
    expect(base).toBe(5);
    const running = startFeatureEffect(idle, 'paladin/sacred-weapon', 'e1').character;
    expect(sacredWeaponActive(running)).toBe(true);
    expect(sacredPart(running)?.value).toBe(3);
    expect(attack(running).total).toBe(8);
  });
  it('the bonus is at least +1', () => {
    const running = startFeatureEffect(paladin(8, 'devotion', 'sw'), 'paladin/sacred-weapon', 'e1').character;
    expect(sacredPart(running)?.value).toBe(1);
  });
  it('adds nothing to a weapon that was not picked, or to a Ranged weapon', () => {
    const running = startFeatureEffect(paladin(16, 'devotion', 'sw'), 'paladin/sacred-weapon', 'e1').character;
    expect(sacredPart(running, 'bw')).toBeUndefined();
    const bow = startFeatureEffect(paladin(16, 'devotion', 'bw'), 'paladin/sacred-weapon', 'e1').character;
    expect(sacredPart(bow, 'bw')).toBeUndefined();
    expect(sacredPart(paladin(16, 'devotion'))).toBeUndefined();
  });
  it('picks one weapon at a time', () => {
    const one = setSacredWeapon(paladin(16, 'devotion'), 'sw');
    expect(one.equipped?.sacredWeaponItemId).toBe('sw');
    expect(setSacredWeapon(one, 'bw').equipped?.sacredWeaponItemId).toBe('bw');
    expect(setSacredWeapon(one, undefined).equipped?.sacredWeaponItemId).toBeUndefined();
    expect(setSacredWeapon(one, undefined).equipped?.weaponItemIds).toEqual(['sw', 'bw']);
  });
  it('notes the Radiant option on a hit while the timer runs', () => {
    const running = startFeatureEffect(paladin(16, 'devotion', 'sw'), 'paladin/sacred-weapon', 'e1').character;
    const damage = weaponAttackProfile(running, running.inventory![0])!.damage;
    expect(JSON.stringify(damage.breakdown)).toMatch(/Radiant/);
  });
});