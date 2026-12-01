/**
 * Shop menu generator for the DM Generators page.
 *
 * Every price comes from the printed cell of the chosen tier in the D&D Shop Catalog V-1.8 (src/data/shop-catalog.ts,
 * third-party fan content, not official D&D rules). Nothing is computed or invented, so a shown price is always one
 * of the item's own three printed tier cells. Which items appear, and how many, are this app's own choices (named
 * constants in src/data/shop-menu-kinds.ts). Randomness comes only from the injected RNG, so a seed gives the same
 * menu every time.
 */
import { ATTRIBUTION, SHOP_ITEMS, type PriceCell, type ShopId, type ShopItem } from '../data/shop-catalog';
import {
  DMG_SHOP_KIND,
  LIMITED_STOCK_WEIGHT,
  MENU_SIZE,
  MENU_SOURCES,
  TAVERN_SOURCE,
  THEMES,
  type MenuLocale,
  type MenuSource,
  type MenuTier,
} from '../data/shop-menu-kinds';
import { displayHeading, isAvailableInLocale, shopName } from './dm-shop-prices';
import { pick, type RNG } from './random';

export interface MenuOptions {
  locale: MenuLocale | 'random';
  tier: MenuTier | 'random';
  theme?: ShopId | '';
}
export interface ResolvedMenuOptions {
  locale: MenuLocale;
  tier: MenuTier;
  theme: ShopId | '';
}
export interface MenuEntry {
  /** Id in SHOP_ITEMS. */
  itemId: string;
  /** True when the item came from the theme table. */
  theme: boolean;
}
export interface ShopMenu {
  /** SHOP_TYPES id, 'tavern', or '' for a DMG type with no catalog shop. */
  kindId: string;
  options: ResolvedMenuOptions;
  /** In display order: catalog order, theme items after the base items. */
  entries: MenuEntry[];
  /** Why entries is empty. */
  empty?: 'no-catalog-shop' | 'none-in-locale-and-tier';
  /** The catalog has no table for this trade, so the menu is priced from the nearest shop. */
  nearest: boolean;
}
export interface MenuGroup {
  heading: string;
  subheading?: string;
  theme: boolean;
  entries: MenuEntry[];
}

export const NO_MENU_TEXT = 'The catalog has no shop like this, so there is no price menu.';

const LOCALES: MenuLocale[] = ['rural', 'urban', 'premium'];
const TIERS: MenuTier[] = ['cheap', 'normal', 'expensive'];
const LOCALE_LABEL: Record<MenuLocale, string> = { rural: 'Rural', urban: 'Urban', premium: 'Premium' };
const TIER_LABEL: Record<MenuTier, string> = { cheap: 'Cheap', normal: 'Normal', expensive: 'Expensive' };
const DEFAULT_OPTIONS: ResolvedMenuOptions = { locale: 'urban', tier: 'normal', theme: '' };

const ITEM_BY_ID = new Map<string, ShopItem>(SHOP_ITEMS.map((i) => [i.id, i]));
const INDEX_BY_ID = new Map<string, number>(SHOP_ITEMS.map((i, n) => [i.id, n]));
const DMG_BY_LOWER = new Map(Object.entries(DMG_SHOP_KIND).map(([k, v]) => [k.toLowerCase(), v]));

let warned = false;
function warnUnknownKind(kindId: string): void {
  if (warned || !import.meta.env.DEV) return;
  warned = true;
  console.warn(`dm-shop-menu: unknown shop kind "${kindId}", no menu generated.`);
}

/** The menu source of a kind ('tavern' is the Tavern tab), or null when the catalog has none. */
export function menuSourceFor(kindId: string): MenuSource | null {
  if (kindId === 'tavern') return TAVERN_SOURCE;
  return Object.prototype.hasOwnProperty.call(MENU_SOURCES, kindId) ? MENU_SOURCES[kindId] : null;
}

/** Kinds that have a menu source, in key order (used by Random). Excludes curios and 'tavern'. */
export function menuKindIds(): string[] {
  return Object.keys(MENU_SOURCES).filter((k) => MENU_SOURCES[k] !== null);
}

/** The shop kind for a DMG Random Shops type (case-insensitive, trimmed), or null when the catalog has no such shop. */
export function kindForDmgType(dmgType: string): { kind: string; nearest?: boolean } | null {
  return DMG_BY_LOWER.get(dmgType.trim().toLowerCase()) ?? null;
}

/** The tier's printed cell, or null when the row has none or prints '(n/a)'. */
export function tierPrice(item: ShopItem, tier: MenuTier): PriceCell | null {
  const cell = item[tier];
  if (!cell || cell.text.trim() === '(n/a)') return null;
  return cell;
}

function inSections(item: ShopItem, sections: string[][] | undefined): boolean {
  if (!sections) return true;
  return sections.some((path) => path.every((part, n) => item.section[n] === part));
}

/** Rows that may be on this menu: the source's shop and sections, sold in the locale, priced in the tier. Catalog order. */
export function eligibleItems(source: MenuSource, locale: MenuLocale, tier: MenuTier): ShopItem[] {
  return SHOP_ITEMS.filter(
    (i) => i.shop === source.shop && inSections(i, source.sections) && isAvailableInLocale(i, locale) && tierPrice(i, tier) !== null,
  );
}

/** Same for one theme shop (no section narrowing). */
export function eligibleThemeItems(theme: ShopId, locale: MenuLocale, tier: MenuTier): ShopItem[] {
  return SHOP_ITEMS.filter((i) => i.shop === theme && isAvailableInLocale(i, locale) && tierPrice(i, tier) !== null);
}

/** Number of entries to aim for: the stock size (raised to hold every full-section row), capped at the pool. */
export function menuSize(locale: MenuLocale, fullCount: number, poolCount: number, sizeOverride?: Record<MenuLocale, number>): number {
  return Math.min(Math.max(sizeOverride?.[locale] ?? MENU_SIZE[locale], fullCount), poolCount);
}

/** A menu with nothing on it because the catalog has no shop like this. Draws nothing. */
export function noMenu(kindId: string): ShopMenu {
  return { kindId, options: { ...DEFAULT_OPTIONS }, entries: [], empty: 'no-catalog-shop', nearest: false };
}

function validTheme(theme: string | undefined, source: MenuSource | null): ShopId | '' {
  if (!source?.themeable) return '';
  const found = THEMES.find((t) => t.id === theme);
  return found ? found.id : '';
}

/** Rolls Random choices into concrete ones. Draw order: kind, locale, tier (a draw only for each Random). */
export function resolveShopChoices(
  rng: RNG,
  kindChoice: string,
  opts: MenuOptions,
): { kindId: string; options: ResolvedMenuOptions } {
  const kindId = kindChoice === 'random' ? pick(rng, menuKindIds()) : kindChoice;
  const locale = opts.locale === 'random' ? pick(rng, LOCALES) : LOCALES.includes(opts.locale) ? opts.locale : DEFAULT_OPTIONS.locale;
  const tier = opts.tier === 'random' ? pick(rng, TIERS) : TIERS.includes(opts.tier) ? opts.tier : DEFAULT_OPTIONS.tier;
  return { kindId, options: { locale, tier, theme: validTheme(opts.theme, menuSourceFor(kindId)) } };
}

function weight(item: ShopItem): number {
  return item.limitedStock ? LIMITED_STOCK_WEIGHT : 1;
}

/** Efraimidis-Spirakis: one rng() per candidate in catalog order, keep the n largest keys (ties by position). */
function weightedSample(rng: RNG, items: readonly ShopItem[], n: number): ShopItem[] {
  if (n <= 0 || items.length === 0) return [];
  const keyed = items.map((item, pos) => ({ item, pos, key: rng() ** (1 / weight(item)) }));
  keyed.sort((a, b) => b.key - a.key || a.pos - b.pos);
  return keyed.slice(0, n).map((k) => k.item);
}

function groupKey(item: ShopItem, source: MenuSource): string {
  return item.section.slice(0, source.groupDepth ?? 1).join('\u0001');
}

function isFull(item: ShopItem, source: MenuSource): boolean {
  return (source.fullSections ?? []).includes(item.section[0]);
}

function toEntries(items: ShopItem[], theme: boolean): MenuEntry[] {
  return items.map((i) => ({ itemId: i.id, theme }));
}

function sortEntries(entries: MenuEntry[]): MenuEntry[] {
  return [...entries].sort(
    (a, b) => Number(a.theme) - Number(b.theme) || (INDEX_BY_ID.get(a.itemId) ?? 0) - (INDEX_BY_ID.get(b.itemId) ?? 0),
  );
}

/**
 * Builds the menu. Fixed draw order: theme sample, coverage group keys, coverage picks, fill. A kind with no catalog
 * shop returns a menu with `empty: 'no-catalog-shop'` and draws nothing.
 */
export function generateShopMenu(
  rng: RNG,
  kindId: string,
  options: ResolvedMenuOptions,
  extra?: { nearest?: boolean },
): ShopMenu {
  const source = menuSourceFor(kindId);
  if (!source) {
    if (kindId !== '' && !Object.prototype.hasOwnProperty.call(MENU_SOURCES, kindId)) warnUnknownKind(kindId);
    return noMenu(kindId);
  }
  const { locale, tier } = options;
  const theme = validTheme(options.theme, source);
  const resolved: ResolvedMenuOptions = { locale, tier, theme };
  const nearest = !!(source.nearest || extra?.nearest);

  const base = eligibleItems(source, locale, tier);
  const themeItems = theme ? eligibleThemeItems(theme, locale, tier) : [];
  if (base.length === 0 && themeItems.length === 0) {
    return { kindId, options: resolved, entries: [], empty: 'none-in-locale-and-tier', nearest };
  }

  const full = base.filter((i) => isFull(i, source));
  const nonFull = base.filter((i) => !isFull(i, source));
  const size = menuSize(locale, full.length, full.length + nonFull.length + themeItems.length, source.size);
  const themeCount = Math.max(0, Math.min(Math.ceil(size / 2), themeItems.length, size - full.length));

  const chosenTheme = weightedSample(rng, themeItems, themeCount);
  const chosen: ShopItem[] = [...full];
  const picked = new Set<string>();

  // Coverage: one pick from each remaining group, groups visited in a random order so a full menu drops groups fairly.
  const groups = new Map<string, ShopItem[]>();
  for (const item of nonFull) {
    const key = groupKey(item, source);
    const list = groups.get(key);
    if (list) list.push(item);
    else groups.set(key, [item]);
  }
  const keyedGroups = [...groups.values()].map((items, pos) => ({ items, pos, key: rng() }));
  keyedGroups.sort((a, b) => b.key - a.key || a.pos - b.pos);
  const baseLimit = size - chosenTheme.length;
  for (const g of keyedGroups) {
    if (chosen.length >= baseLimit) break;
    const [one] = weightedSample(rng, g.items, 1);
    chosen.push(one);
    picked.add(one.id);
  }
  chosen.push(...weightedSample(rng, nonFull.filter((i) => !picked.has(i.id)), baseLimit - chosen.length));

  return {
    kindId,
    options: resolved,
    entries: sortEntries([...toEntries(chosen, false), ...toEntries(chosenTheme, true)]),
    nearest,
  };
}

/** Items that could replace `itemId`, or [] when it cannot be replaced. */
function replacementCandidates(menu: ShopMenu, itemId: string): ShopItem[] {
  const source = menuSourceFor(menu.kindId);
  const entry = menu.entries.find((e) => e.itemId === itemId);
  const item = ITEM_BY_ID.get(itemId);
  if (!source || !entry || !item || (isFull(item, source) && !entry.theme)) return [];
  const { locale, tier, theme } = menu.options;
  const listed = new Set(menu.entries.map((e) => e.itemId));
  const pool = entry.theme
    ? theme
      ? eligibleThemeItems(theme, locale, tier)
      : []
    : eligibleItems(source, locale, tier).filter((i) => !isFull(i, source));
  const free = pool.filter((i) => !listed.has(i.id));
  const sameGroup = free.filter((i) => groupKey(i, source) === groupKey(item, source));
  return sameGroup.length > 0 ? sameGroup : free;
}

export function canReplaceMenuItem(menu: ShopMenu, itemId: string): boolean {
  return replacementCandidates(menu, itemId).length > 0;
}

/**
 * Swaps one item for another eligible item not already listed, preferring the same group. Full-section items (services)
 * are never replaced, a theme item is replaced from the theme table. Returns the menu unchanged when nothing can swap in.
 */
export function replaceMenuItem(rng: RNG, menu: ShopMenu, itemId: string): ShopMenu {
  const candidates = replacementCandidates(menu, itemId);
  if (candidates.length === 0) return menu;
  const [next] = weightedSample(rng, candidates, 1);
  const old = menu.entries.find((e) => e.itemId === itemId);
  if (!old) return menu;
  const entries = sortEntries(menu.entries.map((e) => (e.itemId === itemId ? { itemId: next.id, theme: old.theme } : e)));
  return { ...menu, entries };
}

/** Display groups in catalog order, with the theme group last, headed 'Theme: <label>'. */
export function groupMenu(menu: ShopMenu): MenuGroup[] {
  const source = menuSourceFor(menu.kindId);
  const depth = source?.groupDepth ?? 1;
  const groups: MenuGroup[] = [];
  const byKey = new Map<string, MenuGroup>();
  for (const entry of menu.entries) {
    const item = ITEM_BY_ID.get(entry.itemId);
    if (!item) continue;
    if (entry.theme) {
      const label = THEMES.find((t) => t.id === menu.options.theme)?.label ?? 'Theme';
      let g = byKey.get('theme');
      if (!g) {
        g = { heading: `Theme: ${label}`, theme: true, entries: [] };
        byKey.set('theme', g);
        groups.push(g);
      }
      g.entries.push(entry);
      continue;
    }
    const key = item.section.slice(0, depth).join('\u0001');
    let g = byKey.get(key);
    if (!g) {
      g = { heading: displayHeading(item.section[0] ?? ''), subheading: depth === 2 && item.section[1] !== undefined ? displayHeading(item.section[1]) : undefined, theme: false, entries: [] };
      byKey.set(key, g);
      groups.push(g);
    }
    g.entries.push(entry);
  }
  return groups;
}

/** Plain text for Copy and the journal. Ends with ATTRIBUTION, so the third-party label is never separated from the prices. */
export function menuText(menu: ShopMenu, name: string): string {
  const lines = [`Menu: ${name} (${LOCALE_LABEL[menu.options.locale]} locale, ${TIER_LABEL[menu.options.tier]} prices)`];
  let corrected = false;
  const show = (cell: PriceCell | null): string => {
    if (!cell) return 'n/a';
    if (cell.original !== undefined) corrected = true;
    return cell.original !== undefined ? `${cell.text}*` : cell.text;
  };
  if (menu.entries.length === 0) {
    lines.push(menu.empty === 'none-in-locale-and-tier' ? 'The catalog lists nothing for this shop at this locale and tier.' : NO_MENU_TEXT);
  }
  for (const group of groupMenu(menu)) {
    lines.push('', group.subheading ? `${group.heading} - ${group.subheading}` : group.heading);
    for (const entry of group.entries) {
      const item = ITEM_BY_ID.get(entry.itemId);
      if (!item) continue;
      let line = `- ${item.name}: ${show(tierPrice(item, menu.options.tier))} (range ${show(item.cheap)} to ${show(item.expensive)})`;
      if (item.limitedStock) line += '; limited stock';
      if (item[menu.options.locale] === 'clergy') line += '; clergy/devout only';
      lines.push(line);
    }
  }
  if (corrected) lines.push('', '* corrected from the printed catalog');
  const source = menuSourceFor(menu.kindId);
  if (menu.nearest && source) lines.push('', `Nearest catalog shop: ${shopName(source.shop)}.`);
  lines.push('', ATTRIBUTION);
  return lines.join('\n');
}
