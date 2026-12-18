/**
 * The menu of a place note (campaign pack format 1.1, or a generated tavern or shop saved to the journal). It looks like
 * the Generators page menus (same ShopMenuView styles) and has the same Copy as text.
 *
 * Two kinds of price appear. A line with a catalog reference shows the printed price of the third-party shop catalog (D&D
 * Shop Catalog V-1.8, not official rules) for the menu's tier, with the catalog attribution below. A line with its own
 * `priceText` shows that price, which is the DM's homebrew and is not checked against a rulebook. Nothing is computed, so
 * there is no calculated-totals breakdown.
 *
 * ui-parity: PWACharSheet has no shop, price or menu feature, so there is no counterpart to match.
 */
import { useState } from 'react';
import { Copy } from 'lucide-react';
import { ATTRIBUTION } from '../../data/shop-catalog';
import type { DmNote } from '../../types/dm';
import { MENU_ITEM_KIND_INFO, menuItemCount, menuLine, menuTier, menuTierLabel, menuUsesCatalog, placeMenuText } from '../../logic/dm-menu';
import { resolveShopItemTooltip, type TooltipContent } from '../../logic/tooltip-content';
import { ContentTooltip, MaybeContentTooltip } from '../shared/ContentTooltip';
import { Price } from './priceParts';
import styles from './dm.module.css';
import jr from './journal.module.css';
import sm from './shopMenu.module.css';

const LIMITED_STOCK_TOOLTIP: TooltipContent = {
  title: 'Limited stock',
  sections: [{ label: 'What it means', text: 'Only a few are for sale. The place may run out, or the DM may decide how many are left.' }],
};

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function PlaceMenuView({ note, limit }: { note: DmNote; limit?: number }) {
  const menu = note.menu;
  const [status, setStatus] = useState('');
  const [showAll, setShowAll] = useState(false);
  if (!menu) return null;
  const usesCatalog = menuUsesCatalog(menu);
  const count = menuItemCount(menu);
  // With a limit (the Play scene) only the first lines show until Show all; the other lines are not removed.
  const capped = limit !== undefined && !showAll && count > limit;
  const cap = capped && limit !== undefined ? limit : Number.POSITIVE_INFINITY;
  const before: number[] = [];
  menu.sections.reduce((n, s) => {
    before.push(n);
    return n + s.items.length;
  }, 0);
  const lines = menu.sections
    .map((s, si) => ({ section: s, lines: s.items.slice(0, Math.max(cap - before[si], 0)).map((item) => menuLine(menu, item)) }))
    .filter((l) => l.lines.length > 0 || !capped);
  const hasOwnPrice = menu.sections.some((s) => s.items.some((i) => i.priceText !== undefined));
  const copy = async () => setStatus((await copyText(placeMenuText(menu, note.title))) ? 'Copied.' : 'Could not copy. Select the text instead.');
  return (
    <section className={sm.menu} aria-label="Menu" data-testid="place-menu">
      <div className={sm.menuHead}>
        <h3 className={sm.menuTitle}>{menu.title ?? 'Menu'}</h3>
        <span className={styles.muted}>
          {count} {count === 1 ? 'item' : 'items'}
          {usesCatalog ? `, ${menuTierLabel(menuTier(menu))} catalog prices` : ''}.
        </span>
      </div>
      {lines.map(({ section, lines: sectionLines }, si) => (
        <div key={`${si}-${section.name ?? ''}`}>
          {section.name && <h4 className={sm.group}>{section.name}</h4>}
          <ul className={sm.items} aria-label={section.name ?? 'Menu items'}>
            {sectionLines.map((line, ii) => {
              const { item, catalog, catalogPrice, price } = line;
              const kind = MENU_ITEM_KIND_INFO[item.kind];
              const catalogShown = catalog !== undefined && catalogPrice !== undefined && price === catalogPrice.text && item.priceText === undefined;
              return (
                <li key={`${ii}-${item.name}`} className={sm.item}>
                  <div className={sm.itemName}>
                    {catalog ? <MaybeContentTooltip content={resolveShopItemTooltip(catalog)}>{item.name}</MaybeContentTooltip> : item.name}
                  </div>
                  <div className={sm.itemLine}>
                    <span className={sm.price}>
                      {price === undefined ? (
                        <span className={styles.muted}>No price listed</span>
                      ) : catalogShown && catalogPrice ? (
                        <Price cell={catalogPrice} itemId={catalog.id} tier={menuTier(menu)} />
                      ) : (
                        price
                      )}
                    </span>
                    {item.kind !== 'other' && (
                      <ContentTooltip
                        className={jr.factTrigger}
                        content={{ title: kind.label, sections: [{ label: 'What it is', text: kind.description }] }}
                        ariaLabel={`About ${kind.label} lines`}
                      >
                        {kind.label}
                      </ContentTooltip>
                    )}
                    {item.limitedStock && (
                      <ContentTooltip className={jr.factTrigger} content={LIMITED_STOCK_TOOLTIP} ariaLabel="About limited stock">
                        Limited stock
                      </ContentTooltip>
                    )}
                    {catalogPrice !== undefined && item.priceText !== undefined && item.priceText !== catalogPrice.text && (
                      <span className={styles.muted}>Catalog: {catalogPrice.text}</span>
                    )}
                  </div>
                  {item.description && <span className={styles.muted}>{item.description}</span>}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {hasOwnPrice && (
        <p className={styles.muted}>Prices written for this place are the DM's own and are not checked against a rulebook.</p>
      )}
      {usesCatalog && (
        <p className={styles.muted} data-testid="menu-attribution">
          {ATTRIBUTION}
        </p>
      )}
      {limit !== undefined && count > limit && (
        <button type="button" className={styles.btn} aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Show fewer' : `Show all ${count} items`}
        </button>
      )}
      <div className={styles.row}>
        <button type="button" className={styles.btn} onClick={copy} aria-label={`Copy the menu of ${note.title} as text`}>
          <Copy size={14} aria-hidden="true" /> Copy menu
        </button>
        <span className={styles.muted} role="status" aria-live="polite">
          {status}
        </span>
      </div>
    </section>
  );
}
