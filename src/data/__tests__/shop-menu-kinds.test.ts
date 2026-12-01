import { describe, it, expect } from 'vitest';
import { REFERENCE_TABLES, SHOPS, SHOP_ITEMS } from '../shop-catalog';
import { SHOP_TYPES } from '../dm-flavor-tables';
import { RANDOM_SHOPS_RAW } from '../dmg-tavern-shop';
import { parseRawTable } from '../../logic/dmg-generators';
import { eligibleItems } from '../../logic/dm-shop-menu';
import { DMG_SHOP_KIND, MENU_SIZE, MENU_SOURCES, TAVERN_SOURCE, THEMES, type MenuSource } from '../shop-menu-kinds';

const sources: Array<[string, MenuSource]> = [
  ...Object.entries(MENU_SOURCES).flatMap(([k, s]) => (s ? [[k, s] as [string, MenuSource]] : [])),
  ['tavern', TAVERN_SOURCE],
];

describe('shop menu kinds (T1: configuration matches the catalog)', () => {
  it('has a MENU_SOURCES key for every SHOP_TYPES id and no others', () => {
    expect(Object.keys(MENU_SOURCES).sort()).toEqual(SHOP_TYPES.map((t) => t.id).sort());
  });

  it('maps curios to no menu and every other kind to a source', () => {
    expect(MENU_SOURCES.curios).toBeNull();
    expect(sources).toHaveLength(SHOP_TYPES.length);
  });

  it.each(sources)('%s: shop, sections, full sections and reference tables exist in the catalog', (_kind, s) => {
    expect(SHOPS.some((x) => x.id === s.shop)).toBe(true);
    const rows = SHOP_ITEMS.filter((i) => i.shop === s.shop);
    for (const path of s.sections ?? []) {
      expect(rows.some((i) => path.every((part, n) => i.section[n] === part))).toBe(true);
    }
    for (const heading of s.fullSections ?? []) {
      expect(rows.some((i) => i.section[0] === heading)).toBe(true);
    }
    for (const id of s.referenceTables ?? []) {
      expect(REFERENCE_TABLES.some((t) => t.id === id)).toBe(true);
    }
  });

  it.each(sources)('%s: gives a non-empty menu pool at Urban / Normal', (_kind, s) => {
    expect(eligibleItems(s, 'urban', 'normal').length).toBeGreaterThan(0);
  });

  it('lists four themes that exist in the catalog', () => {
    expect(THEMES).toHaveLength(4);
    for (const t of THEMES) expect(SHOPS.some((x) => x.id === t.id)).toBe(true);
  });

  it('maps every DMG Random Shops type (and only those), to known kinds', () => {
    const types = parseRawTable(RANDOM_SHOPS_RAW).map((r) => r.text);
    expect(Object.keys(DMG_SHOP_KIND).sort()).toEqual([...types].sort());
    for (const v of Object.values(DMG_SHOP_KIND)) {
      if (v) expect(MENU_SOURCES[v.kind]).toBeTruthy();
    }
    expect(Object.values(DMG_SHOP_KIND).filter((v) => v === null)).toHaveLength(10);
  });

  it('has stock sizes that grow with the locale', () => {
    expect(MENU_SIZE.rural).toBeLessThan(MENU_SIZE.urban);
    expect(MENU_SIZE.urban).toBeLessThan(MENU_SIZE.premium);
  });

  it('gives the 7 new shop types name words', () => {
    for (const id of ['leather', 'temple', 'adventuring', 'arcane', 'clothier', 'tattoo', 'market']) {
      const t = SHOP_TYPES.find((x) => x.id === id);
      expect(t?.nouns.length).toBeGreaterThan(0);
      expect(t?.words.length).toBeGreaterThan(0);
    }
  });
});
