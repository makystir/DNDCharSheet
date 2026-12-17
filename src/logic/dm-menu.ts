/**
 * Menus of places (campaign pack format 1.1): the priced lines of an inn, a shop or any other place.
 *
 * Prices a DM or Claude writes (`priceText`) are the DM's own homebrew: they are only checked for shape (a printed price
 * such as "5 gp" or "3 sp 2 cp"), never against a rulebook. A line may instead point at an item of the third-party shop
 * catalog (D&D Shop Catalog V-1.8, src/data/shop-catalog.ts) with `catalogRef`; it then shows that item's printed price
 * for the menu's tier, and the catalog attribution and "third-party, not official" label always accompany it.
 *
 * Pure logic: no storage, no UI. Used by the pack validator, the sanitizer, the importer, the exporter and the Journal.
 */
import { ATTRIBUTION, SHOPS, SHOP_ITEMS, type PriceCell, type ShopItem } from '../data/shop-catalog';
import type { DmCatalogRef, DmMenu, DmMenuItem, DmMenuItemKind, DmMenuSection } from '../types/dm';
import { groupMenu, menuSourceFor, tierPrice, type ShopMenu } from './dm-shop-menu';

export const MENU_ITEM_KINDS = ['good', 'service', 'room', 'meal', 'other'] as const;
export const MENU_TIERS = ['cheap', 'normal', 'expensive'] as const;
export type MenuTierName = (typeof MENU_TIERS)[number];

/** Size limits of a menu. The pack format, the sanitizer and the docs state the same numbers (tests check). */
export const MENU_LIMITS = {
  /** Sections in one menu. */
  sectionsMax: 12,
  /** Items in one section. */
  itemsPerSectionMax: 40,
  /** Items in one menu, all sections together. */
  itemsMax: 150,
  titleMax: 80,
  sectionNameMax: 60,
  itemNameMax: 80,
  priceMax: 40,
  descriptionMax: 300,
  /** Longest catalog shop id, printed shop name or item name in a catalog reference. */
  catalogTextMax: 100,
} as const;

/** What each kind of menu line is, for labels and tooltips. */
export const MENU_ITEM_KIND_INFO: Record<DmMenuItemKind, { label: string; description: string }> = {
  good: { label: 'Good', description: 'Something the place sells to take away, such as a dagger, a rope or a potion.' },
  service: { label: 'Service', description: 'Work done for the customer, such as a repair, a healing or a message carried.' },
  room: { label: 'Room', description: 'A bed or room for the night, or stabling. The price is usually per night.' },
  meal: { label: 'Meal', description: 'Food or drink served at the place.' },
  other: { label: 'Other', description: 'A line that is none of the other kinds.' },
};

/**
 * A printed price: one or more amounts (a number and a coin: pp, gp, sp or cp, as in "5 gp" or "3 sp 2 cp"), optionally
 * followed by what it is for ("per night", "/ day"), or the word "free". Same amount pattern as the shop catalog's cells.
 */
export const PRICE_PATTERN =
  '^(?:[Ff]ree|\\d[\\d,]*(?:\\.\\d+)? ?(?:pp|gp|sp|cp)(?: \\d[\\d,]*(?:\\.\\d+)? ?(?:pp|gp|sp|cp))*(?: ?(?:per|/) ?[A-Za-z][A-Za-z ]{0,19})?)$';
const PRICE_RE = new RegExp(PRICE_PATTERN);

/** True when the text reads as a printed price (see PRICE_PATTERN). */
export function isPriceText(text: string): boolean {
  return text.length <= MENU_LIMITS.priceMax && PRICE_RE.test(text.trim());
}

const fold = (s: string): string =>
  s
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');

/** The catalog shop a reference names: its id, or its printed name (case and punctuation ignored). */
export function findShopId(text: string): string | undefined {
  const f = fold(text);
  if (f === '') return undefined;
  return SHOPS.find((s) => fold(s.id) === f || fold(s.name) === f)?.id;
}

const ITEM_BY_ID = new Map<string, ShopItem>(SHOP_ITEMS.map((i) => [i.id, i]));

export type CatalogResolution =
  | { ok: true; item: ShopItem; /** The name matched more than one shop's item and the first was used. */ ambiguous: boolean }
  | { ok: false; reason: string };

/** The catalog item a reference points at: by exact id, else by name (narrowed by shop when given). */
export function resolveCatalogRef(ref: DmCatalogRef): CatalogResolution {
  if (ref.id !== undefined && ref.id !== '') {
    const byId = ITEM_BY_ID.get(ref.id);
    if (byId) return { ok: true, item: byId, ambiguous: false };
    if (ref.name === undefined) return { ok: false, reason: `no catalog item has the id "${ref.id}"` };
  }
  const name = fold(ref.name ?? '');
  if (name === '') return { ok: false, reason: 'the reference needs an id or a name' };
  let shop: string | undefined;
  if (ref.shop !== undefined && ref.shop !== '') {
    shop = findShopId(ref.shop);
    if (shop === undefined) return { ok: false, reason: `"${ref.shop}" is not a catalog shop` };
  }
  const found = SHOP_ITEMS.filter((i) => (shop === undefined || i.shop === shop) && (fold(i.name) === name || (i.originalName !== undefined && fold(i.originalName) === name)));
  if (found.length === 0) return { ok: false, reason: `the catalog has no item named "${ref.name}"${shop ? ` in ${shop}` : ''}` };
  return { ok: true, item: found[0], ambiguous: found.length > 1 && shop === undefined };
}

/** The menu's tier (Normal when absent). */
export const menuTier = (menu: Pick<DmMenu, 'tier'>): MenuTierName => menu.tier ?? 'normal';

/** What one menu line shows: its own price, the catalog's printed price, or both. */
export interface MenuLine {
  item: DmMenuItem;
  /** The catalog item the line points at, when the reference resolves. */
  catalog?: ShopItem;
  /** The catalog's printed price for the menu's tier, when the reference resolves and the catalog prints one. */
  catalogPrice?: PriceCell;
  /** The price to show: the line's own `priceText` when it has one, else the catalog price. */
  price?: string;
}

export function menuLine(menu: DmMenu, item: DmMenuItem): MenuLine {
  const resolved = item.catalogRef ? resolveCatalogRef(item.catalogRef) : undefined;
  const catalog = resolved?.ok ? resolved.item : undefined;
  const catalogPrice = catalog ? (tierPrice(catalog, menuTier(menu)) ?? undefined) : undefined;
  const price = item.priceText ?? catalogPrice?.text;
  return { item, ...(catalog ? { catalog } : {}), ...(catalogPrice ? { catalogPrice } : {}), ...(price !== undefined ? { price } : {}) };
}

/** True when any line of the menu resolves to a catalog item (the attribution must then be shown). */
export function menuUsesCatalog(menu: DmMenu): boolean {
  return menu.sections.some((s) => s.items.some((i) => i.catalogRef !== undefined && resolveCatalogRef(i.catalogRef).ok));
}

export const menuItemCount = (menu: DmMenu): number => menu.sections.reduce((n, s) => n + s.items.length, 0);

const TIER_LABEL: Record<MenuTierName, string> = { cheap: 'Cheap', normal: 'Normal', expensive: 'Expensive' };
export const menuTierLabel = (tier: MenuTierName): string => TIER_LABEL[tier];

/** Plain text for Copy: the menu with its prices. Ends with the catalog attribution whenever a catalog price is on it. */
export function placeMenuText(menu: DmMenu, name: string): string {
  const usesCatalog = menuUsesCatalog(menu);
  const lines = [`${menu.title ? `${menu.title}: ` : 'Menu: '}${name}${usesCatalog ? ` (${TIER_LABEL[menuTier(menu)]} catalog prices)` : ''}`];
  for (const section of menu.sections) {
    lines.push('', section.name ?? 'Menu');
    for (const item of section.items) {
      const line = menuLine(menu, item);
      let text = `- ${item.name}`;
      if (line.price !== undefined) text += `: ${line.price}`;
      const notes: string[] = [];
      if (item.priceText !== undefined && line.catalogPrice !== undefined && item.priceText !== line.catalogPrice.text) notes.push(`catalog ${line.catalogPrice.text}`);
      if (item.kind !== 'other') notes.push(MENU_ITEM_KIND_INFO[item.kind].label.toLowerCase());
      if (item.limitedStock) notes.push('limited stock');
      if (notes.length > 0) text += ` (${notes.join('; ')})`;
      lines.push(text);
      if (item.description) lines.push(`  ${item.description}`);
    }
  }
  if (usesCatalog) lines.push('', ATTRIBUTION);
  return lines.join('\n');
}

/**
 * The menu of a generated shop or tavern as a place menu: one section per group, each line a catalog reference by id
 * (the price shown is then the catalog's printed price for the generated menu's tier). Nothing is priced here.
 * Returns undefined for a menu with no entries.
 */
export function menuFromShopMenu(menu: ShopMenu): DmMenu | undefined {
  if (menu.entries.length === 0) return undefined;
  const source = menuSourceFor(menu.kindId);
  const sections: DmMenuSection[] = [];
  for (const group of groupMenu(menu)) {
    const items: DmMenuItem[] = [];
    for (const entry of group.entries) {
      const item = ITEM_BY_ID.get(entry.itemId);
      if (!item) continue;
      const heading = item.section[0] ?? '';
      let kind: DmMenuItemKind = 'good';
      if (item.shop === 'meals-and-inn-prices') kind = /room|lodging|stabl/i.test(heading) ? 'room' : 'meal';
      else if (!entry.theme && (source?.fullSections ?? []).includes(heading)) kind = 'service';
      items.push({ name: item.name.slice(0, MENU_LIMITS.itemNameMax), kind, catalogRef: { id: item.id }, ...(item.limitedStock ? { limitedStock: true } : {}) });
    }
    if (items.length === 0) continue;
    const name = (group.subheading ? `${group.heading} - ${group.subheading}` : group.heading).slice(0, MENU_LIMITS.sectionNameMax);
    sections.push({ name, items: items.slice(0, MENU_LIMITS.itemsPerSectionMax) });
  }
  const out: DmMenu = { tier: menu.options.tier, sections: sections.slice(0, MENU_LIMITS.sectionsMax) };
  return menuItemCount(out) > MENU_LIMITS.itemsMax ? capMenuItems(out) : out;
}

/** The menu with at most MENU_LIMITS.itemsMax lines (later lines are dropped) and no empty section. */
export function capMenuItems(menu: DmMenu): DmMenu {
  let room: number = MENU_LIMITS.itemsMax;
  const sections: DmMenuSection[] = [];
  for (const s of menu.sections) {
    if (room <= 0) break;
    const items = s.items.slice(0, room);
    room -= items.length;
    if (items.length > 0) sections.push({ ...s, items });
  }
  return { ...menu, sections };
}
