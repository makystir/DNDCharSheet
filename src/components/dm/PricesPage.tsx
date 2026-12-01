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
import { useMemo, useState, type ReactNode } from 'react';
import { Coins } from 'lucide-react';
import {
  ATTRIBUTION,
  REFERENCE_TABLES,
  SHOPS,
  SHOP_ITEMS,
  SOURCE_ISSUES,
  type PriceCell,
  type ShopItem,
  type SourceIssue,
} from '../../data/shop-catalog';
import {
  EMPTY_SHOP_FILTER,
  filterShopItems,
  formatLocaleMarks,
  shopName,
  sortItems,
  type LocaleFilter,
  type ShopSort,
  type TierFilter,
} from '../../logic/dm-shop-prices';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { Card } from '../shared/Card';
import { Tooltip } from '../shared/Tooltip';
import { SectionHeader } from '../shared/SectionHeader';
import styles from './dm.module.css';
import pr from './prices.module.css';

/** Most rows drawn at once, to keep typing fast. */
const MAX_SHOWN = 200;

const TIERS: Array<{ key: 'normal' | 'cheap' | 'expensive'; label: string }> = [
  { key: 'normal', label: 'Normal' },
  { key: 'cheap', label: 'Cheap' },
  { key: 'expensive', label: 'Expensive' },
];

/** Flagged issues (ambiguous, left as printed) by item id. */
const FLAGGED_BY_ITEM = new Map<string, SourceIssue[]>();
/** Corrected issues by item id, for the reason text of a corrected item. */
const CORRECTED_BY_ITEM = new Map<string, SourceIssue[]>();
for (const issue of SOURCE_ISSUES) {
  if (!issue.itemId) continue;
  const map = issue.resolution === 'flagged' ? FLAGGED_BY_ITEM : issue.resolution === 'corrected' ? CORRECTED_BY_ITEM : null;
  if (!map) continue;
  map.set(issue.itemId, [...(map.get(issue.itemId) ?? []), issue]);
}

/**
 * A small button that opens the shared Tooltip on hover, focus, click or tap (the same mechanism as the other
 * Prices markers). Closes on mouse leave, blur, Escape or a press outside.
 */
function NoteMarker({
  id,
  className,
  label,
  ariaLabel,
  title,
  children,
}: {
  id: string;
  className: string;
  label: string;
  ariaLabel?: string;
  title: string;
  children: ReactNode;
}) {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const tipId = `tooltip-${id}`;
  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={ariaLabel}
        aria-describedby={anchorEl ? tipId : undefined}
        onMouseEnter={(e) => setAnchorEl(e.currentTarget)}
        onMouseLeave={() => setAnchorEl(null)}
        onFocus={(e) => setAnchorEl(e.currentTarget)}
        onClick={(e) => setAnchorEl(e.currentTarget)}
      >
        {label}
      </button>
      {anchorEl && (
        <Tooltip anchorEl={anchorEl} title={title} id={tipId} onClose={() => setAnchorEl(null)}>
          {children}
        </Tooltip>
      )}
    </>
  );
}

function Price({ cell, itemId, tier }: { cell: PriceCell | null; itemId: string; tier: string }) {
  if (!cell) return <>-</>;
  if (cell.original === undefined) return <>{cell.text}</>;
  return (
    <>
      {cell.text}
      <NoteMarker
        id={`corrected-${itemId}-${tier}`}
        className={pr.corrected}
        label="*"
        ariaLabel={`Corrected from source, printed ${cell.original}`}
        title="Corrected from source"
      >
        <p>
          The catalog prints "{cell.original}". It is shown as "{cell.text}"
          {cell.note ? `. ${cell.note}` : " because the printed value breaks the catalog's own pattern."}
        </p>
      </NoteMarker>
    </>
  );
}

/** Items whose name or section heading was corrected, and items with flagged (ambiguous) issues. */
function ItemMarkers({ item }: { item: ShopItem }) {
  const flagged = FLAGGED_BY_ITEM.get(item.id);
  const reasons = (CORRECTED_BY_ITEM.get(item.id) ?? []).filter((i) => i.corrected !== i.printed);
  const nameChanged = item.originalName !== undefined || item.originalSection !== undefined;
  return (
    <>
      {item.note && <span className={styles.muted}>{item.note}</span>}
      {nameChanged && (
        <NoteMarker id={`corrected-name-${item.id}`} className={pr.corrected} label="corrected from source" title="Corrected from source">
          {item.originalName !== undefined && (
            <p>
              The catalog prints the name "{item.originalName}". It is shown as "{item.name}".
            </p>
          )}
          {item.originalSection !== undefined && (
            <p>
              The catalog prints the heading "{item.originalSection[item.originalSection.length - 1]}". It is shown as "
              {item.section[item.section.length - 1]}".
            </p>
          )}
          {reasons.map((r) => (
            <p key={r.field}>{r.resolutionNote}</p>
          ))}
        </NoteMarker>
      )}
      {flagged && (
        <NoteMarker id={`check-${item.id}`} className={pr.check} label="check source" title="Check the source">
          <p>The printed catalog may have an error here. The price is shown as printed.</p>
          {flagged.map((n) => (
            <div key={n.field}>
              <p>
                {n.field}: printed "{n.printed}". {n.resolutionNote}
              </p>
              {n.candidates && <p>Possible values: {n.candidates.join('; ')}.</p>}
            </div>
          ))}
        </NoteMarker>
      )}
    </>
  );
}
function Marks({ item }: { item: ShopItem }) {
  const marks = formatLocaleMarks(item);
  if (marks.length === 0) return null;
  return (
    <span className={pr.marks}>
      {marks.map((m) => (
        <span key={m} className={m === 'Limited stock' ? pr.limited : styles.chip}>
          {m}
        </span>
      ))}
    </span>
  );
}

function ShopLine({ shopId }: { shopId: string }) {
  const shop = SHOPS.find((s) => s.id === shopId);
  if (!shop) return null;
  const amount = (c: { normal: string; cheap: string; expensive: string; original?: Partial<Record<'normal' | 'cheap' | 'expensive', string>> }, tier: 'normal' | 'cheap' | 'expensive', label: string) => {
    const original = c.original?.[tier];
    return (
      <>
        {c[tier]}
        {original !== undefined && (
          <NoteMarker
            id={`corrected-${shopId}-${label}-${tier}`}
            className={pr.corrected}
            label="*"
            ariaLabel={`Corrected from source, printed ${original}`}
            title="Corrected from source"
          >
            <p>The catalog prints "{original}". It is shown as "{c[tier]}".</p>
          </NoteMarker>
        )}
      </>
    );
  };
  const caps = (label: string, c?: { normal: string; cheap: string; expensive: string; original?: Partial<Record<'normal' | 'cheap' | 'expensive', string>> }) =>
    c ? (
      <div>
        <strong>{label}</strong> (daily): Normal {amount(c, 'normal', label)}, Cheap {amount(c, 'cheap', label)}, Expensive {amount(c, 'expensive', label)}
      </div>
    ) : null;
  if (!shop.hardSell && !shop.sellingCap && !shop.tradeGoods && !shop.note) return null;
  return (
    <div className={styles.muted} data-testid="shop-info">
      {caps('Hard Sell', shop.hardSell)}
      {caps('Selling Cap', shop.sellingCap)}
      {shop.tradeGoods && <div>Trade goods accepted.</div>}
      {shop.note && <div>{shop.note}</div>}
    </div>
  );
}

export function PricesPage() {
  const isNarrow = useMediaQuery('(max-width: 767px)');
  const [query, setQuery] = useState('');
  const [shop, setShop] = useState('');
  const [locale, setLocale] = useState<LocaleFilter>('');
  const [tier, setTier] = useState<TierFilter>('');
  const [limitedOnly, setLimitedOnly] = useState(false);
  const [sort, setSort] = useState<ShopSort>('name');

  const matches = useMemo(
    () => sortItems(filterShopItems(SHOP_ITEMS, { query, shop, locale, tier, limitedOnly }), sort, tier),
    [query, shop, locale, tier, limitedOnly, sort],
  );
  const shown = matches.slice(0, MAX_SHOWN);
  const columns = tier ? TIERS.filter((t) => t.key === tier) : TIERS;
  const filtered = query !== '' || shop !== '' || locale !== '' || tier !== '' || limitedOnly;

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
        <h1 className={styles.pageTitle}>
          Prices <span className={pr.badge}>Third-party price list, not official rules</span>
        </h1>
      </div>
      <Card>
        <SectionHeader icon={Coins} title="Price lookup" />
        <div className={pr.filters}>
          <label className={`${styles.field} ${pr.grow}`}>
            <span className={styles.fieldLabel}>Search items</span>
            <input
              className={styles.input}
              type="search"
              autoFocus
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
          <div>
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
            : matches.length > MAX_SHOWN
              ? `Showing the first ${MAX_SHOWN} of ${matches.length} items. Refine your search to see the rest.`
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
              </tr>
            </thead>
            <tbody>
              {shown.map((item) => (
                <tr key={item.id}>
                  <th scope="row" className={pr.itemCell}>
                    <span className={pr.itemName}>{item.name}</span> <ItemMarkers item={item} />
                    <div className={styles.muted}>{[shopName(item.shop), ...item.section].join(' / ')}</div>
                  </th>
                  {columns.map((c) => (
                    <td key={c.key}>
                      <Price cell={item[c.key]} itemId={item.id} tier={c.key} />
                    </td>
                  ))}
                  <td>
                    <Marks item={item} />
                  </td>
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
                <div className={styles.muted}>{[shopName(item.shop), ...item.section].join(' / ')}</div>
                <div className={pr.cardPrices}>
                  {columns.map((c) => (
                    <span key={c.key}>
                      {c.label}: <Price cell={item[c.key]} itemId={item.id} tier={c.key} />
                    </span>
                  ))}
                </div>
                <Marks item={item} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <SectionHeader icon={Coins} title="Reference tables" />
        {REFERENCE_TABLES.map((t) => (
          <details key={t.id} className={pr.details}>
            <summary className={pr.summary}>{t.title}</summary>
            <div className={pr.tableWrap}>
              <table className={pr.table}>
                <thead>
                  <tr>
                    {t.columns.map((c) => (
                      <th key={c} scope="col">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {t.rows.map((row, i) => (
                    <tr key={i}>
                      {row.map((cell, j) => (
                        <td key={j}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {t.note && <p className={styles.muted}>{t.note}</p>}
            {t.corrections?.map((x) => (
              <p key={x.original} className={styles.muted}>
                Corrected from source: the catalog prints "{x.original}" and it is shown as "{x.corrected}".
              </p>
            ))}
          </details>
        ))}
      </Card>

      <p className={styles.muted} data-testid="attribution">
        {ATTRIBUTION}
      </p>
    </div>
  );
}
