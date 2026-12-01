/**
 * Price pieces shared by the DM Prices page and the Generators shop menu: the correction markers, the price cell, the
 * locale chips and the Hard Sell / Selling Cap line. They show the catalog as printed (D&D Shop Catalog V-1.8,
 * third-party fan content, not official rules) and compute nothing.
 */
import { useState, type ReactNode } from 'react';
import { SHOPS, SOURCE_ISSUES, type PriceCell, type ReferenceTable, type ShopItem, type SourceIssue } from '../../data/shop-catalog';
import { formatLocaleMarks } from '../../logic/dm-shop-prices';
import { Tooltip } from '../shared/Tooltip';
import styles from './dm.module.css';
import pr from './prices.module.css';

export type ShopTier = 'normal' | 'cheap' | 'expensive';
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
export function NoteMarker({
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

export function Price({ cell, itemId, tier }: { cell: PriceCell | null; itemId: string; tier: string }) {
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
export function ItemMarkers({ item }: { item: ShopItem }) {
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
export function Marks({ item }: { item: ShopItem }) {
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

export function ShopLine({ shopId, tier }: { shopId: string; tier?: ShopTier }) {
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
        <strong>{label}</strong> (daily):{' '}
        {tier ? (
          <>{amount(c, tier, label)}</>
        ) : (
          <>
            Normal {amount(c, 'normal', label)}, Cheap {amount(c, 'cheap', label)}, Expensive {amount(c, 'expensive', label)}
          </>
        )}
      </div>
    ) : null;
  if (!shop.hardSell && !shop.sellingCap && !shop.tradeGoods && (tier || !shop.note)) return null;
  return (
    <div className={styles.muted} data-testid="shop-info">
      {caps('Hard Sell', shop.hardSell)}
      {caps('Selling Cap', shop.sellingCap)}
      {shop.tradeGoods && <div>Trade goods accepted.</div>}
      {!tier && shop.note && <div>{shop.note}</div>}
    </div>
  );
}

/** One collapsed reference table (d% availability tables, and so on). */
export function ReferenceTableView({ table: t }: { table: ReferenceTable }) {
  return (
    <details className={pr.details}>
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
  );
}