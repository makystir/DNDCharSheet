import { describe, it, expect, vi } from 'vitest';
import { ATTRIBUTION, SHOP_ITEMS, type ShopItem } from '../../data/shop-catalog';
import { SHOP_TYPES } from '../../data/dm-flavor-tables';
import { LIMITED_STOCK_WEIGHT, MENU_SIZE, MENU_SOURCES, TAVERN_SOURCE, THEMES, type MenuLocale, type MenuTier } from '../../data/shop-menu-kinds';
import { displayHeading, isAvailableInLocale } from '../dm-shop-prices';
import { createSeededRng } from '../random';
import {
  canReplaceMenuItem,
  eligibleItems,
  eligibleThemeItems,
  generateShopMenu,
  groupMenu,
  kindForDmgType,
  menuKindIds,
  menuSize,
  menuSourceFor,
  menuText,
  noMenu,
  NO_MENU_TEXT,
  replaceMenuItem,
  resolveShopChoices,
  tierPrice,
  type ResolvedMenuOptions,
  type ShopMenu,
} from '../dm-shop-menu';

const LOCALES: MenuLocale[] = ['rural', 'urban', 'premium'];
const TIERS: MenuTier[] = ['cheap', 'normal', 'expensive'];
const KINDS = [...menuKindIds(), 'tavern'];
const opts = (locale: MenuLocale = 'urban', tier: MenuTier = 'normal', theme: ResolvedMenuOptions['theme'] = ''): ResolvedMenuOptions => ({
  locale,
  tier,
  theme,
});
const item = (id: string): ShopItem => SHOP_ITEMS.find((i) => i.id === id)!;
const itemsOf = (m: ShopMenu): ShopItem[] => m.entries.map((e) => item(e.itemId));
const countingRng = (seed: number) => {
  const r = createSeededRng(seed);
  const fn = vi.fn(() => r());
  return fn;
};

describe('T2 kind selection', () => {
  it('has a source for every SHOP_TYPES id except curios', () => {
    for (const t of SHOP_TYPES) {
      if (t.id === 'curios') expect(menuSourceFor(t.id)).toBeNull();
      else expect(menuSourceFor(t.id)).not.toBeNull();
    }
    expect(menuSourceFor('tavern')).toBe(TAVERN_SOURCE);
    expect(menuKindIds()).not.toContain('curios');
    expect(menuKindIds()).not.toContain('tavern');
  });

  it('returns no menu for curios and draws nothing', () => {
    const rng = countingRng(1);
    const m = generateShopMenu(rng, 'curios', opts());
    expect(m.empty).toBe('no-catalog-shop');
    expect(m.entries).toEqual([]);
    expect(rng).not.toHaveBeenCalled();
    expect(noMenu('').empty).toBe('no-catalog-shop');
    expect(NO_MENU_TEXT).toMatch(/no price menu/);
  });

  it('narrows armorer, weapons, baker and stable to their sections', () => {
    for (let s = 1; s <= 20; s++) {
      for (const locale of LOCALES) {
        const armor = itemsOf(generateShopMenu(createSeededRng(s), 'armorer', opts(locale)));
        expect(armor.every((i) => i.shop === 'blacksmith-armory' && i.section[0] === 'Armor')).toBe(true);
        const weapons = itemsOf(generateShopMenu(createSeededRng(s), 'weapons', opts(locale)));
        expect(weapons.every((i) => i.section[0] === 'Weapons')).toBe(true);
        const baker = itemsOf(generateShopMenu(createSeededRng(s), 'baker', opts(locale)));
        expect(baker.every((i) => i.shop === 'market-produce' && i.section[1] === 'Baked Goods \u2013 Per Item')).toBe(true);
        const stable = itemsOf(generateShopMenu(createSeededRng(s), 'stable', opts(locale)));
        expect(stable.every((i) => i.section[0] !== 'Waterborne Vehicles')).toBe(true);
      }
    }
  });

  it('resolves Random choices in a fixed draw order: kind, locale, tier', () => {
    const a = resolveShopChoices(createSeededRng(5), 'random', { locale: 'random', tier: 'random' });
    const b = resolveShopChoices(createSeededRng(5), 'random', { locale: 'random', tier: 'random' });
    expect(a).toEqual(b);
    expect(menuSourceFor(a.kindId)).not.toBeNull();
    const rng = countingRng(5);
    resolveShopChoices(rng, 'smith', { locale: 'urban', tier: 'cheap' });
    expect(rng).not.toHaveBeenCalled();
    const rng3 = countingRng(5);
    resolveShopChoices(rng3, 'random', { locale: 'random', tier: 'random' });
    expect(rng3).toHaveBeenCalledTimes(3);
  });

  it('treats unknown locale and tier as the defaults', () => {
    const r = resolveShopChoices(createSeededRng(1), 'smith', { locale: 'nowhere' as MenuLocale, tier: 'free' as MenuTier });
    expect(r.options).toEqual({ locale: 'urban', tier: 'normal', theme: '' });
  });

  it('clears the theme for a kind that takes none, including a Random roll', () => {
    expect(resolveShopChoices(createSeededRng(1), 'smith', { locale: 'urban', tier: 'normal', theme: 'magical-theme' }).options.theme).toBe('');
    expect(resolveShopChoices(createSeededRng(1), 'general', { locale: 'urban', tier: 'normal', theme: 'magical-theme' }).options.theme).toBe('magical-theme');
    expect(resolveShopChoices(createSeededRng(1), 'general', { locale: 'urban', tier: 'normal', theme: 'bogus' as never }).options.theme).toBe('');
    let sawNonThemeable = false;
    for (let s = 1; s <= 60; s++) {
      const r = resolveShopChoices(createSeededRng(s), 'random', { locale: 'urban', tier: 'normal', theme: 'magical-theme' });
      if (!MENU_SOURCES[r.kindId]?.themeable) {
        sawNonThemeable = true;
        expect(r.options.theme).toBe('');
      }
    }
    expect(sawNonThemeable).toBe(true);
    const m = generateShopMenu(createSeededRng(3), 'smith', opts('urban', 'normal', 'magical-theme'));
    expect(m.options.theme).toBe('');
    expect(m.entries.every((e) => !e.theme)).toBe(true);
  });

  it('maps the 10 DMG types that have a catalog shop and returns null for the other 10', () => {
    const mapped: Record<string, { kind: string; nearest?: boolean }> = {
      Apothecary: { kind: 'apothecary' },
      Armorer: { kind: 'armorer' },
      Smithy: { kind: 'smith' },
      Jeweler: { kind: 'jeweler' },
      Tailor: { kind: 'tailor' },
      Weaver: { kind: 'tailor', nearest: true },
      Bookstore: { kind: 'books' },
      Grocer: { kind: 'market', nearest: true },
      Delicatessen: { kind: 'market', nearest: true },
      Baker: { kind: 'baker', nearest: true },
    };
    for (const [type, want] of Object.entries(mapped)) {
      expect(kindForDmgType(type)).toEqual(want);
      expect(kindForDmgType(`  ${type.toUpperCase()} `)).toEqual(want);
    }
    for (const t of ['Pawnshop', 'Undertaker', 'Moneylender', 'Potter', 'Chandler', 'Carpenter', 'Mapmaker', 'Ropemaker', 'Mason', 'Scribe']) {
      expect(kindForDmgType(t)).toBeNull();
    }
    expect(kindForDmgType('Nonsense')).toBeNull();
  });

  it('marks a menu nearest from the source or from the DMG mapping', () => {
    expect(generateShopMenu(createSeededRng(1), 'apothecary', opts()).nearest).toBe(true);
    expect(generateShopMenu(createSeededRng(1), 'tailor', opts()).nearest).toBe(false);
    expect(generateShopMenu(createSeededRng(1), 'tailor', opts(), { nearest: true }).nearest).toBe(true);
  });
});

describe('T3 locale and tier filtering', () => {
  it('lists only rows sold in the locale and priced in the tier, for every kind', () => {
    for (const kind of KINDS) {
      for (const locale of LOCALES) {
        for (const tier of TIERS) {
          const m = generateShopMenu(createSeededRng(11), kind, opts(locale, tier));
          for (const i of itemsOf(m)) {
            expect(isAvailableInLocale(i, locale)).toBe(true);
            expect(tierPrice(i, tier)).not.toBeNull();
          }
        }
      }
    }
  });

  it('has nothing for High End Clothing in the Rural locale', () => {
    const m = generateShopMenu(createSeededRng(1), 'clothier', opts('rural'));
    expect(m.empty).toBe('none-in-locale-and-tier');
    expect(m.entries).toEqual([]);
    expect(generateShopMenu(createSeededRng(1), 'clothier', opts('urban')).entries.length).toBeGreaterThan(0);
  });

  it('never offers a tier the catalog prints as (n/a) or leaves blank', () => {
    const blank = SHOP_ITEMS.filter((i) => TIERS.some((t) => tierPrice(i, t) === null));
    expect(blank.length).toBeGreaterThan(0);
    for (const i of blank) {
      for (const tier of TIERS) {
        if (tierPrice(i, tier) !== null) continue;
        for (const locale of LOCALES) {
          for (const kind of KINDS) {
            const src = menuSourceFor(kind)!;
            expect(eligibleItems(src, locale, tier).some((x) => x.id === i.id)).toBe(false);
          }
          for (const t of THEMES) expect(eligibleThemeItems(t.id, locale, tier).some((x) => x.id === i.id)).toBe(false);
        }
      }
    }
    expect(SHOP_ITEMS.find((i) => i.id === 'arcane-shop-adventuring-gear-abacus')).toBeDefined();
    const arcane = menuSourceFor('arcane')!;
    for (const tier of TIERS) {
      expect(eligibleItems(arcane, 'urban', tier).some((i) => i.id === 'arcane-shop-adventuring-gear-abacus')).toBe(false);
    }
  });

  it('keeps clergy-only rows and unmarked rows', () => {
    const temple = menuSourceFor('temple')!;
    const clergy = SHOP_ITEMS.filter((i) => i.shop === 'temple-faith-supplies' && (i.rural === 'clergy' || i.urban === 'clergy' || i.premium === 'clergy'));
    expect(clergy.length).toBeGreaterThan(0);
    const c = clergy.find((i) => tierPrice(i, 'normal') && (['rural', 'urban', 'premium'] as const).some((l) => i[l] === 'clergy'))!;
    const loc = (['rural', 'urban', 'premium'] as const).find((l) => c[l] === 'clergy')!;
    expect(eligibleItems(temple, loc, 'normal').some((i) => i.id === c.id)).toBe(true);
    const unmarked = SHOP_ITEMS.filter((i) => i.shop === 'meals-and-inn-prices' && !i.rural && !i.urban && !i.premium && tierPrice(i, 'normal'));
    expect(unmarked.length).toBeGreaterThan(0);
    for (const l of LOCALES) {
      expect(eligibleItems(TAVERN_SOURCE, l, 'normal').some((i) => i.id === unmarked[0].id)).toBe(true);
    }
  });
});

describe('T3b price-range guarantee', () => {
  it('only ever shows the item own printed cell for the tier', () => {
    // Collect violations and assert once: a per-item expect() over ~100k items is what made this slow.
    const bad: string[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      for (const kind of KINDS) {
        for (const locale of LOCALES) {
          for (const tier of TIERS) {
            const m = generateShopMenu(createSeededRng(seed), kind, opts(locale, tier));
            for (const i of itemsOf(m)) {
              const shown = tierPrice(i, tier)!;
              const where = `////`;
              if (shown !== i[tier]) bad.push(`not own cell: ${where}`);
              if (![i.cheap, i.normal, i.expensive].includes(shown)) bad.push(`not a printed cell: ${where}`);
              if (i.cheap?.cp !== undefined && i.normal?.cp !== undefined && i.expensive?.cp !== undefined && shown.cp !== undefined) {
                if (!(i.cheap.cp <= shown.cp && shown.cp <= i.expensive.cp)) bad.push(`out of range: ${where}`);
              }
              if (/NaN/.test(shown.text)) bad.push(`NaN: ${where}`);
            }
          }
        }
      }
    }
    expect(bad.slice(0, 10)).toEqual([]);
  });  it('shows the corrected text and keeps the printed text reachable', () => {
    const stabling = item('transportation-tack-drawn-vehicles-stabling-per-day');
    expect(tierPrice(stabling, 'cheap')).toMatchObject({ text: '3 sp', original: '3 gp' });
  });
});

describe('T4 determinism', () => {
  it('gives the same menu for the same seed, kind and options', () => {
    for (const kind of KINDS) {
      const a = generateShopMenu(createSeededRng(9), kind, opts('premium', 'cheap'));
      const b = generateShopMenu(createSeededRng(9), kind, opts('premium', 'cheap'));
      expect(a).toEqual(b);
      expect(menuText(a, 'X')).toBe(menuText(b, 'X'));
    }
  });

  it('gives different menus for different seeds', () => {
    const ids = new Set<string>();
    for (let s = 1; s <= 10; s++) ids.add(generateShopMenu(createSeededRng(s), 'general', opts()).entries.map((e) => e.itemId).join());
    expect(ids.size).toBeGreaterThanOrEqual(2);
  });

  it('replaces deterministically and keeps the size and uniqueness', () => {
    const m = generateShopMenu(createSeededRng(4), 'smith', opts());
    const target = m.entries.find((e) => canReplaceMenuItem(m, e.itemId))!;
    const a = replaceMenuItem(createSeededRng(2), m, target.itemId);
    const b = replaceMenuItem(createSeededRng(2), m, target.itemId);
    expect(a).toEqual(b);
    expect(a.entries).toHaveLength(m.entries.length);
    expect(new Set(a.entries.map((e) => e.itemId)).size).toBe(a.entries.length);
    expect(a.entries.some((e) => e.itemId === target.itemId)).toBe(false);
    const order = a.entries.map((e) => SHOP_ITEMS.findIndex((i) => i.id === e.itemId));
    expect(order).toEqual([...order].sort((x, y) => x - y));
  });
});

describe('T5 menu shape', () => {
  it('computes the size from the locale, full sections and pool', () => {
    expect(menuSize('urban', 0, 100)).toBe(MENU_SIZE.urban);
    expect(menuSize('urban', 30, 100)).toBe(30);
    expect(menuSize('urban', 0, 5)).toBe(5);
    expect(menuSize('rural', 0, 100, { rural: 14, urban: 14, premium: 20 })).toBe(14);
  });

  it('has the expected length, no duplicates and catalog order for every kind and locale', () => {
    for (const kind of KINDS) {
      const src = menuSourceFor(kind)!;
      for (const locale of LOCALES) {
        const base = eligibleItems(src, locale, 'normal');
        if (base.length === 0) continue;
        const full = base.filter((i) => (src.fullSections ?? []).includes(i.section[0]));
        const m = generateShopMenu(createSeededRng(21), kind, opts(locale));
        expect(m.entries).toHaveLength(menuSize(locale, full.length, base.length, src.size));
        expect(new Set(m.entries.map((e) => e.itemId)).size).toBe(m.entries.length);
        const order = m.entries.map((e) => SHOP_ITEMS.findIndex((i) => i.id === e.itemId));
        expect(order).toEqual([...order].sort((x, y) => x - y));
      }
    }
  });

  it('always lists every eligible service row (Temple, Jeweler, Arcane) and room row (Tavern)', () => {
    for (const kind of ['temple', 'jeweler', 'arcane', 'tavern']) {
      const src = menuSourceFor(kind)!;
      for (const locale of LOCALES) {
        const full = eligibleItems(src, locale, 'normal').filter((i) => src.fullSections!.includes(i.section[0]));
        for (let s = 1; s <= 10; s++) {
          const ids = generateShopMenu(createSeededRng(s), kind, opts(locale)).entries.map((e) => e.itemId);
          for (const f of full) expect(ids).toContain(f.id);
        }
      }
    }
  });

  it('covers every meal group the locale sells in the tavern menu', () => {
    for (const locale of LOCALES) {
      const pool = eligibleItems(TAVERN_SOURCE, locale, 'normal').filter((i) => i.section[0] !== 'Room Prices, Inns/ Taverns');
      const groups = new Set(pool.map((i) => i.section.slice(0, 2).join('|')));
      if (locale === 'urban') expect(groups.size).toBe(9);
      for (let s = 1; s <= 10; s++) {
        const m = generateShopMenu(createSeededRng(s), 'tavern', opts(locale));
        const have = new Set(itemsOf(m).map((i) => i.section.slice(0, 2).join('|')));
        for (const g of groups) expect(have.has(g)).toBe(true);
      }
    }
  });

  it('covers armor, weapons, gear and tools in an Urban smith menu', () => {
    for (let s = 1; s <= 20; s++) {
      const tops = new Set(itemsOf(generateShopMenu(createSeededRng(s), 'smith', opts())).map((i) => i.section[0]));
      for (const t of ['Armor', 'Weapons', 'Adventuring Gear', 'Tools']) expect(tops.has(t)).toBe(true);
    }
  });

  it('caps theme items at ceil(size / 2) and leaves theme rows out of the fill', () => {
    const theme = eligibleThemeItems('water-side-theme', 'urban', 'normal');
    expect(theme.length).toBeGreaterThan(0);
    const src = menuSourceFor('general')!;
    const base = eligibleItems(src, 'urban', 'normal');
    for (let s = 1; s <= 20; s++) {
      const m = generateShopMenu(createSeededRng(s), 'general', opts('urban', 'normal', 'water-side-theme'));
      const themeEntries = m.entries.filter((e) => e.theme);
      const size = menuSize('urban', 0, base.length + theme.length);
      expect(themeEntries).toHaveLength(Math.min(Math.ceil(size / 2), theme.length));
      expect(themeEntries.every((e) => item(e.itemId).shop === 'water-side-theme')).toBe(true);
      expect(m.entries).toHaveLength(Math.min(size, base.length + themeEntries.length));
      expect(m.options.theme).toBe('water-side-theme');
    }
  });

  it('draws limited-stock items less often than the others', () => {
    const base = eligibleItems(menuSourceFor('general')!, 'urban', 'normal');
    const limited = new Set(base.filter((i) => i.limitedStock).map((i) => i.id));
    expect(limited.size).toBeGreaterThan(0);
    expect(limited.size).toBeLessThan(base.length);
    let limitedHits = 0;
    let otherHits = 0;
    for (let s = 1; s <= 2000; s++) {
      for (const e of generateShopMenu(createSeededRng(s), 'general', opts()).entries) {
        if (limited.has(e.itemId)) limitedHits++;
        else otherHits++;
      }
    }
    const limitedRate = limitedHits / limited.size;
    const otherRate = otherHits / (base.length - limited.size);
    expect(LIMITED_STOCK_WEIGHT).toBeLessThan(1);
    expect(limitedRate).toBeLessThan(otherRate);
  });
});

describe('replaceMenuItem', () => {
  it('never replaces a full-section item', () => {
    const m = generateShopMenu(createSeededRng(2), 'temple', opts());
    const service = itemsOf(m).find((i) => i.section[0] === 'Services')!;
    expect(canReplaceMenuItem(m, service.id)).toBe(false);
    expect(replaceMenuItem(createSeededRng(1), m, service.id)).toBe(m);
  });

  it('prefers the same group and returns the menu unchanged for an unlisted item', () => {
    const m = generateShopMenu(createSeededRng(6), 'smith', opts());
    const armor = itemsOf(m).find((i) => i.section[0] === 'Armor');
    if (armor && canReplaceMenuItem(m, armor.id)) {
      const next = replaceMenuItem(createSeededRng(1), m, armor.id);
      expect(itemsOf(next).filter((i) => i.section[0] === 'Armor')).toHaveLength(itemsOf(m).filter((i) => i.section[0] === 'Armor').length);
    }
    expect(replaceMenuItem(createSeededRng(1), m, 'no-such-item')).toBe(m);
    expect(canReplaceMenuItem(m, 'no-such-item')).toBe(false);
  });

  it('replaces a theme item from the theme table', () => {
    for (let s = 1; s <= 10; s++) {
      const m = generateShopMenu(createSeededRng(s), 'general', opts('urban', 'normal', 'art-and-games-theme'));
      const t = m.entries.find((e) => e.theme);
      if (!t || !canReplaceMenuItem(m, t.itemId)) continue;
      const next = replaceMenuItem(createSeededRng(s), m, t.itemId);
      const added = next.entries.find((e) => !m.entries.some((x) => x.itemId === e.itemId))!;
      expect(added.theme).toBe(true);
      expect(item(added.itemId).shop).toBe('art-and-games-theme');
      return;
    }
    throw new Error('no replaceable theme item found');
  });

  it('returns the menu unchanged when the whole pool is already listed', () => {
    const m = generateShopMenu(createSeededRng(1), 'books', opts('urban'));
    const all = eligibleItems(menuSourceFor('books')!, 'urban', 'normal');
    expect(m.entries).toHaveLength(all.length);
    expect(canReplaceMenuItem(m, m.entries[0].itemId)).toBe(false);
  });
});

describe('T6 output text', () => {
  it('ends with the attribution naming the three authors and says not official', () => {
    for (const kind of ['smith', 'tavern', 'apothecary']) {
      const text = menuText(generateShopMenu(createSeededRng(3), kind, opts()), 'Test Shop');
      expect(text.endsWith(ATTRIBUTION)).toBe(true);
    }
    expect(ATTRIBUTION).toContain('/u/jrobharing');
    expect(ATTRIBUTION).toContain('/u/Inalisk');
    expect(ATTRIBUTION).toContain('/u/Shinotama');
    expect(ATTRIBUTION).toMatch(/not official/);
  });

  it('prints a heading, prices as printed and the range', () => {
    const m = generateShopMenu(createSeededRng(3), 'temple', opts('urban', 'cheap'));
    const text = menuText(m, "Mira's Votive Shop");
    expect(text.split('\n')[0]).toBe("Menu: Mira's Votive Shop (Urban locale, Cheap prices)");
    const line = text.split('\n').find((l) => l.startsWith('- Cure Wounds (lvl 1)'));
    expect(line).toBe('- Cure Wounds (lvl 1): 7 gp (range 7 gp to 15 gp); limited stock');
    expect(text).not.toMatch(/\[\[/);
  });

  it('shows a clean market heading while the catalog keeps the printed one', () => {
    expect(displayHeading('Vendor/ Stand Items}')).toBe('Vendor/Stand Items');
    expect(displayHeading('Room Prices, Inns/ Taverns')).toBe('Room Prices, Inns/Taverns');
    expect(displayHeading('Two  spaces')).toBe('Two spaces');
    expect(SHOP_ITEMS.some((i) => i.section[0] === 'Vendor/ Stand Items}')).toBe(true);
    for (const kind of ['market', 'baker']) {
      const m = generateShopMenu(createSeededRng(3), kind, opts());
      const text = menuText(m, 'Stall');
      expect(groupMenu(m).some((g) => g.heading === 'Vendor/Stand Items')).toBe(true);
      expect(text).toContain('Vendor/Stand Items');
      expect(text).not.toContain('Stand Items}');
    }
  });
  it('marks corrected cells and explains the mark', () => {
    for (let s = 1; s <= 40; s++) {
      const m = generateShopMenu(createSeededRng(s), 'stable', opts('urban', 'cheap'));
      if (!itemsOf(m).some((i) => i.id === 'transportation-tack-drawn-vehicles-stabling-per-day')) continue;
      const text = menuText(m, 'Stable');
      expect(text).toContain('- Stabling (per day): 3 sp* (range 3 sp* to 8 sp*)');
      expect(text).toContain('* corrected from the printed catalog');
      return;
    }
    throw new Error('stabling never listed');
  });

  it('prints the nearest line only when the menu is nearest', () => {
    expect(menuText(generateShopMenu(createSeededRng(1), 'apothecary', opts()), 'A')).toContain('Nearest catalog shop: Potion Shop.');
    expect(menuText(generateShopMenu(createSeededRng(1), 'smith', opts()), 'A')).not.toContain('Nearest catalog shop');
  });

  it('prints non-numeric cells as they are', () => {
    const text = menuText(generateShopMenu(createSeededRng(1), 'general', opts()), 'A');
    expect(text).not.toMatch(/NaN|undefined/);
  });

  it('says why an empty menu is empty, with the credit', () => {
    expect(menuText(generateShopMenu(createSeededRng(1), 'clothier', opts('rural')), 'A')).toContain('nothing for this shop');
    expect(menuText(noMenu(''), 'A')).toContain(NO_MENU_TEXT);
  });

  it('groups by heading, with the theme group last', () => {
    const m = generateShopMenu(createSeededRng(2), 'general', opts('urban', 'normal', 'water-side-theme'));
    const groups = groupMenu(m);
    expect(groups.at(-1)?.heading).toBe('Theme: Water-side');
    expect(groups.at(-1)?.theme).toBe(true);
    const tavern = groupMenu(generateShopMenu(createSeededRng(2), 'tavern', opts()));
    expect(tavern.some((g) => g.heading === 'Typical Lunch Options' && g.subheading === 'Merchant')).toBe(true);
  });
});
