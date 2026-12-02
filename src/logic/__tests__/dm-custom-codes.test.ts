import { describe, it, expect } from 'vitest';
import {
  CITEM_PREFIX,
  CUSTOM_ITEM_LIMITS,
  MAX_CITEM_CODE_CHARS,
  codeKind,
  customItemNotes,
  decodeCustomItemCode,
  encodeCustomItemCode,
  inventoryItemFromCustom,
  normalizeCustomItem,
} from '../dm-custom-codes';
import { decodeItemCode } from '../dm-item-codes';
import { encodeSharePayload } from '../share-codec';
import { blankCustomItem, deleteCustomItem, restoreCustomItem, saveCustomItem } from '../dm-custom-items';
import { emptyDmData } from '../dm-campaign';
import { parseDmData } from '../dm-sanitize';

const item = {
  name: 'Blade of the Hollow Moon',
  category: 'Weapon',
  typeDetail: 'Longsword',
  rarity: 'veryRare',
  requiresAttunement: true,
  attunementBy: 'a Paladin',
  description: 'Line one.\nLine two.',
  charges: 5,
  recharge: '1d4 + 1 at dawn',
  weightLb: 3,
  valueGp: 1500,
};

/** Text that gzip cannot shrink much: a pseudo-random spread of printable characters. */
function noisy(n: number, seed = 7): string {
  let x = seed;
  let s = '';
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    s += String.fromCharCode(33 + (x % 94));
  }
  return s;
}

/** Random CJK characters (3 UTF-8 bytes each, little repetition). */
function cjk(n: number): string {
  let x = 11;
  let s = '';
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    s += String.fromCharCode(0x4e00 + (x % 20000));
  }
  return s;
}

describe('CITEM- codes', () => {
  it('round-trips every field', async () => {
    const enc = await encodeCustomItemCode(item);
    if (!enc.ok) throw new Error(enc.error);
    expect(enc.code.startsWith(CITEM_PREFIX)).toBe(true);
    const dec = await decodeCustomItemCode(enc.code);
    expect(dec.ok && dec.item).toEqual(item);
    // Case-insensitive prefix and stray whitespace are accepted.
    const spaced = `  citem-${enc.code.slice(6, 20)}\n${enc.code.slice(20)}  `;
    expect((await decodeCustomItemCode(spaced)).ok).toBe(true);
  });
  it('fits an item with every field at its limit in plain, poorly compressible text', async () => {
    const L = CUSTOM_ITEM_LIMITS;
    const enc = await encodeCustomItemCode({
      ...item,
      name: noisy(L.name, 1),
      typeDetail: noisy(L.typeDetail, 2),
      attunementBy: noisy(L.attunementBy, 3),
      description: noisy(L.description, 4),
      recharge: noisy(L.recharge, 5),
      category: noisy(L.category, 6),
    });
    if (!enc.ok) throw new Error(enc.error);
    expect(enc.code.length).toBeLessThanOrEqual(MAX_CITEM_CODE_CHARS);
    expect((await decodeCustomItemCode(enc.code)).ok).toBe(true);
  });
  it('cuts fields to their limits and refuses an item with no name', async () => {
    const long = normalizeCustomItem({ ...item, description: 'x'.repeat(5000), charges: 500 });
    expect(long.ok && long.item.description.length).toBe(CUSTOM_ITEM_LIMITS.description);
    expect(long.ok && long.item.charges).toBe(99);
    expect(normalizeCustomItem({ ...item, name: '   ' }).ok).toBe(false);
    expect((await encodeCustomItemCode({ name: '' })).ok).toBe(false);
  });
  it('refuses to create a code over the cap (random CJK text compresses badly)', async () => {
    const r = await encodeCustomItemCode({ ...item, description: cjk(1500) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/Shorten the description/);
  });
  it('rejects pasted text one character over the cap before decoding', async () => {
    const r = await decodeCustomItemCode(CITEM_PREFIX + 'A'.repeat(MAX_CITEM_CODE_CHARS - CITEM_PREFIX.length + 1));
    expect(r.ok || r.code).toBe('too-large');
    const at = await decodeCustomItemCode(CITEM_PREFIX + 'A'.repeat(MAX_CITEM_CODE_CHARS - CITEM_PREFIX.length));
    expect(at.ok || at.code).not.toBe('too-large');
  });
  it('reports damaged, wrong-kind, empty and invalid codes', async () => {
    const enc = await encodeCustomItemCode(item);
    if (!enc.ok) throw new Error(enc.error);
    const mid = Math.floor(enc.code.length / 2);
    const tampered = enc.code.slice(0, mid) + (enc.code[mid] === 'A' ? 'B' : 'A') + enc.code.slice(mid + 1);
    const t = await decodeCustomItemCode(tampered);
    expect(t.ok).toBe(false);
    expect(await decodeCustomItemCode('CITEM-@@@')).toMatchObject({ ok: false, code: 'bad-code' });
    expect(await decodeCustomItemCode('ITEM-abc')).toMatchObject({ ok: false, code: 'wrong-kind' });
    expect(await decodeCustomItemCode('  ')).toMatchObject({ ok: false, code: 'empty' });
    const notCitem = CITEM_PREFIX + (await encodeSharePayload(JSON.stringify({ t: 'item', n: 'x' })));
    expect(await decodeCustomItemCode(notCitem)).toMatchObject({ ok: false, code: 'invalid' });
    const badJson = CITEM_PREFIX + (await encodeSharePayload('{not json'));
    expect(await decodeCustomItemCode(badJson)).toMatchObject({ ok: false, code: 'bad-json' });
    const newer = CITEM_PREFIX + (await encodeSharePayload(JSON.stringify({ t: 'citem', n: 'x', r: 'mythic' })));
    const nr = await decodeCustomItemCode(newer);
    expect(nr.ok).toBe(false);
    if (!nr.ok) expect(nr.error).toMatch(/newer version/);
  });
  it('an ITEM- decoder given a CITEM- code points elsewhere instead of failing oddly', async () => {
    const enc = await encodeCustomItemCode(item);
    if (!enc.ok) throw new Error(enc.error);
    expect(await decodeItemCode(enc.code)).toMatchObject({ ok: false, code: 'looks-like-other' });
    expect(codeKind(enc.code)).toBe('citem');
    expect(codeKind('ITEM-x')).toBe('item');
    expect(codeKind('HAND-x')).toBe('hand');
    expect(codeKind('hello')).toBeNull();
  });
  it('builds a custom inventory entry (weapon stays a catalog-less weapon)', () => {
    const n = normalizeCustomItem(item);
    if (!n.ok) throw new Error();
    const inv = inventoryItemFromCustom(n.item, 'i1');
    expect(inv).toMatchObject({ id: 'i1', kind: 'weapon', name: item.name, quantity: 1, weightLb: 3 });
    expect(inv.notes).toBe(customItemNotes(n.item));
    expect(inv.notes).toContain('Weapon (Longsword), Very Rare. Requires attunement by a Paladin.');
    expect(inv.notes).toContain('Charges: 5 (1d4 + 1 at dawn)');
    expect(inv.notes).toContain('Value: 1500 GP');
  });
});

describe('custom item list', () => {
  it('saves, edits, deletes and restores; sanitizes on load; old saves load unchanged', () => {
    const base = emptyDmData();
    expect(saveCustomItem(base, blankCustomItem('a', 1), 1).ok).toBe(false);
    const s1 = saveCustomItem(base, { ...blankCustomItem('a', 1), name: 'Cup' }, 2);
    if (!s1.ok) throw new Error();
    const s2 = saveCustomItem(s1.data, { ...s1.data.customItems![0], name: 'Golden Cup' }, 3);
    if (!s2.ok) throw new Error();
    expect(s2.data.customItems).toHaveLength(1);
    expect(s2.data.customItems![0]).toMatchObject({ name: 'Golden Cup', createdAt: 1, updatedAt: 3 });
    const gone = deleteCustomItem(s2.data, 'a');
    expect(gone.customItems).toHaveLength(0);
    expect(restoreCustomItem(gone, s2.data.customItems![0], 0).customItems).toHaveLength(1);
    const parsed = parseDmData(JSON.stringify({ ...s2.data, customItems: [...s2.data.customItems!, { id: 'b' }, { id: '', name: 'x' }, 'junk'] }));
    expect(parsed.ok && parsed.data.customItems?.map((i) => i.id)).toEqual(['a']);
    const old = parseDmData(JSON.stringify(base));
    expect(old.ok && 'customItems' in old.data).toBe(false);
  });
});
