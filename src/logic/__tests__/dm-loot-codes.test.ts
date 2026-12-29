import { describe, it, expect } from 'vitest';
import {
  applyCoinCode,
  applyGearCode,
  coinText,
  decodeCoinCode,
  decodeGearCode,
  encodeCoinCode,
  encodeGearCode,
  gearLineText,
  validateCoin,
  validateGear,
  type GearPayload,
} from '../dm-loot-codes';
import { checkRedeemCode, redeemKind } from '../redeem-code';
import { createCharacter } from '../../storage/character-store';
import { encodeSharePayload } from '../share-codec';
import { encodeItemCode } from '../dm-item-codes';
import { encodeAward } from '../dm-awards';
import { encodeHandoutCode } from '../dm-handouts';
import { resolveMagicItem } from '../magic-item-resolve';
let n = 0;
const newId = () => `inv${++n}`;
const COIN_ID = 'coinid000001';
const GEAR_ID = 'gearid000001';
describe('coin codes (A3)', () => {
  it('round-trips an amount, a label and the one-use id', async () => {
    const enc = await encodeCoinCode({ id: COIN_ID, label: 'Crypt', coins: { pp: 0, gp: 120, ep: 0, sp: 5, cp: 0 } });
    if (!enc.ok) throw new Error(enc.error);
    expect(enc.code.startsWith('COIN-')).toBe(true);
    const d = await decodeCoinCode(enc.code);
    expect(d).toEqual({ ok: true, coin: { id: COIN_ID, label: 'Crypt', coins: { pp: 0, gp: 120, ep: 0, sp: 5, cp: 0 } } });
    expect(coinText(d.ok ? d.coin.coins : { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 })).toBe('120 GP, 5 SP');
  });
  it('refuses an empty, negative, fractional or oversized amount and a bad id', () => {
    expect(validateCoin({ t: 'coin', i: COIN_ID, a: {} }).ok).toBe(false);
    expect(validateCoin({ t: 'coin', i: COIN_ID, a: { gp: -1 } }).ok).toBe(false);
    expect(validateCoin({ t: 'coin', i: COIN_ID, a: { gp: 1.5 } }).ok).toBe(false);
    expect(validateCoin({ t: 'coin', i: COIN_ID, a: { gp: 1_000_000 } }).ok).toBe(false);
    expect(validateCoin({ t: 'coin', i: 'X', a: { gp: 1 } }).ok).toBe(false);
    expect(validateCoin({ t: 'gear', i: COIN_ID, a: { gp: 1 } }).ok).toBe(false);
  });
  it('adds the coins to the purse and refuses the same code a second time', () => {
    const c = { ...createCharacter('A'), coins: { pp: 0, gp: 10, ep: 0, sp: 0, cp: 3 } };
    const coin = { id: COIN_ID, label: '', coins: { pp: 1, gp: 5, ep: 0, sp: 0, cp: 0 } };
    const first = applyCoinCode(c, coin);
    expect(first.outcome).toBe('applied');
    expect(first.character.coins).toEqual({ pp: 1, gp: 15, ep: 0, sp: 0, cp: 3 });
    const second = applyCoinCode(first.character, coin);
    expect(second.outcome).toBe('already-applied');
    expect(second.character).toBe(first.character);
  });
  it('is read by the redeem check as a coin code', async () => {
    const enc = await encodeCoinCode({ id: COIN_ID, label: '', coins: { pp: 0, gp: 1, ep: 0, sp: 0, cp: 0 } });
    if (!enc.ok) throw new Error(enc.error);
    expect(redeemKind(enc.code.toLowerCase())).toBe('coin');
    const r = await checkRedeemCode(enc.code, newId);
    expect(r.ok && r.kind).toBe('coin');
    expect((await checkRedeemCode('COIN-@@@@', newId)).ok).toBe(false);
  });
});
describe('gear codes (A3)', () => {
  const gear: GearPayload = {
    id: GEAR_ID,
    label: 'Armoury',
    lines: [
      { kind: 'weapon', catalogId: 'longsword', quantity: 1 },
      { kind: 'armor', catalogId: 'chain-mail', quantity: 1 },
      { kind: 'equipment', catalogId: 'rope', quantity: 2 },
      { kind: 'custom', name: 'Family signet', weightLb: 0.5, quantity: 1 },
    ],
  };
  it('uses ids that exist in the catalogs', () => {
    expect(validateGear({ t: 'gear', i: GEAR_ID, g: [{ k: 'w', c: 'longsword', q: 1 }] }).ok).toBe(true);
  });
  it('round-trips catalog and custom lines', async () => {
    const real = await realGear();
    const enc = await encodeGearCode(real);
    if (!enc.ok) throw new Error(enc.error);
    expect(enc.code.startsWith('GEAR-')).toBe(true);
    const d = await decodeGearCode(enc.code);
    expect(d).toEqual({ ok: true, gear: real });
  });
  async function realGear(): Promise<GearPayload> {
    const { WEAPON_LIST } = await import('../../data/weapons');
    const { ARMOR_LIST } = await import('../../data/armor');
    const { EQUIPMENT_LIST } = await import('../../data/equipment');
    return {
      ...gear,
      lines: [
        { kind: 'weapon', catalogId: WEAPON_LIST[0].id, quantity: 1 },
        { kind: 'armor', catalogId: ARMOR_LIST[0].id, quantity: 1 },
        { kind: 'equipment', catalogId: EQUIPMENT_LIST[0].id, quantity: 2 },
        { kind: 'custom', name: 'Family signet', weightLb: 0.5, quantity: 1 },
      ],
    };
  }
  it('refuses an unknown catalog id, a bad quantity, no lines and too many lines', () => {
    expect(validateGear({ t: 'gear', i: GEAR_ID, g: [{ k: 'e', c: 'no-such-item', q: 1 }] }).ok).toBe(false);
    expect(validateGear({ t: 'gear', i: GEAR_ID, g: [{ n: 'Rock', q: 0 }] }).ok).toBe(false);
    expect(validateGear({ t: 'gear', i: GEAR_ID, g: [] }).ok).toBe(false);
    const many = Array.from({ length: 21 }, () => ({ n: 'Rock', q: 1 }));
    expect(validateGear({ t: 'gear', i: GEAR_ID, g: many }).ok).toBe(false);
  });
  it('adds catalog and custom gear, merges carried equipment, and refuses a second redeem', async () => {
    const real = await realGear();
    const eq = real.lines[2];
    if (eq.kind !== 'equipment') throw new Error('test setup');
    const c = { ...createCharacter('A'), inventory: [{ id: 'x', kind: 'equipment' as const, catalogId: eq.catalogId, quantity: 1 }] };
    const first = applyGearCode(c, real, newId);
    expect(first.outcome).toBe('applied');
    const inv = first.character.inventory ?? [];
    expect(inv.find((i) => i.catalogId === eq.catalogId)?.quantity).toBe(3);
    expect(inv.find((i) => i.name === 'Family signet')).toMatchObject({ kind: 'equipment', quantity: 1, weightLb: 0.5 });
    expect(inv).toHaveLength(4);
    expect(applyGearCode(first.character, real, newId).outcome).toBe('already-applied');
  });
  it('names a line with its quantity', () => {
    expect(gearLineText({ kind: 'custom', name: 'Rock', weightLb: 0, quantity: 3 })).toBe('3 \u00d7 Rock');
  });
});
describe('old codes still redeem (backward compatibility)', () => {
  it('ITEM-, HAND- and AWARD- codes decode as before', async () => {
    const item = await encodeItemCode(resolveMagicItem('Handy Haversack'));
    const hand = await encodeHandoutCode({ title: 'Torn letter', text: 'Beware.' });
    const award = await encodeAward({ kind: 'xp', amount: 100, id: 'abcdef123456', label: '' });
    if (!item.ok || !hand.ok || !award.ok) throw new Error('setup');
    expect((await checkRedeemCode(item.code, newId)).ok).toBe(true);
    const h = await checkRedeemCode(hand.code, newId);
    expect(h.ok && h.kind === 'item' && h.preview.handout?.title).toBe('Torn letter');
    expect((await checkRedeemCode(award.code, newId)).ok).toBe(true);
  });
  it('a hand-built COIN- payload in the documented wire form decodes', async () => {
    const code = 'COIN-' + (await encodeSharePayload(JSON.stringify({ t: 'coin', i: COIN_ID, a: { gp: 7 } })));
    const d = await decodeCoinCode(code);
    expect(d.ok && d.coin.coins.gp).toBe(7);
  });
});
