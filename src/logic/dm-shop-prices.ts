/**
 * Search and filter logic for the DM Prices page (src/data/shop-catalog.ts).
 *
 * Third-party fan content (D&D Shop Catalog V-1.8), not official D&D rules. Nothing here computes a price: the
 * `cp` value of a cell is used only to order rows, and the page shows the printed text.
 */
import { SHOPS, type PriceCell, type ShopId, type ShopItem } from '../data/shop-catalog';

export type LocaleFilter = 'rural' | 'urban' | 'premium' | '';
export type TierFilter = 'cheap' | 'normal' | 'expensive' | '';
export type ShopSort = 'name' | 'price';

export interface ShopItemFilter {
  query: string;
  /** A ShopId, or '' for all shops. An unknown value means no filter. */
  shop: string;
  locale: LocaleFilter;
  tier: TierFilter;
  limitedOnly: boolean;
}

export const EMPTY_SHOP_FILTER: ShopItemFilter = { query: '', shop: '', locale: '', tier: '', limitedOnly: false };

const SHOP_NAME: Record<string, string> = Object.fromEntries(SHOPS.map((s) => [s.id, s.name]));

export function shopName(id: ShopId): string {
  return SHOP_NAME[id] ?? id;
}
/**
 * Display text for a catalog section heading. The catalog keeps headings as printed (including the stray "}" in
 * "Vendor/ Stand Items}" and the space after "/"), so this tidies them for display only: drops braces, collapses
 * doubled spaces and removes the space after a slash.
 */
export function displayHeading(heading: string): string {
  return heading.replace(/[{}]/g, '').replace(/\/\s+/g, '/').replace(/\s{2,}/g, ' ').trim();
}

/**
 * One catalog row as plain text for the clipboard: the name, the shop, and each shown tier's price exactly as printed
 * (no conversion or arithmetic), followed by the third-party label.
 */
export function priceRowText(item: ShopItem, tiers: ReadonlyArray<{ key: 'cheap' | 'normal' | 'expensive'; label: string }>): string {
  const prices = tiers.map((t) => `${t.label} ${item[t.key]?.text ?? '-'}`).join(', ');
  return `${item.name} (${shopName(item.shop)}): ${prices}. Third-party price list, not official rules.`;
}

/**
 * Lower-case text a query word is matched against: item name, section path and shop name, plus the name and section as\n * printed when they were corrected, so a search for the printed spelling still finds the item.
 */
export function searchHaystack(item: ShopItem): string {
  return `${item.name} ${item.originalName ?? ''} ${item.section.join(' ')} ${(item.originalSection ?? []).join(' ')} ${shopName(item.shop)}`.toLowerCase();
}

function tierCell(item: ShopItem, tier: 'cheap' | 'normal' | 'expensive'): PriceCell | null {
  return item[tier];
}

/**
 * True when the item is sold in the locale: its mark there is 'yes' or 'clergy', or it prints no locale mark at all
 * (availability unknown, so not hidden). Shared by the Prices page filter and the shop menu generator.
 */
export function isAvailableInLocale(item: ShopItem, locale: 'rural' | 'urban' | 'premium'): boolean {
  return !!item[locale] || !(item.rural || item.urban || item.premium);
}
/**
 * Items matching every query word (any order, case-insensitive) and the shop, locale, tier and limited-stock
 * filters. A locale filter keeps items marked for that locale (X or the Temple's clergy mark) and rows that print no
 * locale mark at all (availability unknown, so not hidden). A tier filter hides items with no price for that tier.
 */
export function filterShopItems(items: readonly ShopItem[], filter: ShopItemFilter): ShopItem[] {
  const words = filter.query.toLowerCase().split(/\s+/).filter(Boolean);
  const shopKnown = SHOPS.some((s) => s.id === filter.shop);
  const tier = filter.tier === 'cheap' || filter.tier === 'normal' || filter.tier === 'expensive' ? filter.tier : null;
  const locale = filter.locale === 'rural' || filter.locale === 'urban' || filter.locale === 'premium' ? filter.locale : null;
  return items.filter((item) => {
    if (shopKnown && item.shop !== filter.shop) return false;
    if (filter.limitedOnly && !item.limitedStock) return false;
    if (locale && !isAvailableInLocale(item, locale)) return false;
    if (tier && !tierCell(item, tier)) return false;
    if (words.length > 0) {
      const hay = searchHaystack(item);
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  });
}

/**
 * Orders items by name (default) or by the copper value of the chosen tier (Normal when none is chosen), lowest
 * first. Cells without a numeric value (percentages, 'See Spell', '(n/a)') come last, by name. Returns a new array.
 */
export function sortItems(items: readonly ShopItem[], sort: ShopSort, tier: TierFilter = ''): ShopItem[] {
  const byName = (a: ShopItem, b: ShopItem) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
  const copy = [...items];
  if (sort === 'name') return copy.sort(byName);
  const key = tier === '' ? 'normal' : tier;
  return copy.sort((a, b) => {
    const ca = a[key]?.cp;
    const cb = b[key]?.cp;
    if (ca === undefined && cb === undefined) return byName(a, b);
    if (ca === undefined) return 1;
    if (cb === undefined) return -1;
    return ca - cb || byName(a, b);
  });
}

/** Labels shown on a result: Limited stock, then each locale where it is sold. */
export function formatLocaleMarks(item: ShopItem): string[] {
  const marks: string[] = [];
  if (item.limitedStock) marks.push('Limited stock');
  const locales: Array<['rural' | 'urban' | 'premium', string]> = [
    ['rural', 'Rural'],
    ['urban', 'Urban'],
    ['premium', 'Premium'],
  ];
  for (const [key, label] of locales) {
    if (item[key] === 'yes') marks.push(label);
    else if (item[key] === 'clergy') marks.push(`${label}: clergy/devout only`);
  }
  return marks;
}
