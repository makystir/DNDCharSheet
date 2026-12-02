/**
 * Magic items and crafting tabs of the DM Reference page. The browser lists the SRD 5.2.1 and DMG 2024 catalogs the
 * app already ships; values and crafting numbers come from src/data/dmg-magic-economy.ts (DMG 2024 p.217-220).
 */
import { useMemo, useState } from 'react';
import { Card } from '../shared/Card';
import { CalculatedValue } from '../shared/CalculatedValue';
import type { DmApi } from './dmApi';
import { EntryActions, RefTableView } from './ReferenceParts';
import {
  AWARD_RARITIES,
  CRAFTING,
  CRAFTING_FOOTNOTE,
  CRAFTING_RULES,
  CRAFTING_SOURCE,
  ITEM_RARITIES,
  ITEM_RARITY_LABEL,
  MAGIC_ITEM_TOOLS,
  RARITY_VALUE_GP,
  VALUE_FOOTNOTE,
  VALUE_INCORPORATED,
  VALUE_SOURCE,
  type AwardRarity,
} from '../../data/dmg-magic-economy';
import { browserItems, browserItemText, craftingEstimate, filterBrowserItems, MAX_WORKERS, rarityValue } from '../../logic/dm-magic-economy';
import { formatNumber } from '../../logic/dm-format';
import type { DmItemRarity } from '../../types/dm';
import pr from './prices.module.css';
import styles from './dm.module.css';

interface PanelProps {
  dm: DmApi;
  onNotify: (text: string) => void;
}

/** How many matches are drawn at once (the catalogs hold several hundred items). */
const BROWSER_PAGE = 40;

export function MagicItemsPanel({ dm, onNotify }: PanelProps) {
  const [query, setQuery] = useState('');
  const [rarity, setRarity] = useState<DmItemRarity | ''>('');
  const [category, setCategory] = useState('');
  const [limit, setLimit] = useState(BROWSER_PAGE);
  const all = browserItems();
  const categories = useMemo(() => [...new Set(all.map((i) => i.category))].sort(), [all]);
  const shown = useMemo(() => filterBrowserItems(all, { query, rarity, category }), [all, query, rarity, category]);
  const reset = () => setLimit(BROWSER_PAGE);
  return (
    <div>
      <p className={styles.muted}>
        Magic items from the SRD 5.2.1 (full text) and the Dungeon Master's Guide 2024 (short summaries; read the book for the full rules).
        Values are the {VALUE_SOURCE} figures for the item's rarity.
      </p>
      <div className={pr.filters}>
        <label className={`${styles.field} ${pr.grow}`}>
          <span className={styles.fieldLabel}>Search magic items</span>
          <input
            className={styles.input}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              reset();
            }}
          />
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Rarity</span>
          <select
            className={styles.input}
            value={rarity}
            onChange={(e) => {
              setRarity(e.target.value as DmItemRarity | '');
              reset();
            }}
          >
            <option value="">All rarities</option>
            {ITEM_RARITIES.map((r) => (
              <option key={r} value={r}>
                {ITEM_RARITY_LABEL[r]}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Category</span>
          <select
            className={styles.input}
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              reset();
            }}
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className={styles.muted} aria-live="polite" data-testid="result-count">
        {shown.length === 0 ? 'No matches.' : shown.length > limit ? `${limit} of ${shown.length} shown.` : `${shown.length} shown.`}
      </p>
      {shown.slice(0, limit).map((i) => {
        const single = i.rarities.length === 1 ? i.rarities[0] : undefined;
        const value = single ? rarityValue(single, false) : null;
        return (
          <Card key={i.key}>
            <h2 className={styles.pageTitle}>{i.name}</h2>
            <p className={styles.muted}>
              {i.typeDetail ? `${i.category} (${i.typeDetail})` : i.category}, {i.rarityText}. {i.attunement}.
            </p>
            {single && (
              <p>
                Value:{' '}
                {value ? (
                  <CalculatedValue label={`${i.name} value`} breakdown={value}>
                    {formatNumber(value.total)} GP
                  </CalculatedValue>
                ) : (
                  'Priceless'
                )}
                {(i.category === 'Potion' || i.category === 'Scroll') && (
                  <span className={styles.muted}> (halve it if this is a consumable other than a Spell Scroll)</span>
                )}
              </p>
            )}
            <details>
              <summary>Description</summary>
              {i.description.split('\n').map((p, k) => (
                <p key={k}>{p}</p>
              ))}
              <p className={styles.muted}>Source: {i.source}</p>
            </details>
            <EntryActions dm={dm} onNotify={onNotify} name={i.name} text={browserItemText(i)} />
          </Card>
        );
      })}
      {shown.length > limit && (
        <button type="button" className={styles.btn} onClick={() => setLimit((l) => l + BROWSER_PAGE)}>
          Show more
        </button>
      )}
    </div>
  );
}

export function CraftingPanel() {
  const [rarity, setRarity] = useState<AwardRarity>('uncommon');
  const [consumable, setConsumable] = useState(false);
  const [workers, setWorkers] = useState('1');
  const est = craftingEstimate(rarity, consumable, Number(workers));
  const value = rarityValue(rarity, consumable);
  return (
    <div>
      <Card>
        <h2 className={styles.pageTitle}>Magic item values</h2>
        <RefTableView
          table={{
            caption: VALUE_SOURCE,
            headers: ['Rarity', 'Value'],
            rows: ITEM_RARITIES.map((r) => {
              const gp = RARITY_VALUE_GP[r];
              return [ITEM_RARITY_LABEL[r], gp === null ? 'Priceless' : `${formatNumber(gp)} GP`];
            }),
          }}
        />
        <p className={styles.muted}>{VALUE_FOOTNOTE}</p>
        <p className={styles.muted}>{VALUE_INCORPORATED}</p>
      </Card>
      <Card>
        <h2 className={styles.pageTitle}>Crafting time and cost</h2>
        <div className={pr.filters}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Item rarity</span>
            <select className={styles.input} value={rarity} onChange={(e) => setRarity(e.target.value as AwardRarity)}>
              {AWARD_RARITIES.map((r) => (
                <option key={r} value={r}>
                  {ITEM_RARITY_LABEL[r]}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Characters working on it</span>
            <input className={styles.input} type="number" min={1} max={MAX_WORKERS} value={workers} onChange={(e) => setWorkers(e.target.value)} />
          </label>
          <label className={styles.row}>
            <input type="checkbox" checked={consumable} onChange={(e) => setConsumable(e.target.checked)} />
            <span>Consumable (not a Spell Scroll)</span>
          </label>
        </div>
        <div className={styles.summaryGrid} data-testid="crafting-result">
          <div className={styles.stat}>
            <span className={styles.statLabel}>Time</span>
            <span className={styles.statValue}>
              <CalculatedValue label="Crafting time" breakdown={est.days}>
                {formatNumber(est.days.total)} days
              </CalculatedValue>
            </span>
          </div>
          <div className={styles.stat}>
            <span className={styles.statLabel}>Cost</span>
            <span className={styles.statValue}>
              <CalculatedValue label="Crafting cost" breakdown={est.cost}>
                {formatNumber(est.cost.total)} GP
              </CalculatedValue>
            </span>
          </div>
          {value && (
            <div className={styles.stat}>
              <span className={styles.statLabel}>Value</span>
              <span className={styles.statValue}>
                <CalculatedValue label="Item value" breakdown={value}>
                  {formatNumber(value.total)} GP
                </CalculatedValue>
              </span>
            </div>
          )}
        </div>
        {Number(workers) > 2 && <p className={styles.muted}>Normally only one other character can assist; the DM might allow more.</p>}
        <p className={styles.muted}>Halved and divided amounts are rounded down (PHB 2024, "Round Down").</p>
        <RefTableView
          table={{
            caption: CRAFTING_SOURCE,
            headers: ['Item rarity', 'Time', 'Cost'],
            rows: AWARD_RARITIES.map((r) => [ITEM_RARITY_LABEL[r], `${CRAFTING[r].days} days`, `${formatNumber(CRAFTING[r].costGp)} GP`]),
          }}
        />
        <p className={styles.muted}>{CRAFTING_FOOTNOTE}</p>
        {CRAFTING_RULES.map((r) => (
          <p key={r.title}>
            <strong>{r.title}.</strong> {r.text}
          </p>
        ))}
        <RefTableView table={{ caption: 'DMG 2024 p.220, "Magic Item Tools"', headers: ['Item category', 'Required tool'], rows: MAGIC_ITEM_TOOLS.map((t) => [t.category, t.tool]) }} />
      </Card>
    </div>
  );
}
