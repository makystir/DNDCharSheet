import { describe, it, expect } from 'vitest';
import { SHOP_ITEMS, type ShopItem } from '../../data/shop-catalog';
import { EMPTY_SHOP_FILTER, filterShopItems, formatLocaleMarks, isAvailableInLocale, searchHaystack, sortItems, type ShopItemFilter } from '../dm-shop-prices';

const f = (over: Partial<ShopItemFilter>): ShopItem[] => filterShopItems(SHOP_ITEMS, { ...EMPTY_SHOP_FILTER, ...over });
const mk = (over: Partial<ShopItem>): ShopItem => ({
  id: 'x', shop: 'general-store', section: [], name: 'Thing', normal: null, cheap: null, expensive: null,
  limitedStock: false, rural: null, urban: null, premium: null, ...over,
});

describe('filterShopItems', () => {
  it('returns every item for an empty filter', () => {
    expect(f({})).toHaveLength(SHOP_ITEMS.length);
  });

  it('matches all query words in any order, case-insensitively, across name, section and shop', () => {
    const a = f({ query: 'chain mail' });
    expect(a.length).toBeGreaterThan(0);
    expect(f({ query: 'MAIL chain' }).map((i) => i.id)).toEqual(a.map((i) => i.id));
    expect(a.every((i) => i.name.toLowerCase().includes('chain') || searchHaystack(i).includes('chain'))).toBe(true);
    expect(f({ query: 'chain blacksmith heavy' }).some((i) => i.name === 'Chain Mail')).toBe(true);
    expect(f({ query: 'zzzz-no-such-item' })).toEqual([]);
  });

  it('filters by shop and treats an unknown shop as no filter', () => {
    const r = f({ shop: 'blacksmith-armory' });
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((i) => i.shop === 'blacksmith-armory')).toBe(true);
    expect(f({ shop: 'nope' })).toHaveLength(SHOP_ITEMS.length);
  });

  it.each(['rural', 'urban', 'premium'] as const)('filters by the %s locale', (locale) => {
    const r = f({ locale });
    expect(r.length).toBeGreaterThan(0);
    expect(r.length).toBeLessThan(SHOP_ITEMS.length);
    expect(r.every((i) => i[locale] !== null || (i.rural === null && i.urban === null && i.premium === null))).toBe(true);
  });

  it('puts Studded Leather in the Blacksmith/Armory under Premium only', () => {
    const q = { query: 'studded leather', shop: 'blacksmith-armory' };
    expect(f({ ...q, locale: 'premium' })).toHaveLength(1);
    expect(f({ ...q, locale: 'rural' })).toHaveLength(0);
  });

  it('keeps rows that print no locale mark when a locale is chosen', () => {
    const items = [mk({ id: 'u', name: 'Unmarked' }), mk({ id: 'r', name: 'Rural only', rural: 'yes' })];
    expect(filterShopItems(items, { ...EMPTY_SHOP_FILTER, locale: 'urban' }).map((i) => i.id)).toEqual(['u']);
    expect(filterShopItems(items, { ...EMPTY_SHOP_FILTER, locale: 'rural' }).map((i) => i.id)).toEqual(['u', 'r']);
  });

  it('keeps the Temple clergy mark under its locale', () => {
    const clergy = SHOP_ITEMS.find((i) => i.rural === 'clergy' || i.urban === 'clergy' || i.premium === 'clergy');
    expect(clergy).toBeDefined();
    const loc = (['rural', 'urban', 'premium'] as const).find((l) => clergy![l] === 'clergy')!;
    expect(f({ shop: clergy!.shop, locale: loc }).some((i) => i.id === clergy!.id)).toBe(true);
  });

  it('hides items with no price for the chosen tier', () => {
    const noExpensive = SHOP_ITEMS.find((i) => i.expensive === null);
    expect(noExpensive).toBeDefined();
    expect(f({ tier: 'expensive' }).some((i) => i.id === noExpensive!.id)).toBe(false);
    expect(f({ tier: 'expensive' }).every((i) => i.expensive !== null)).toBe(true);
  });

  it('keeps only limited stock items with limitedOnly', () => {
    const r = f({ limitedOnly: true });
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((i) => i.limitedStock)).toBe(true);
  });

  it('combines filters', () => {
    const r = f({ query: 'chain', shop: 'blacksmith-armory', limitedOnly: true, tier: 'cheap' });
    expect(r.map((i) => i.name)).toContain('Chain Mail');
  });
});

describe('sortItems', () => {
  it('sorts by name and does not mutate the input', () => {
    const input = [mk({ id: 'b', name: 'Bell' }), mk({ id: 'a', name: 'Anvil' })];
    expect(sortItems(input, 'name').map((i) => i.name)).toEqual(['Anvil', 'Bell']);
    expect(input[0].name).toBe('Bell');
  });

  it('sorts by the tier price with text-only cells last', () => {
    const input = [
      mk({ id: 'p', name: 'Percent', normal: { text: 'CR% 5' } }),
      mk({ id: 'hi', name: 'Hi', normal: { text: '5 gp', cp: 500 } }),
      mk({ id: 'lo', name: 'Lo', normal: { text: '3 sp', cp: 30 } }),
      mk({ id: 'none', name: 'None' }),
    ];
    expect(sortItems(input, 'price').map((i) => i.id)).toEqual(['lo', 'hi', 'none', 'p']);
    const t = [mk({ id: 'a', name: 'A', normal: { text: '1 gp', cp: 100 }, expensive: { text: '9 gp', cp: 900 } }),
      mk({ id: 'b', name: 'B', normal: { text: '2 gp', cp: 200 }, expensive: { text: '3 gp', cp: 300 } })];
    expect(sortItems(t, 'price', 'expensive').map((i) => i.id)).toEqual(['b', 'a']);
  });
});

describe('formatLocaleMarks', () => {
  it('lists limited stock and each locale', () => {
    expect(formatLocaleMarks(mk({ limitedStock: true, rural: 'yes', premium: 'yes' }))).toEqual(['Limited stock', 'Rural', 'Premium']);
    expect(formatLocaleMarks(mk({}))).toEqual([]);
  });

  it('labels the clergy mark', () => {
    expect(formatLocaleMarks(mk({ urban: 'clergy' }))).toEqual(['Urban: clergy/devout only']);
  });
});

describe('isAvailableInLocale', () => {
  it('is true for a locale the item is marked for, including the clergy mark', () => {
    expect(isAvailableInLocale(mk({ urban: 'yes' }), 'urban')).toBe(true);
    expect(isAvailableInLocale(mk({ premium: 'clergy' }), 'premium')).toBe(true);
  });
  it('is true for an item with no mark in any locale', () => {
    for (const l of ['rural', 'urban', 'premium'] as const) expect(isAvailableInLocale(mk({}), l)).toBe(true);
  });
  it('is false for an item marked only for other locales', () => {
    expect(isAvailableInLocale(mk({ urban: 'yes' }), 'rural')).toBe(false);
    expect(isAvailableInLocale(mk({ premium: 'yes' }), 'urban')).toBe(false);
  });
});