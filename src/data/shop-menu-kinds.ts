/**
 * Configuration for the DM shop menu generator: which catalog shop (src/data/shop-catalog.ts, D&D Shop Catalog
 * V-1.8, third-party fan content) supplies the menu of each kind of shop. Configuration only. Every id and heading
 * string here is checked against the catalog by src/data/__tests__/shop-menu-kinds.test.ts.
 *
 * Stock sizes and the limited-stock weight are this app's own presentation choices, not the catalog's or a rulebook's.
 */
import type { ShopId } from './shop-catalog';

export type MenuLocale = 'rural' | 'urban' | 'premium';
export type MenuTier = 'cheap' | 'normal' | 'expensive';

/** Where a kind of shop's menu comes from. */
export interface MenuSource {
  /** The catalog shop whose rows form the base menu, and whose Hard Sell / Selling Cap are shown. */
  shop: ShopId;
  /** Section path prefixes to keep. Omitted = the whole shop table. Exact stored (corrected) text. */
  sections?: string[][];
  /** Depth of the heading used for coverage picks and display groups: 1 = section[0] (default), 2 = section[0..1]. */
  groupDepth?: 1 | 2;
  /** Top-level headings whose eligible rows are always all listed (services). */
  fullSections?: string[];
  /** Per-locale stock size, replacing MENU_SIZE for this source. */
  size?: Record<MenuLocale, number>;
  /** True when the catalog has no table for this trade and `shop` is the nearest one. */
  nearest?: boolean;
  /** True when the Water-side / Magical / Shady / Art and Games themes may apply. */
  themeable?: boolean;
  /** Ids from REFERENCE_TABLES shown under the menu. */
  referenceTables?: string[];
}

const MARKET_STAND = 'Vendor/ Stand Items}';

/** Keyed by SHOP_TYPES id. null = the catalog has no shop like this. */
export const MENU_SOURCES: Record<string, MenuSource | null> = {
  general: { shop: 'general-store', themeable: true },
  smith: { shop: 'blacksmith-armory' },
  apothecary: { shop: 'potion-shop', nearest: true, referenceTables: ['potion-availability'] },
  armorer: { shop: 'blacksmith-armory', sections: [['Armor']] },
  weapons: { shop: 'blacksmith-armory', sections: [['Weapons']] },
  tailor: { shop: 'tailor-textiles' },
  books: { shop: 'book-prices' },
  baker: {
    shop: 'market-produce',
    sections: [[MARKET_STAND, 'Baked Goods \u2013 Per Item']],
    groupDepth: 2,
    nearest: true,
  },
  stable: {
    shop: 'transportation',
    sections: [['Mounts & Other Animals'], ['Tack & Drawn Vehicles']],
    nearest: true,
  },
  curios: null,
  jeweler: { shop: 'jeweler-stonecutter', fullSections: ['Services'], referenceTables: ['gemstone-availability'] },
  fletcher: { shop: 'fletcher-bowyer' },
  leather: { shop: 'leatherworker' },
  temple: { shop: 'temple-faith-supplies', fullSections: ['Services'], referenceTables: ['spellcaster-availability'] },
  adventuring: { shop: 'adventuring-supplies', themeable: true },
  arcane: { shop: 'arcane-shop', fullSections: ['Services'], referenceTables: ['scroll-availability'] },
  clothier: { shop: 'high-end-clothing' },
  tattoo: { shop: 'tattoo-shop', referenceTables: ['tattoo-availability'] },
  market: { shop: 'market-produce', groupDepth: 2 },
};

/**
 * The Tavern tab: the catalog's Common Meal & Inn Prices table. The five room rows are always listed, and each of
 * the nine meal groups (breakfast, lunch, dinner for Commoner, Merchant and Noble diners) gets a coverage pick.
 */
export const TAVERN_SOURCE: MenuSource = {
  shop: 'meals-and-inn-prices',
  groupDepth: 2,
  fullSections: ['Room Prices, Inns/ Taverns'],
  size: { rural: 14, urban: 14, premium: 20 },
};

/**
 * DMG 2024 p.94 Random Shops type (text as in RANDOM_SHOPS_RAW) to a SHOP_TYPES id. `nearest` marks a trade the
 * catalog has no table for. null = no catalog shop sells this, so there is no menu.
 */
export const DMG_SHOP_KIND: Record<string, { kind: string; nearest?: boolean } | null> = {
  Pawnshop: null,
  Apothecary: { kind: 'apothecary' },
  Grocer: { kind: 'market', nearest: true },
  Delicatessen: { kind: 'market', nearest: true },
  Potter: null,
  Undertaker: null,
  Bookstore: { kind: 'books' },
  Moneylender: null,
  Armorer: { kind: 'armorer' },
  Chandler: null,
  Smithy: { kind: 'smith' },
  Carpenter: null,
  Weaver: { kind: 'tailor', nearest: true },
  Jeweler: { kind: 'jeweler' },
  Baker: { kind: 'baker', nearest: true },
  Mapmaker: null,
  Tailor: { kind: 'tailor' },
  Ropemaker: null,
  Mason: null,
  Scribe: null,
};

/** The four theme tables. The catalog says each can apply to a General Store or an Adventuring Supplies shop. */
export const THEMES: ReadonlyArray<{ id: ShopId; label: string }> = [
  { id: 'water-side-theme', label: 'Water-side' },
  { id: 'magical-theme', label: 'Magical' },
  { id: 'shady-dealer-theme', label: 'Shady dealer' },
  { id: 'art-and-games-theme', label: 'Art and games' },
];

/** App-defined number of items on a menu, by locale (capped by what the catalog lists). */
export const MENU_SIZE: Record<MenuLocale, number> = { rural: 8, urban: 14, premium: 20 };

/** App-defined: limited-stock items are drawn half as often. */
export const LIMITED_STOCK_WEIGHT = 0.5;
