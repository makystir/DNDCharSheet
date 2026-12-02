/**
 * Treasure page "Item tracker" tab: the magic items handed out (a ledger), the DMG 2024 Magic Item Tracker (p.219) counts
 * against "Magic Items Awarded by Level" (p.218), and the players' wish lists (p.218 "Player Wish List").
 */
import { useState } from 'react';
import type { DmApi } from './dmApi';
import type { DmCampaign, DmItemLedgerEntry, DmItemRarity, DmWishListEntry } from '../../types/dm';
import {
  ARTIFACTS_OMITTED_TEXT,
  AWARDED_BY_LEVEL,
  AWARDED_SOURCE,
  AWARD_RARITIES,
  ITEM_RARITIES,
  ITEM_RARITY_LABEL,
  TRACKER_TEXT,
  WISH_LIST_TEXT,
} from '../../data/dmg-magic-economy';
import {
  addLedgerEntry,
  addWish,
  awardWish,
  browserItems,
  overstockCount,
  removeLedgerEntry,
  removeWish,
  restoreLedgerEntry,
  tierGivenBreakdown,
  trackerGrid,
  partyTier,
  recipients,
  ledgerEntryFor,
} from '../../logic/dm-magic-economy';
import { clockNow } from '../../logic/dm-mode';
import { useUndoToast } from '../../hooks/useUndoToast';
import { Toast } from '../shared/Toast';
import { CalculatedValue } from '../shared/CalculatedValue';
import tr from './treasure.module.css';
import pr from './prices.module.css';
import styles from './dm.module.css';

type Tier = 1 | 2 | 3 | 4;

interface Props {
  dm: DmApi;
  campaign: DmCampaign;
  onNotify: (text: string) => void;
}

export function ItemTrackerPanel({ dm, campaign, onNotify }: Props) {
  const ledger = campaign.ext?.itemLedger ?? [];
  const wishes = campaign.ext?.wishList ?? [];
  const grid = trackerGrid(ledger);
  const undoToast = useUndoToast();
  const people = recipients(campaign);

  const [name, setName] = useState('');
  const [rarity, setRarity] = useState<DmItemRarity | ''>('');
  const [to, setTo] = useState('party');
  const [tier, setTier] = useState<Tier>(partyTier(campaign));

  const [wishName, setWishName] = useState('');
  const [wishRarity, setWishRarity] = useState<DmItemRarity | ''>('');
  const [wishWho, setWishWho] = useState(people[1]?.id ?? 'party');

  const record = () => {
    if (name.trim() === '') return;
    const now = clockNow();
    const entry = ledgerEntryFor(campaign, { itemName: name, rarity: rarity || undefined, to, via: 'manual', tier }, crypto.randomUUID(), now);
    dm.update((d) => addLedgerEntry(d, campaign.id, entry, now));
    setName('');
    onNotify(`${entry.itemName} recorded.`);
  };

  const remove = (e: DmItemLedgerEntry) => {
    const index = ledger.findIndex((x) => x.id === e.id);
    dm.update((d) => removeLedgerEntry(d, campaign.id, e.id, clockNow()));
    undoToast.show(`${e.itemName} removed from the ledger`, e, index, (item, at) =>
      dm.update((d) => restoreLedgerEntry(d, campaign.id, item as DmItemLedgerEntry, at, clockNow())),
    );
  };

  const addWishItem = () => {
    if (wishName.trim() === '') return;
    const who = people.find((p) => p.id === wishWho) ?? people[0];
    const wish: DmWishListEntry = {
      id: crypto.randomUUID(),
      who: who.id,
      whoName: who.name,
      itemName: wishName,
      ...(wishRarity ? { rarity: wishRarity } : {}),
      createdAt: clockNow(),
    };
    dm.update((d) => addWish(d, campaign.id, wish, wish.createdAt));
    setWishName('');
  };

  const award = (w: DmWishListEntry) => {
    const now = clockNow();
    const entry = ledgerEntryFor(campaign, { itemName: w.itemName, rarity: w.rarity, to: w.who, via: 'manual' }, crypto.randomUUID(), now);
    dm.update((d) => awardWish(d, campaign.id, w.id, entry, now));
    onNotify(`${w.itemName} marked as found and recorded.`);
  };

  const names = browserItems();

  return (
    <div className={styles.stack}>
      <h3 className={tr.heading}>Magic Item Tracker</h3>
      <p className={styles.muted}>
        {AWARDED_SOURCE}. {TRACKER_TEXT} When the book's choice of a lower or higher tier is open, the nearest tier is used.
        {' '}
        {ARTIFACTS_OMITTED_TEXT}
      </p>
      <div className={pr.tableWrap}>
        <table className={tr.table} data-testid="item-tracker">
          <thead>
            <tr>
              <th scope="col">Levels</th>
              {AWARD_RARITIES.map((r) => (
                <th key={r} scope="col">
                  {ITEM_RARITY_LABEL[r]}
                </th>
              ))}
              <th scope="col">All items</th>
            </tr>
          </thead>
          <tbody>
            {AWARDED_BY_LEVEL.map((row) => {
              const given = tierGivenBreakdown(grid, row.tier);
              return (
                <tr key={row.tier}>
                  <th scope="row">
                    {row.levels} (tier {row.tier})
                  </th>
                  {AWARD_RARITIES.map((r) => (
                    <td key={r}>
                      {grid[row.tier][r].given} of {grid[row.tier][r].target}
                    </td>
                  ))}
                  <td>
                    <CalculatedValue label={`Items given, levels ${row.levels}`} breakdown={given}>
                      {given.total}
                    </CalculatedValue>{' '}
                    of {row.all}
                    <span className={styles.muted}> (stock up to {overstockCount(row.all)})</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className={styles.muted}>"Stock up to" is the table number plus 25 percent, rounded up: the book's allowance for items the characters won't find.</p>

      <h3 className={tr.heading}>Record an item</h3>
      <datalist id="dm-magic-item-names">
        {names.map((i) => (
          <option key={i.key} value={i.name} />
        ))}
      </datalist>
      <div className={styles.formGrid}>
        <label className={`${styles.field} ${styles.fieldLg}`}>
          <span className={styles.fieldLabel}>Item</span>
          <input className={styles.input} list="dm-magic-item-names" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className={`${styles.field} ${styles.fieldSm}`}>
          <span className={styles.fieldLabel}>Rarity</span>
          <select className={styles.input} value={rarity} onChange={(e) => setRarity(e.target.value as DmItemRarity | '')}>
            <option value="">Not set</option>
            {ITEM_RARITIES.map((r) => (
              <option key={r} value={r}>
                {ITEM_RARITY_LABEL[r]}
              </option>
            ))}
          </select>
        </label>
        <label className={`${styles.field} ${styles.fieldMd}`}>
          <span className={styles.fieldLabel}>Given to</span>
          <select className={styles.input} value={to} onChange={(e) => setTo(e.target.value)}>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className={`${styles.field} ${styles.fieldSm}`}>
          <span className={styles.fieldLabel}>Counts against</span>
          <select className={styles.input} value={tier} onChange={(e) => setTier(Number(e.target.value) as Tier)}>
            {AWARDED_BY_LEVEL.map((r) => (
              <option key={r.tier} value={r.tier}>
                Levels {r.levels}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className={`${styles.btn} ${styles.alignEnd}`} disabled={name.trim() === ''} onClick={record}>
          Record
        </button>
      </div>

      <h3 className={tr.heading}>Items handed out</h3>
      {ledger.length === 0 ? (
        <p className={styles.muted}>None yet. Item codes made on this page are recorded here.</p>
      ) : (
        <ul className={tr.lines} aria-label="Items handed out">
          {[...ledger].reverse().map((e) => (
            <li key={e.id}>
              <strong>{e.itemName}</strong>
              <span className={styles.muted}>
                {' '}
                {e.rarity ? ITEM_RARITY_LABEL[e.rarity] : 'Rarity not set'}, to {e.toName || 'the party'}, levels{' '}
                {AWARDED_BY_LEVEL[e.tier - 1].levels}
                {typeof e.day === 'number' ? `, day ${e.day + 1}` : ''}
                {e.via === 'code' ? ', item code' : e.via === 'custom' ? ', custom item code' : ''}
              </span>{' '}
              <button type="button" className={styles.btn} onClick={() => remove(e)} aria-label={`Remove ${e.itemName} from the ledger`}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      <h3 className={tr.heading}>Wish lists</h3>
      <p className={styles.muted}>{WISH_LIST_TEXT}</p>
      <div className={styles.formGrid}>
        <label className={`${styles.field} ${styles.fieldMd}`}>
          <span className={styles.fieldLabel}>Whose wish</span>
          <select className={styles.input} value={wishWho} onChange={(e) => setWishWho(e.target.value)}>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className={`${styles.field} ${styles.fieldLg}`}>
          <span className={styles.fieldLabel}>Wished-for item</span>
          <input className={styles.input} list="dm-magic-item-names" value={wishName} maxLength={120} onChange={(e) => setWishName(e.target.value)} />
        </label>
        <label className={`${styles.field} ${styles.fieldSm}`}>
          <span className={styles.fieldLabel}>Rarity</span>
          <select className={styles.input} value={wishRarity} onChange={(e) => setWishRarity(e.target.value as DmItemRarity | '')}>
            <option value="">Not set</option>
            {ITEM_RARITIES.map((r) => (
              <option key={r} value={r}>
                {ITEM_RARITY_LABEL[r]}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className={`${styles.btn} ${styles.alignEnd}`} disabled={wishName.trim() === ''} onClick={addWishItem}>
          Add wish
        </button>
      </div>
      {wishes.length === 0 ? (
        <p className={styles.muted}>No wishes yet.</p>
      ) : (
        <ul className={tr.lines} aria-label="Wish lists">
          {wishes.map((w) => (
            <li key={w.id}>
              <strong>{w.itemName}</strong>
              <span className={styles.muted}>
                {' '}
                {w.rarity ? ITEM_RARITY_LABEL[w.rarity] : 'Rarity not set'}, for {w.whoName || 'the party'}
                {w.got ? ', found' : ''}
              </span>{' '}
              {!w.got && (
                <button type="button" className={styles.btn} onClick={() => award(w)} aria-label={`Mark ${w.itemName} as found`}>
                  Found
                </button>
              )}
              <button
                type="button"
                className={styles.btn}
                onClick={() => dm.update((d) => removeWish(d, campaign.id, w.id, clockNow()))}
                aria-label={`Remove wish ${w.itemName}`}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <Toast
        message={undoToast.pending?.message ?? null}
        duration={5000}
        action={undoToast.pending ? { label: 'Undo', onAction: undoToast.undo } : undefined}
      />
    </div>
  );
}
