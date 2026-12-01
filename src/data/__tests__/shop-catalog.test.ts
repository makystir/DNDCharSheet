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
    expect(glamor.cheap).toEqual({ text: '280 gp', cp: 28000, original: '2800 gp' });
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
    expect(adv.hardSell).toEqual({ normal: '750 gp', cheap: '562 gp', expensive: '1125 gp', original: { expensive: '1125' } });
    expect(adv.sellingCap?.expensive).toBe('2250 gp');
    expect(adv.sellingCap?.original).toEqual({ expensive: '2260 gp' });
    expect(adv.tradeGoods).toBe(true);
  });

  it('names all three authors in ATTRIBUTION and says it is not official', () => {
    for (const a of ['/u/jrobharing', '/u/Inalisk', '/u/Shinotama']) expect(ATTRIBUTION).toContain(a);
    expect(ATTRIBUTION).toMatch(/not official/i);
  });

  it('resolves every source issue as corrected, flagged or accepted (77 = 76 recorded + 1 found in the second pass; all flagged items decided)', () => {
    const count = (r: string) => SOURCE_ISSUES.filter((i) => i.resolution === r).length;
    expect(SOURCE_ISSUES).toHaveLength(77);
    expect(count('corrected')).toBe(21);
    expect(count('flagged')).toBe(0);
    expect(count('accepted')).toBe(56);
    for (const i of SOURCE_ISSUES) {
      expect(i.resolutionNote.length, i.item).toBeGreaterThan(10);
      if (i.resolution === 'corrected') expect(i.corrected, i.item).toBeDefined();
      if (i.resolution === 'flagged') expect(i.candidates?.length, i.item).toBeGreaterThan(0);
      if (i.itemId) expect(SHOP_ITEMS.some((x) => x.id === i.itemId), i.itemId).toBe(true);
    }
  });
  it('stores corrected price cells with the printed text preserved and cp following the corrected value', () => {
    const find = (id: string) => SHOP_ITEMS.find((i) => i.id === id)!;
    const expectCell = (id: string, tier: 'normal' | 'cheap' | 'expensive', text: string, cp: number | undefined, original: string) =>
      expect(find(id)[tier], `${id} ${tier}`).toEqual(cp === undefined ? { text, original } : { text, cp, original });
    expectCell('book-prices-uncommon-hard-bound', 'cheap', '14 gp', 1400, '14 sp');
    expectCell('tattoo-shop-specialty-inks-price-per-size-glamor-ink-choice-varies-large', 'cheap', '280 gp', 28000, '2800 gp');
    expectCell('custom-armor-parts-custom-armor-parts-boots', 'normal', '4 gp', 400, '1 gp');
    expectCell('temple-faith-supplies-adventuring-gear-lantern-hooded', 'cheap', '3 gp', 300, '3 sp');
    expectCell('temple-faith-supplies-adventuring-gear-lantern-hooded', 'expensive', '8 gp', 800, '8 sp');
    expectCell('jeweler-stonecutter-services-stonecutting-value', 'expensive', '(n/a)', undefined, '(na/)');
    expectCell('transportation-tack-drawn-vehicles-stabling-per-day', 'cheap', '3 sp', 30, '3 gp');
    expectCell('transportation-tack-drawn-vehicles-stabling-per-day', 'expensive', '8 sp', 80, '8 gp');
    expectCell('tattoo-shop-specialty-inks-price-per-size-beastial-ink-small', 'cheap', '88 gp', 8800, '163 gp');
    const darkwoodId = SHOP_ITEMS.find((i) => i.shop === 'special-crafting-materials' && i.name === 'Darkwood')!.id;
    expectCell(darkwoodId, 'expensive', '200 gp', 20000, '300 gp');
    const leather = SHOP_ITEMS.find((i) => i.shop === 'high-end-clothing' && i.name === 'Leather (Basic)')!;
    expect(leather.cheap).toEqual({ text: '3 gp', cp: 300, original: '3 sp' });
    // every correction keeps its printed value, and a corrected cell differs from it
    const corrected = SHOP_ITEMS.flatMap((i) => [i.normal, i.cheap, i.expensive]).filter((c) => c?.original !== undefined);
    expect(corrected).toHaveLength(12);
    for (const c of corrected) expect(c!.original).not.toBe(c!.text);
    // corrected prices now respect Cheap <= Normal <= Expensive wherever all three are numeric
    for (const i of SHOP_ITEMS) {
      const [a, b, c] = [i.cheap?.cp, i.normal?.cp, i.expensive?.cp];
      if (a !== undefined && b !== undefined && c !== undefined) expect(a <= b && b <= c, i.id).toBe(true);
    }
  });
  it('stores corrected names and headings with the printed spelling preserved', () => {
    const named = (id: string) => SHOP_ITEMS.find((i) => i.id === id)!;
    const shawm = named('art-and-games-theme-tools-musical-instrument-shawn');
    expect([shawm.name, shawm.originalName]).toEqual(['Shawm', 'Shawn']);
    const orich = named('special-crafting-materials-name-per-unit-price-orichalum');
    expect([orich.name, orich.originalName]).toEqual(['Orichalcum', 'Orichalum']);
    expect(named('jeweler-stonecutter-1000-gp-gemstones-fire-opal-firey-red').name).toBe('Fire opal (Fiery red)');
    expect(named('jeweler-stonecutter-1000-gp-gemstones-fire-opal-firey-red').originalName).toBe('Fire opal (Firey red)');
    expect(named('meals-and-inn-prices-typical-breakfast-options-merchant-omelet-your-way').originalName).toBe('Omelet \u201cyour\u2019 Way');
    const small = named('tattoo-shop-specialty-inks-price-per-size-beastial-ink-small');
    expect(small.section[1]).toBe('Bestial Ink');
    expect(small.originalSection?.[1]).toBe('Beastial Ink');
    for (const t of REFERENCE_TABLES.filter((r) => r.corrections)) {
      for (const x of t.corrections!) {
        expect(JSON.stringify(t.rows)).toContain(x.corrected);
        expect(JSON.stringify(t.rows)).not.toContain(x.original);
      }
    }
    expect(REFERENCE_TABLES.flatMap((r) => r.corrections ?? []).map((x) => x.corrected).sort()).toEqual(['Less than twenty 10gp gemstones,', 'Telekinesis']);
  });
  it('records the printed text of corrected rows exactly and leaves no-op rows as accepted', () => {
    const tk = SOURCE_ISSUES.find((i) => i.printed === 'Telekenisis')!;
    expect(tk.resolution).toBe('corrected');
    expect(tk.corrected).toBe('Telekinesis');
    const boots = SOURCE_ISSUES.filter((i) => i.itemId === 'custom-armor-parts-custom-armor-parts-boots');
    expect(boots.filter((i) => i.resolution === 'corrected').map((i) => i.field)).toEqual(['row']);
    expect(boots.filter((i) => i.resolution === 'accepted').map((i) => i.field).sort()).toEqual(['cheap', 'expensive']);
    const b = SHOP_ITEMS.find((i) => i.id === 'custom-armor-parts-custom-armor-parts-boots')!;
    expect(b.cheap?.original).toBeUndefined();
    expect(b.expensive?.original).toBeUndefined();
  });
  it('records the decisions on the formerly flagged items', () => {
    const item = (id: string) => SHOP_ITEMS.find((i) => i.id === id)!;
    const issues = (id: string) => SOURCE_ISSUES.filter((i) => i.itemId === id);
    // Stabling, Beastial Ink Small and Darkwood: corrected, printed values kept (checked in the corrected-cells test)
    const stabling = item('transportation-tack-drawn-vehicles-stabling-per-day');
    expect(stabling.normal).toEqual({ text: '5 sp', cp: 50 });
    expect(issues(stabling.id).map((i) => i.resolution)).toEqual(['corrected', 'corrected']);
    expect(issues('tattoo-shop-specialty-inks-price-per-size-beastial-ink-small').map((i) => i.resolution)).toEqual(['corrected']);
    const darkwood = SHOP_ITEMS.find((i) => i.shop === 'special-crafting-materials' && i.name === 'Darkwood')!;
    expect(darkwood.cheap).toEqual({ text: '60 gp', cp: 6000 });
    expect(issues(darkwood.id).map((i) => i.resolution)).toEqual(['accepted', 'corrected']);
    // Stonecutting: 0.25 read as a multiplier of the gem value, printed text kept, no copper sort value
    const stone = item('jeweler-stonecutter-services-stonecutting-value');
    expect(stone.normal?.text).toBe('x0.25 of gem value');
    expect(stone.normal?.original).toBe('0.25');
    expect(stone.normal?.cp).toBeUndefined();
    expect(issues(stone.id).find((i) => i.field === 'normal')?.resolution).toBe('accepted');
    // Abacus in the Arcane Shop: blank prices, treated as not sold here, nothing copied from the General Store
    const abacus = item('arcane-shop-adventuring-gear-abacus');
    expect([abacus.normal, abacus.cheap, abacus.expensive]).toEqual([null, null, null]);
    expect(abacus.note).toMatch(/not sold here/i);
    expect(issues(abacus.id).map((i) => i.resolution)).toEqual(['accepted']);
    // Component Pouch (Arcane Shop), Buffalo Ribeye, Sahuagin Caviar: availability unknown, accepted, no marks
    for (const id of [
      'arcane-shop-adventuring-gear-component-pouch',
      'meals-and-inn-prices-typical-dinner-options-noble-buffalo-ribeye',
      'meals-and-inn-prices-typical-dinner-options-noble-sahuagin-caviar',
    ]) {
      const it = item(id);
      expect([it.rural, it.urban, it.premium], id).toEqual([null, null, null]);
      expect(issues(id).map((i) => i.resolution), id).toEqual(['accepted']);
    }
    // Potion Shop: no Selling Cap line is added
    expect(SHOPS.find((s) => s.id === 'potion-shop')!.sellingCap).toBeUndefined();
    expect(SOURCE_ISSUES.find((i) => i.shop === 'potion-shop' && i.field === 'sellingCap')?.resolution).toBe('accepted');
  });
  it('adds the missing unit to every Hard Sell Expensive amount and keeps the printed amount', () => {
    const withHardSell = SHOPS.filter((s) => s.hardSell);
    expect(withHardSell).toHaveLength(10);
    for (const s of withHardSell) {
      expect(s.hardSell!.expensive, s.id).toMatch(/^\d+ gp$/);
      expect(s.hardSell!.original?.expensive, s.id).toBe(s.hardSell!.expensive.replace(' gp', ''));
    }
    expect(SHOPS.find((s) => s.id === 'arcane-shop')!.sellingCap).toEqual({
      normal: '1500 gp',
      cheap: '1125 gp',
      expensive: '2250 gp',
      original: { expensive: '2260 gp' },
    });
  });
});
