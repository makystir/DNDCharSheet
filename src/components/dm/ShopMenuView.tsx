/**
 * The priced menu of a generated shop or tavern (Generators page). Every price is the item's own printed catalog cell
 * for the chosen tier (D&D Shop Catalog V-1.8, third-party fan content, not official rules); nothing is computed here,
 * so there is no calculated-totals breakdown. Item names open the shared content tooltip when the name matches a spell,
 * weapon, armor or equipment entry.
 *
 * ui-parity: PWACharSheet has no shop, price or menu generator, so there is no counterpart to match. This follows the
 * Generators and Prices page conventions (the shared priceParts chips, styles.muted, dm.module.css fields).
 */
import { Dices, Search } from 'lucide-react';
import { ATTRIBUTION, REFERENCE_TABLES, SHOP_ITEMS } from '../../data/shop-catalog';
import {
  NO_MENU_TEXT,
  canReplaceMenuItem,
  groupMenu,
  menuSourceFor,
  tierPrice,
  type ShopMenu,
} from '../../logic/dm-shop-menu';
import { shopName } from '../../logic/dm-shop-prices';
import { resolveShopItemTooltip } from '../../logic/tooltip-content';
import { MaybeContentTooltip } from '../shared/ContentTooltip';
import { ItemMarkers, Marks, Price, ReferenceTableView, ShopLine } from './priceParts';
import styles from './dm.module.css';
import sm from './shopMenu.module.css';

const ITEM_BY_ID = new Map(SHOP_ITEMS.map((i) => [i.id, i]));
const LOCALE_LABEL = { rural: 'Rural', urban: 'Urban', premium: 'Premium' } as const;
const TIER_LABEL = { cheap: 'Cheap', normal: 'Normal', expensive: 'Expensive' } as const;

interface ShopMenuViewProps {
  menu: ShopMenu;
  /** Replaces the no-menu message, for a DMG shop type the catalog has no shop for. */
  noMenuText?: string;
  onReplace: (itemId: string) => void;
  /** Opens the Prices page with this item's name as the search, to see its full catalog entry. */
  onOpenPrices?: (itemName: string) => void;
}

export function ShopMenuView({ menu, noMenuText, onReplace, onOpenPrices }: ShopMenuViewProps) {
  const source = menuSourceFor(menu.kindId);
  const { locale, tier } = menu.options;
  const groups = groupMenu(menu);
  const count = menu.entries.length;
  const tables = (source?.referenceTables ?? [])
    .map((id) => REFERENCE_TABLES.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => !!t);

  if (menu.empty === 'no-catalog-shop') {
    return (
      <section className={sm.menu} aria-label="Shop menu">
        <h4 className={sm.menuTitle}>Menu</h4>
        <p className={styles.muted}>{noMenuText ?? NO_MENU_TEXT}</p>
        <p className={styles.muted}>{ATTRIBUTION}</p>
      </section>
    );
  }

  return (
    <section className={sm.menu} aria-label="Shop menu">
      <div className={sm.menuHead}>
        <h4 className={sm.menuTitle}>Menu</h4>
        <span className={styles.muted}>
          {LOCALE_LABEL[locale]} locale, {TIER_LABEL[tier]} prices, {count} {count === 1 ? 'item' : 'items'}.
        </span>
      </div>
      {menu.nearest && source && (
        <span className={styles.muted}>Priced from the catalog's {shopName(source.shop)}, the nearest shop type.</span>
      )}
      {source && <ShopLine shopId={source.shop} tier={tier} />}
      {menu.empty === 'none-in-locale-and-tier' && (
        <p className={styles.muted}>
          The catalog lists nothing for this shop at {LOCALE_LABEL[locale]} / {TIER_LABEL[tier]}. Try another locale or tier.
        </p>
      )}
      {groups.map((g) => (
        <div key={g.theme ? 'theme' : `${g.heading}|${g.subheading ?? ''}`}>
          <h5 className={sm.group}>
            {g.heading}
            {g.subheading && <span className={sm.subheading}>{g.subheading}</span>}
          </h5>
          <ul className={sm.items}>
            {g.entries.map((entry) => {
              const item = ITEM_BY_ID.get(entry.itemId);
              if (!item) return null;
              const can = canReplaceMenuItem(menu, item.id);
              const full = (source?.fullSections ?? []).includes(item.section[0]) && !entry.theme;
              return (
                <li key={item.id} className={sm.item}>
                  <div className={sm.itemName}>
                    <MaybeContentTooltip content={resolveShopItemTooltip(item)}>{item.name}</MaybeContentTooltip>{' '}
                    <ItemMarkers item={item} />
                  </div>
                  <div className={sm.itemLine}>
                    <span className={sm.price}>
                      <Price cell={tierPrice(item, tier)} itemId={item.id} tier={tier} />
                    </span>
                    <span className={styles.muted}>
                      Range: {item.cheap?.text ?? '-'} to {item.expensive?.text ?? '-'}
                    </span>
                    <Marks item={item} />
                    {onOpenPrices && (
                      <button
                        type="button"
                        className={sm.replace}
                        aria-label={`Look up ${item.name} on the Prices page`}
                        title="Look up on the Prices page"
                        onClick={() => onOpenPrices(item.name)}
                      >
                        <Search size={14} aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      className={sm.replace}
                      aria-label={`Replace ${item.name}`}
                      aria-disabled={!can}
                      title={full ? 'Services are always listed' : can ? 'Swap for another item' : 'No other item to swap in'}
                      onClick={() => can && onReplace(item.id)}
                    >
                      <Dices size={14} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {tables.map((t) => (
        <ReferenceTableView key={t.id} table={t} />
      ))}
      <p className={styles.muted}>
        Stock size and which items appear are this app's own choices, not from the catalog or a rulebook. Limited-stock items
        are picked half as often.
      </p>
      <p className={styles.muted} data-testid="menu-attribution">
        {ATTRIBUTION}
      </p>
    </section>
  );
}