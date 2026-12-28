import { describe, expect, it } from 'vitest';
import { clearAmmoFired, sanitizeAmmoFired, setItemQuantity, withAmmoFired, withAmmoFiredCount, withItemQuantity } from '../ammunition';
import { endFight } from '../combat-round';
import { longRest, shortRest } from '../rests';
import { fireAmmo, recoverAmmo } from '../attacks';
import { getWeapon } from '../../data/weapons';
import { createCharacter } from '../../storage/character-store';
import type { Character, InventoryItem } from '../../types/character';

const arrows: InventoryItem = { id: 'a1', kind: 'equipment', catalogId: 'arrows', quantity: 20 };
const rope: InventoryItem = { id: 'r1', kind: 'equipment', name: 'Rope', quantity: 1 };
const withInventory = (inventory: InventoryItem[]): Character => ({ ...createCharacter('Tester'), inventory });

describe('one write path for InventoryItem.quantity (D9)', () => {
  it('sets one item and leaves the rest alone', () => {
    const next = withItemQuantity([arrows, rope], 'a1', 12);
    expect(next.map((i) => i.quantity)).toEqual([12, 1]);
    expect(next[1]).toBe(rope);
  });

  it('ammunition may reach 0; the Inventory page floors at 1', () => {
    expect(withItemQuantity([arrows], 'a1', -3)[0].quantity).toBe(0);
    expect(withItemQuantity([arrows], 'a1', 0, 1)[0].quantity).toBe(1);
  });

  it('ignores an unknown id and rounds down a fraction', () => {
    expect(withItemQuantity([arrows], 'zz', 5)).toEqual([arrows]);
    expect(withItemQuantity([arrows], 'a1', 4.9)[0].quantity).toBe(4);
  });

  it('setItemQuantity returns a new character', () => {
    const base = withInventory([arrows]);
    const next = setItemQuantity(base, 'a1', 7);
    expect(next.inventory?.[0].quantity).toBe(7);
    expect(base.inventory?.[0].quantity).toBe(20);
  });

  it('firing uses one piece and recovering half the fired pieces adds them back (rounded down)', () => {
    const bow = getWeapon('shortbow');
    if (!bow) throw new Error('shortbow missing from the weapon catalog');
    let character = withInventory([arrows]);
    for (let i = 0; i < 5; i += 1) {
      const fired = fireAmmo(character, bow);
      expect(fired.consumed).toBe(true);
      character = fired.character;
    }
    expect(character.inventory?.[0].quantity).toBe(15);
    expect(recoverAmmo(5)).toBe(2);
    const recovered = setItemQuantity(character, 'a1', 15 + recoverAmmo(5));
    expect(recovered.inventory?.[0].quantity).toBe(17);
  });
});
describe('ammunition fired is kept on the character (audit I-8)', () => {
  const base = (): Character => withInventory([arrows]);
  it('counts pieces, sets and clears a stack, and drops the field when empty', () => {
    const one = withAmmoFired(withAmmoFired(base(), 'a1'), 'a1');
    expect(one.ammoFired).toEqual({ a1: 2 });
    expect(withAmmoFiredCount(one, 'a1', 0)).not.toHaveProperty('ammoFired');
    expect(clearAmmoFired(one)).not.toHaveProperty('ammoFired');
    const untouched = base();
    expect(clearAmmoFired(untouched)).toBe(untouched);
  });
  it('End fight clears it, even when no fight was started', () => {
    expect(endFight(withAmmoFired(base(), 'a1'))).not.toHaveProperty('ammoFired');
  });
  it('a completed short or long rest clears it; an interrupted short rest does not', () => {
    const fired = withAmmoFired(base(), 'a1');
    expect(shortRest(fired, { rolls: [] }).character).not.toHaveProperty('ammoFired');
    expect(longRest(fired).character).not.toHaveProperty('ammoFired');
    expect(shortRest(fired, { rolls: [], interrupted: true }).character.ammoFired).toEqual({ a1: 1 });
  });
  it('sanitiser keeps whole positive counts for this character\'s items only', () => {
    expect(sanitizeAmmoFired({ a1: 3, zz: 2, r1: 0, bad: 'x', frac: 1.5 }, [arrows, rope])).toEqual({ a1: 3 });
    expect(sanitizeAmmoFired({ a1: 99999 }, [arrows])).toEqual({ a1: 9999 });
    expect(sanitizeAmmoFired('a1', [arrows])).toBeUndefined();
    expect(sanitizeAmmoFired([1], [arrows])).toBeUndefined();
    expect(sanitizeAmmoFired(undefined)).toBeUndefined();
    expect(sanitizeAmmoFired({ a1: 0 }, [arrows])).toBeUndefined();
  });
});
