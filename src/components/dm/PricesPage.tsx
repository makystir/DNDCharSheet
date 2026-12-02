/**
 * DM Prices page: search-as-you-type price lookup over the D&D Shop Catalog V-1.8 (src/data/shop-catalog.ts).
 *
 * Third-party fan content, not official rules. Prices are shown as printed; no number is computed here, so there is
 * no calculated-totals breakdown to show. The catalog has no item descriptions, so there is nothing for
 * content-tooltips to resolve.
 *
 * ui-parity: PWACharSheet has no shop price feature, so this page reuses the shared DM page conventions (Card,
 * SectionHeader, dm.module.css fields) and the Library's filter-bar layout.
 */
import { useMemo, useState } from 'react';
import { Coins, Copy } from 'lucide-react';
import {
  ATTRIBUTION,
  REFERENCE_TABLES,
  SHOPS,
  SHOP_ITEMS,
} from '../../data/shop-catalog';
import {
  displayHeading,
  EMPTY_SHOP_FILTER,
  filterShopItems,
  priceRowText,
  shopName,
  sortItems,
  type LocaleFilter,
  type ShopSort,
  type TierFilter,
} from '../../logic/dm-shop-prices';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { copyResultText, copyText } from './copyText';
import styles from './dm.module.css';
import pr from './prices.module.css';
import { ItemMarkers, Marks, Price, ReferenceTableView, ShopLine } from './priceParts';

/** Rows drawn at first, and added by each Show more, to keep typing fast. */
const MAX_SHOWN = 200;

const TIERS: Array<{ key: 'normal' | 'cheap' | 'expensive'; label: string }> = [
  { key: 'normal', label: 'Normal' },
  { key: 'cheap', label: 'Cheap' },
  { key: 'expensive', label: 'Expensive' },
];


interface PricesPageProps {
  /** Search text to start with, for example the name of a shop menu item that linked here. */
  initialQuery?: string;
  onNotify?: (text: string) => void;
}

export function PricesPage({ initialQuery, onNotify }: PricesPageProps = {}) {
  const isNarrow = useMediaQuery('(max-width: 767px)');
  // Focus the search on load only where there is a pointer and keyboard; on a phone it would open the on-screen keyboard.
  const canHover = useMediaQuery('(hover: hover)');
  const [query, setQuery] = useState(initialQuery ?? '');
  const [shop, setShop] = useState('');
  const [locale, setLocale] = useState<LocaleFilter>('');
  const [tier, setTier] = useState<TierFilter>('');
  const [limitedOnly, setLimitedOnly] = useState(false);
  const [sort, setSort] = useState<ShopSort>('name');

  const matches = useMemo(
    () => sortItems(filterShopItems(SHOP_ITEMS, { query, shop, locale, tier, limitedOnly }), sort, tier),
    [query, shop, locale, tier, limitedOnly, sort],
  );
  // Show more raises the limit for the current filters only; any change to a filter starts again at MAX_SHOWN.
  const filterKey = JSON.stringify([query, shop, locale, tier, limitedOnly, sort]);
  const [more, setMore] = useState({ key: '', count: 0 });
  const limit = MAX_SHOWN + (more.key === filterKey ? more.count : 0);
  const shown = matches.slice(0, limit);
  const columns = tier ? TIERS.filter((t) => t.key === tier) : TIERS;
  const filtered = query !== '' || shop !== '' || locale !== '' || tier !== '' || limitedOnly;

  // Copies the row as printed, for the tiers on screen (no conversion or arithmetic).
  const copyRow = async (item: (typeof SHOP_ITEMS)[number]) => {
    const ok = await copyText(priceRowText(item, columns));
    onNotify?.(copyResultText(ok));
  };
  const copyButton = (item: (typeof SHOP_ITEMS)[number]) => (
    <button type="button" className={styles.btn} onClick={() => copyRow(item)} aria-label={`Copy price of ${item.name}`} title="Copy this price">
      <Copy size={16} aria-hidden="true" />
    </button>
  );

  const clear = () => {
    setQuery(EMPTY_SHOP_FILTER.query);
    setShop(EMPTY_SHOP_FILTER.shop);
    setLocale(EMPTY_SHOP_FILTER.locale);
    setTier(EMPTY_SHOP_FILTER.tier);
    setLimitedOnly(EMPTY_SHOP_FILTER.limitedOnly);
    setSort('name');
  };

  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Prices</h1>
        <span className={pr.badge}>Third-party price list, not official rules</span>
      </div>
      <Card>
        <SectionHeader icon={Coins} title="Price lookup" />
        <div className={pr.filters}>
          <label className={`${styles.field} ${pr.grow}`}>
            <span className={styles.fieldLabel}>Search items</span>
            <input
              className={styles.input}
              type="search"
              autoFocus={canHover}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="For example: chain mail"
            />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Shop</span>
            <select className={styles.input} value={shop} onChange={(e) => setShop(e.target.value)}>
              <option value="">All shops</option>
              {SHOPS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <div className={pr.localeField}>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Locale</span>
              <select className={styles.input} value={locale} onChange={(e) => setLocale(e.target.value as LocaleFilter)}>
                <option value="">Any locale</option>
                <option value="rural">Rural</option>
                <option value="urban">Urban</option>
                <option value="premium">Premium</option>
              </select>
            </label>
            <span className={`${styles.muted} ${pr.localeNote}`} data-testid="locale-note">
              Items with no locale marks are always shown.
            </span>
          </div>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Price tier</span>
            <select className={styles.input} value={tier} onChange={(e) => setTier(e.target.value as TierFilter)}>
              <option value="">All tiers</option>
              <option value="cheap">Cheap</option>
              <option value="normal">Normal</option>
              <option value="expensive">Expensive</option>
            </select>
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Sort by</span>
            <select className={styles.input} value={sort} onChange={(e) => setSort(e.target.value as ShopSort)}>
              <option value="name">Name</option>
              <option value="price">Price (lowest first)</option>
            </select>
          </label>
        </div>
        <div className={pr.actions}>
          <label className={pr.check2}>
            <input type="checkbox" checked={limitedOnly} onChange={(e) => setLimitedOnly(e.target.checked)} />
            Limited stock only
          </label>
          <button type="button" className={styles.btn} onClick={clear} disabled={!filtered && sort === 'name'}>
            Clear
          </button>
        </div>
        {shop && <ShopLine shopId={shop} />}
        <p className={styles.muted} aria-live="polite" data-testid="result-count">
          {matches.length === 0
            ? 'No items match.'
            : matches.length > shown.length
              ? `Showing the first ${shown.length} of ${matches.length} items. Refine your search or show more.`
              : `${matches.length} ${matches.length === 1 ? 'item' : 'items'}`}
        </p>

        {shown.length > 0 && !isNarrow && (
          <table className={pr.table}>
            <thead>
              <tr>
                <th scope="col">Item</th>
                {columns.map((c) => (
                  <th key={c.key} scope="col">
                    {c.label}
                  </th>
                ))}
                <th scope="col">Availability</th>
                <th scope="col">Copy</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((item) => (
                <tr key={item.id}>
                  <th scope="row" className={pr.itemCell}>
                    <span className={pr.itemName}>{item.name}</span> <ItemMarkers item={item} />
                    <div className={styles.muted}>{[shopName(item.shop), ...item.section.map(displayHeading)].join(' / ')}</div>
                  </th>
                  {columns.map((c) => (
                    <td key={c.key}>
                      <Price cell={item[c.key]} itemId={item.id} tier={c.key} />
                    </td>
                  ))}
                  <td>
                    <Marks item={item} />
                  </td>
                  <td>{copyButton(item)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {shown.length > 0 && isNarrow && (
          <ul className={pr.cards}>
            {shown.map((item) => (
              <li key={item.id} className={pr.card}>
                <div className={pr.itemName}>
                  {item.name} <ItemMarkers item={item} />
                </div>
                <div className={styles.muted}>{[shopName(item.shop), ...item.section.map(displayHeading)].join(' / ')}</div>
                <div className={pr.cardPrices}>
                  {columns.map((c) => (
                    <span key={c.key}>
                      {c.label}: <Price cell={item[c.key]} itemId={item.id} tier={c.key} />
                    </span>
                  ))}
                </div>
                <Marks item={item} />
                <div>{copyButton(item)}</div>
              </li>
            ))}
          </ul>
        )}
        {matches.length > shown.length && (
          <button type="button" className={styles.btn} onClick={() => setMore({ key: filterKey, count: limit })}>
            Show {Math.min(MAX_SHOWN, matches.length - shown.length)} more
          </button>
        )}
      </Card>

      <Card>
        <SectionHeader icon={Coins} title="Reference tables" />
        {REFERENCE_TABLES.map((t) => (
          <ReferenceTableView key={t.id} table={t} />
        ))}
      </Card>

      <p className={styles.muted} data-testid="attribution">
        {ATTRIBUTION}
      </p>
    </div>
  );
}
