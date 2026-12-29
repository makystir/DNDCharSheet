import { describe, it, expect } from 'vitest';
import { checkRedeemCode, redeemKind, wrongCodeMessage, REDEEM_PREFIXES_TEXT } from '../redeem-code';
import { encodeItemCode } from '../dm-item-codes';
import { encodeCustomItemCode } from '../dm-custom-codes';
import { encodeHandoutCode } from '../dm-handouts';
import { encodeAward } from '../dm-awards';
import { resolveMagicItem } from '../magic-item-resolve';

let n = 0;
const newId = () => `id${++n}`;

describe('redeemKind', () => {
  it('reads the prefix, ignoring case and surrounding spaces', () => {
    expect(redeemKind('ITEM-abc')).toBe('item');
    expect(redeemKind('  citem-abc')).toBe('citem');
    expect(redeemKind('Hand-abc')).toBe('hand');
    expect(redeemKind('award-abc')).toBe('award');
  });
  it('is null for anything else', () => {
    expect(redeemKind('')).toBeNull();
    expect(redeemKind('hello')).toBeNull();
    expect(redeemKind('XITEM-abc')).toBeNull();
  });
});

describe('wrongCodeMessage', () => {
  it('names every prefix', () => {
    expect(wrongCodeMessage('hello')).toContain('ITEM-, CITEM-, HAND-, AWARD-, COIN- or GEAR-');
    expect(REDEEM_PREFIXES_TEXT).toBe('ITEM-, CITEM-, HAND-, AWARD-, COIN- or GEAR-');
  });
  it('says so when the text is a share link or an export', () => {
    expect(wrongCodeMessage('https://x.test/#view/abc')).toMatch(/share link or export/);
    expect(wrongCodeMessage('{"name":"x"}')).toMatch(/share link or export/);
  });
});

describe('checkRedeemCode', () => {
  it('asks for a code when the text is empty', async () => {
    expect(await checkRedeemCode('   ', newId)).toEqual({ ok: false, error: 'Paste a code from your DM.' });
  });
  it('routes plain text to the wrong-code message, naming every prefix', async () => {
    const r = await checkRedeemCode('hello', newId);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('ITEM-, CITEM-, HAND-, AWARD-, COIN- or GEAR-');
  });
  it('previews an ITEM- code and builds the inventory entry', async () => {
    const enc = await encodeItemCode(resolveMagicItem('Handy Haversack'));
    if (!enc.ok) throw new Error(enc.error);
    const r = await checkRedeemCode(enc.code, newId);
    expect(r.ok && r.kind).toBe('item');
    if (r.ok && r.kind === 'item') {
      expect(r.preview.name).toBe('Handy Haversack');
      expect(r.preview.item).toMatchObject({ name: 'Handy Haversack', quantity: 1 });
    }
  });
  it('previews a CITEM- code with its charges and weight', async () => {
    const enc = await encodeCustomItemCode({
      name: 'Lantern of Whispers',
      category: 'Wondrous Item',
      rarity: 'rare',
      requiresAttunement: false,
      description: 'It hums.',
      charges: 3,
      weightLb: 2,
    });
    if (!enc.ok) throw new Error(enc.error);
    const r = await checkRedeemCode(enc.code, newId);
    expect(r.ok && r.kind === 'item' && r.preview.extra).toEqual(['Charges: 3', 'Weight: 2 lb.']);
  });
  it('previews a HAND- code as a weightless handout', async () => {
    const enc = await encodeHandoutCode({ title: 'Torn letter', text: 'Beware the mill.' });
    if (!enc.ok) throw new Error(enc.error);
    const r = await checkRedeemCode(enc.code, newId);
    expect(r.ok && r.kind === 'item' && r.preview.item.weightLb).toBe(0);
  });
  it('reads an AWARD- code as an award, not an item', async () => {
    const enc = await encodeAward({ kind: 'xp', amount: 100, id: 'abcdef123456', label: 'Crypt' });
    if (!enc.ok) throw new Error(enc.error);
    const r = await checkRedeemCode(enc.code, newId);
    expect(r.ok && r.kind).toBe('award');
  });
  it('reports a damaged code of each kind as an error that adds nothing', async () => {
    for (const prefix of ['ITEM-', 'CITEM-', 'HAND-', 'AWARD-']) {
      const r = await checkRedeemCode(`${prefix}@@@@`, newId);
      expect(r.ok).toBe(false);
    }
  });
});
