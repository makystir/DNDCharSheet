import { describe, it, expect } from 'vitest';
import { createCharacter } from '../../storage/character-store';
import { EQUIPMENT_LIST, getEquipment } from '../../data/equipment';
import { isBuyable, priceAsPayment, priceInCoins, purchaseGear, undoPurchase } from '../gear-purchase';
import type { Character } from '../../types/character';

const withCoins = (coins: Partial<NonNullable<Character['coins']>>): Character => ({
  ...createCharacter('Buyer'),
  coins: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0, ...coins },
});
const rope = () => {
  const e = EQUIPMENT_LIST.find((x) => x.costGp === 1 && x.packageSize === undefined);
  if (!e) throw new Error('no 1 GP entry');
  return e;
};

describe('priceInCoins (PHB 2024 Coin Values: CP 1/100, SP 1/10, GP 1)', () => {
  it('quotes whole GP as GP, tenths as SP and hundredths as CP', () => {
    expect(priceInCoins(25)).toEqual({ coin: 'gp', amount: 25 });
    expect(priceInCoins(0.5)).toEqual({ coin: 'sp', amount: 5 });
    expect(priceInCoins(0.1)).toEqual({ coin: 'sp', amount: 1 });
    expect(priceInCoins(0.05)).toEqual({ coin: 'cp', amount: 5 });
    expect(priceInCoins(0.01)).toEqual({ coin: 'cp', amount: 1 });
  });
  it('has no price for missing, zero or unpriced entries', () => {
    expect(priceInCoins(undefined)).toBeNull();
    expect(priceInCoins(0)).toBeNull();
    const spellbook = EQUIPMENT_LIST.filter((e) => e.unpriced);
    for (const e of spellbook) expect(isBuyable(e)).toBe(false);
  });
  it('pre-fills the payment in the quoted coin only (never converted)', () => {
    expect(priceAsPayment(0.5)).toEqual({ pp: 0, gp: 0, ep: 0, sp: 5, cp: 0 });
  });
});

describe('purchaseGear', () => {
  it('refuses when the purse cannot cover the chosen coins, and changes nothing', () => {
    const c = withCoins({ gp: 5 });
    const r = purchaseGear(c, rope(), { pp: 0, gp: 0, ep: 0, sp: 5, cp: 0 }, 'new-1');
    expect(r).toEqual({ ok: false, reason: 'insufficient', short: 'sp' });
  });
  it('does not convert: a price in SP with a gold-only sheet needs the player to pick gold', () => {
    const c = withCoins({ gp: 3 });
    const r = purchaseGear(c, rope(), { pp: 0, gp: 1, ep: 0, sp: 0, cp: 0 }, 'new-1');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.character.coins).toEqual({ pp: 0, gp: 2, ep: 0, sp: 0, cp: 0 });
  });
  it('requires at least one coin to be paid', () => {
    expect(purchaseGear(withCoins({ gp: 3 }), rope(), { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 }, 'x')).toEqual({ ok: false, reason: 'nothing-paid' });
  });
  it('spends and adds in one change, and Undo returns both', () => {
    const c = withCoins({ gp: 10 });
    const item = rope();
    const r = purchaseGear(c, item, { pp: 0, gp: 1, ep: 0, sp: 0, cp: 0 }, 'new-1');
    if (!r.ok) throw new Error('should succeed');
    expect(r.character.coins?.gp).toBe(9);
    expect(r.character.inventory).toEqual([{ id: 'new-1', kind: 'equipment', catalogId: item.id, quantity: 1 }]);
    const back = undoPurchase(r.character, r.receipt);
    expect(back.coins).toEqual(c.coins);
    expect(back.inventory).toEqual([]);
  });
  it('raises an existing stack instead of adding a row, and Undo lowers it again', () => {
    const item = rope();
    const c: Character = { ...withCoins({ gp: 10 }), inventory: [{ id: 'have', kind: 'equipment', catalogId: item.id, quantity: 2 }] };
    const r = purchaseGear(c, item, { pp: 0, gp: 1, ep: 0, sp: 0, cp: 0 }, 'new-1');
    if (!r.ok) throw new Error('should succeed');
    expect(r.character.inventory?.[0].quantity).toBe(3);
    expect(r.character.inventory).toHaveLength(1);
    expect(undoPurchase(r.character, r.receipt).inventory?.[0].quantity).toBe(2);
  });
  it('adds a whole bundle of ammunition for the bundle price', () => {
    const arrows = getEquipment('arrows');
    if (!arrows?.packageSize) throw new Error('arrows should have a bundle size');
    const r = purchaseGear(withCoins({ gp: 5 }), arrows, priceAsPayment(arrows.costGp), 'n');
    if (!r.ok) throw new Error('should succeed');
    expect(r.character.inventory?.[0].quantity).toBe(arrows.packageSize);
  });
});
