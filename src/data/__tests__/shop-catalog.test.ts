import { describe, it, expect } from 'vitest';
import {
  ATTRIBUTION,
  REFERENCE_TABLES,
  SHOPS,
  SHOP_ITEMS,
  SOURCE_ISSUES,
  type PriceCell,
  type ShopId,
} from '../shop-catalog';

/**
 * Row counts taken from the rendered PDF pages ("D&D Shop Catalog, V-1.8.pdf"),
 * recorded in .agents/tasks/shop-price-lookup/data-verification.md. Kept here so a
 * later edit cannot silently drop rows.
 */
const EXPECTED_ROW_COUNTS: Record<ShopId, number> = {
  'blacksmith-armory': 59,
  'fletcher-bowyer': 10,
  leatherworker: 10,
  'temple-faith-supplies': 39,
  'book-prices': 6,
  'general-store': 43,
  'adventuring-supplies': 77,
  'water-side-theme': 5,
  'magical-theme': 8,
  'shady-dealer-theme': 15,
  'art-and-games-theme': 21,
  'tailor-textiles': 18,
  transportation: 28,
  'jeweler-stonecutter': 75,
  'potion-shop': 23,
  'arcane-shop': 36,
  'meals-and-inn-prices': 41,
  'market-produce': 49,
  'high-end-clothing': 39,
  'custom-armor-parts': 18,
  'special-crafting-materials': 26,
  'tattoo-shop': 39,
};

const UNIT_CP: Record<string, number> = { gp: 100, sp: 10, cp: 1 };

function parseCp(text: string): number | undefined {
  const m = /^(\d[\d,]*(?:\.\d+)?)\s?(gp|sp|cp)$/i.exec(text);
  if (!m) return undefined;
  const v = parseFloat(m[1].replace(/,/g, '')) * UNIT_CP[m[2].toLowerCase()];
  return Number.isInteger(v) ? v : undefined;
}

function cells(): PriceCell[] {
  return SHOP_ITEMS.flatMap((i) => [i.normal, i.cheap, i.expensive]).filter((c): c is PriceCell => c !== null);
}

describe('shop catalog data (D&D Shop Catalog V-1.8)', () => {
  it('has the expected number of rows per shop table', () => {
    const counts: Record<string, number> = {};
    for (const item of SHOP_ITEMS) counts[item.shop] = (counts[item.shop] ?? 0) + 1;
    expect(counts).toEqual(EXPECTED_ROW_COUNTS);
  });

  it('every shop in SHOPS has items and every item belongs to a known shop', () => {
    const ids = new Set(SHOPS.map((s) => s.id));
    expect(ids.size).toBe(SHOPS.length);
    expect([...ids].sort()).toEqual(Object.keys(EXPECTED_ROW_COUNTS).sort());
    for (const s of SHOPS) expect(SHOP_ITEMS.some((i) => i.shop === s.id)).toBe(true);
    for (const i of SHOP_ITEMS) expect(ids.has(i.shop)).toBe(true);
  });

  it('has unique item ids', () => {
    const ids = SHOP_ITEMS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('sets cp exactly for plain N gp / N sp / N cp cells, and it matches the printed text', () => {
    for (const c of cells()) {
      expect(c.cp, c.text).toBe(parseCp(c.text));
    }
    // text-only examples stay text-only
    const textOnly = cells().filter((c) => c.cp === undefined).map((c) => c.text);
    for (const t of ['See Spell', '(x0.75)', 'X4', '(n/a)', '+1 gp', 'CR% N.']) expect(textOnly).toContain(t);
  });

  it('stores key cells verbatim', () => {
    const byId = (id: string) => SHOP_ITEMS.find((i) => i.id === id)!;
    const studded = byId('blacksmith-armory-armor-light-armor-studded-leather');
    expect(studded.normal).toEqual({ text: '45 gp', cp: 4500 });
    expect([studded.limitedStock, studded.rural, studded.urban, studded.premium]).toEqual([false, null, null, 'yes']);
    const alms = byId('temple-faith-supplies-adventuring-gear-alms-box');
    expect([alms.rural, alms.urban, alms.premium]).toEqual(['clergy', 'clergy', 'clergy']);
    const glamor = SHOP_ITEMS.find((i) => i.shop === 'tattoo-shop' && i.section.includes('Glamor Ink (Choice Varies)') && i.name === 'Large')!;
    expect(glamor.cheap).toEqual({ text: '2800 gp', cp: 280000 });
  });

  it('has the availability tables and Creature Parts', () => {
    for (const id of [
      'spellcaster-availability',
      'gemstone-availability',
      'potion-availability',
      'scroll-availability',
      'tattoo-availability',
      'creature-parts',
    ]) {
      const t = REFERENCE_TABLES.find((r) => r.id === id);
      expect(t, id).toBeDefined();
      expect(t!.rows.length).toBeGreaterThan(0);
      for (const row of t!.rows) expect(row.length).toBe(t!.columns.length);
    }
    expect(REFERENCE_TABLES.find((r) => r.id === 'tattoo-availability')!.rows).toHaveLength(46);
    expect(REFERENCE_TABLES.find((r) => r.id === 'creature-parts')!.rows).toHaveLength(5);
  });

  it('records Hard Sell and Selling Cap lines', () => {
    const adv = SHOPS.find((s) => s.id === 'adventuring-supplies')!;
    expect(adv.hardSell).toEqual({ normal: '750 gp', cheap: '562 gp', expensive: '1125' });
    expect(adv.sellingCap?.expensive).toBe('2260 gp');
    expect(adv.tradeGoods).toBe(true);
  });

  it('names all three authors in ATTRIBUTION and says it is not official', () => {
    for (const a of ['/u/jrobharing', '/u/Inalisk', '/u/Shinotama']) expect(ATTRIBUTION).toContain(a);
    expect(ATTRIBUTION).toMatch(/not official/i);
  });

  it('lists the source issues without correcting them', () => {
    const find = (shop: string, name: string, field: string, sec?: string) =>
      SOURCE_ISSUES.find(
        (i) =>
          i.shop === shop &&
          i.field === field &&
          i.itemId &&
          SHOP_ITEMS.find((x) => x.id === i.itemId)!.name === name &&
          (!sec || SHOP_ITEMS.find((x) => x.id === i.itemId)!.section.includes(sec)),
      );
    expect(find('book-prices', 'Uncommon, Hard Bound', 'cheap')?.printed).toBe('14 sp');
    expect(find('tattoo-shop', 'Large', 'cheap', 'Glamor Ink (Choice Varies)')?.printed).toBe('2800 gp');
    expect(find('custom-armor-parts', 'Boots', 'row')?.printed).toBe('1 gp 3 gp 6 gp');
    expect(find('tattoo-shop', 'Small', 'cheap', 'Beastial Ink')?.printed).toBe('163 gp');
    for (const i of SOURCE_ISSUES) {
      if (i.itemId) expect(SHOP_ITEMS.some((x) => x.id === i.itemId), i.itemId).toBe(true);
    }
    // the data keeps the printed (wrong) value
    const hard = SHOP_ITEMS.find((i) => i.shop === 'book-prices' && i.name === 'Uncommon, Hard Bound')!;
    expect(hard.cheap?.text).toBe('14 sp');
  });
});
