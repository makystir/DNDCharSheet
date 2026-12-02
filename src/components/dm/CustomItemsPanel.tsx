/**
 * Treasure page "Custom items" tab: magic items the DM designs (DMG 2024 p.58 "Creating a Magic Item" is shown as
 * guidance), kept across campaigns, and handed to a player as a `CITEM-` code that carries the item's text.
 * The app adds no mechanics: the player gets the DM's text in a custom inventory item.
 */
import { useRef, useState } from 'react';
import type { DmApi } from './dmApi';
import type { DmCustomItem, DmItemRarity } from '../../types/dm';
import { activeCampaign } from '../../logic/dm-campaign';
import { clockNow } from '../../logic/dm-mode';
import { blankCustomItem, deleteCustomItem, restoreCustomItem, saveCustomItem } from '../../logic/dm-custom-items';
import { CUSTOM_ITEM_CATEGORIES, CUSTOM_ITEM_LIMITS, customItemSummary, encodeCustomItemCode, MAX_CITEM_CODE_CHARS } from '../../logic/dm-custom-codes';
import { addLedgerEntry, ledgerEntryFor, recipients } from '../../logic/dm-magic-economy';
import { CREATING_GUIDANCE, CREATING_SOURCE, ITEM_RARITIES, ITEM_RARITY_LABEL, POWER_BY_RARITY } from '../../data/dmg-magic-economy';
import { useUndoToast } from '../../hooks/useUndoToast';
import { Toast } from '../shared/Toast';
import { RefTableView } from './ReferenceParts';
import tr from './treasure.module.css';
import styles from './dm.module.css';

interface Props {
  dm: DmApi;
  onNotify: (text: string) => void;
}

const optNum = (s: string): number | undefined => (s.trim() === '' || !Number.isFinite(Number(s)) ? undefined : Number(s));

export function CustomItemsPanel({ dm, onNotify }: Props) {
  const items = dm.data.customItems ?? [];
  const campaign = activeCampaign(dm.data);
  const [draft, setDraft] = useState<DmCustomItem | null>(null);
  const [charges, setCharges] = useState('');
  const [weight, setWeight] = useState('');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<{ itemId: string; code: string } | null>(null);
  const [to, setTo] = useState('party');
  const codeRef = useRef<HTMLTextAreaElement>(null);
  const undoToast = useUndoToast();

  const open = (item: DmCustomItem) => {
    setDraft(item);
    setCharges(item.charges !== undefined ? String(item.charges) : '');
    setWeight(item.weightLb !== undefined ? String(item.weightLb) : '');
    setValue(item.valueGp !== undefined ? String(item.valueGp) : '');
    setError(null);
  };

  const set = <K extends keyof DmCustomItem>(k: K, v: DmCustomItem[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));

  const save = () => {
    if (!draft) return;
    const now = clockNow();
    const full: DmCustomItem = { ...draft, charges: optNum(charges), weightLb: optNum(weight), valueGp: optNum(value) };
    const r = saveCustomItem(dm.data, full, now);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    dm.replace(r.data);
    setDraft(null);
    setCode(null);
    onNotify(`${full.name.trim()} saved.`);
  };

  const remove = (item: DmCustomItem) => {
    const index = items.findIndex((i) => i.id === item.id);
    dm.update((d) => deleteCustomItem(d, item.id));
    if (draft?.id === item.id) setDraft(null);
    undoToast.show(`${item.name} deleted`, item, index, (it, at) => dm.update((d) => restoreCustomItem(d, it as DmCustomItem, at)));
  };

  const makeCode = async (item: DmCustomItem) => {
    const r = await encodeCustomItemCode(item);
    if (!r.ok) {
      setCode(null);
      onNotify(r.error);
      setError(r.error);
      return;
    }
    setError(null);
    setCode({ itemId: item.id, code: r.code });
    if (campaign) {
      const now = clockNow();
      const entry = ledgerEntryFor(campaign, { itemName: item.name, rarity: item.rarity, to, via: 'custom' }, crypto.randomUUID(), now);
      dm.update((d) => addLedgerEntry(d, campaign.id, entry, now));
    }
    try {
      await navigator.clipboard.writeText(r.code);
      onNotify(campaign ? 'Code created, copied and recorded on the item tracker' : 'Code created and copied');
    } catch {
      onNotify('Code created. Use Copy code to copy it.');
    }
  };

  const copyCode = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code.code);
      onNotify('Code copied');
    } catch {
      onNotify('Select the code and copy it by hand');
      codeRef.current?.select();
    }
  };

  const L = CUSTOM_ITEM_LIMITS;
  const people = campaign ? recipients(campaign) : [];

  return (
    <div className={styles.stack}>
      <p className={styles.muted}>
        Design your own magic items and send one to a player as a code they paste on their Inventory page. The item arrives as a
        custom item with your text in its notes; the app adds no rules of its own to it. Your items are kept for every campaign.
      </p>
      <div className={styles.row}>
        <button type="button" className={styles.btnPrimary} onClick={() => open(blankCustomItem(crypto.randomUUID(), clockNow()))} disabled={items.length >= 300}>
          New custom item
        </button>
        {campaign && people.length > 1 && (
          <label className={`${styles.field} ${styles.fieldMd}`}>
            <span className={styles.fieldLabel}>Codes are given to</span>
            <select className={styles.input} value={to} onChange={(e) => setTo(e.target.value)}>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {draft && (
        <div className={styles.stack} aria-label="Custom item editor" role="group">
          <div className={styles.formGrid}>
            <label className={`${styles.field} ${styles.fieldLg}`}>
              <span className={styles.fieldLabel}>Name</span>
              <input className={styles.input} value={draft.name} maxLength={L.name} onChange={(e) => set('name', e.target.value)} />
            </label>
            <label className={`${styles.field} ${styles.fieldSm}`}>
              <span className={styles.fieldLabel}>Category</span>
              <select className={styles.input} value={draft.category} onChange={(e) => set('category', e.target.value)}>
                {CUSTOM_ITEM_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className={`${styles.field} ${styles.fieldMd}`}>
              <span className={styles.fieldLabel}>Type (optional)</span>
              <input className={styles.input} value={draft.typeDetail} maxLength={L.typeDetail} placeholder="e.g. Longsword" onChange={(e) => set('typeDetail', e.target.value)} />
            </label>
            <label className={`${styles.field} ${styles.fieldSm}`}>
              <span className={styles.fieldLabel}>Rarity</span>
              <select className={styles.input} value={draft.rarity} onChange={(e) => set('rarity', e.target.value as DmItemRarity)}>
                {ITEM_RARITIES.map((r) => (
                  <option key={r} value={r}>
                    {ITEM_RARITY_LABEL[r]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className={styles.formGrid}>
            <label className={styles.row}>
              <input type="checkbox" checked={draft.requiresAttunement} onChange={(e) => set('requiresAttunement', e.target.checked)} />
              <span>Requires attunement</span>
            </label>
            {draft.requiresAttunement && (
              <label className={`${styles.field} ${styles.fieldMd}`}>
                <span className={styles.fieldLabel}>Attunement by (optional)</span>
                <input className={styles.input} value={draft.attunementBy} maxLength={L.attunementBy} placeholder="e.g. a Wizard" onChange={(e) => set('attunementBy', e.target.value)} />
              </label>
            )}
            <label className={`${styles.field} ${styles.fieldXs}`}>
              <span className={styles.fieldLabel}>Charges</span>
              <input className={styles.input} type="number" min={0} max={L.charges} value={charges} onChange={(e) => setCharges(e.target.value)} />
            </label>
            <label className={`${styles.field} ${styles.fieldMd}`}>
              <span className={styles.fieldLabel}>Regains charges (optional)</span>
              <input className={styles.input} value={draft.recharge ?? ''} maxLength={L.recharge} placeholder="e.g. 1d4 at dawn" onChange={(e) => set('recharge', e.target.value)} />
            </label>
            <label className={`${styles.field} ${styles.fieldXs}`}>
              <span className={styles.fieldLabel}>Weight (lb.)</span>
              <input className={styles.input} type="number" min={0} value={weight} onChange={(e) => setWeight(e.target.value)} />
            </label>
            <label className={`${styles.field} ${styles.fieldSm}`}>
              <span className={styles.fieldLabel}>Value (GP)</span>
              <input className={styles.input} type="number" min={0} value={value} onChange={(e) => setValue(e.target.value)} />
            </label>
          </div>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Description</span>
            <textarea
              className={styles.textarea}
              value={draft.description}
              maxLength={L.description}
              rows={6}
              onChange={(e) => set('description', e.target.value)}
              aria-describedby="custom-item-count"
            />
          </label>
          <span id="custom-item-count" className={styles.muted}>
            {draft.description.length} of {L.description} characters. A code holds up to {MAX_CITEM_CODE_CHARS} characters; plain text always
            fits, while text that compresses badly (such as many emoji) may need shortening.
          </span>
          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
          <div className={styles.row}>
            <button type="button" className={styles.btnPrimary} onClick={save}>
              Save item
            </button>
            <button type="button" className={styles.btn} onClick={() => setDraft(null)}>
              Cancel
            </button>
          </div>
          <details>
            <summary>Guidance: {CREATING_SOURCE}</summary>
            {CREATING_GUIDANCE.map((g) => (
              <p key={g.title}>
                <strong>{g.title}.</strong> {g.text}
              </p>
            ))}
            <RefTableView
              table={{
                caption: 'DMG 2024 p.58, "Magic Item Power by Rarity"',
                headers: ['Rarity', 'Max. spell level', 'Max. bonus'],
                rows: POWER_BY_RARITY.map((p) => [ITEM_RARITY_LABEL[p.rarity], String(p.maxSpellLevel), p.maxBonus]),
              }}
            />
          </details>
        </div>
      )}

      {items.length === 0 ? (
        <p className={styles.muted}>No custom items yet.</p>
      ) : (
        <ul className={tr.lines} aria-label="Custom items">
          {items.map((i) => (
            <li key={i.id}>
              <strong>{i.name}</strong>
              <div className={styles.muted}>{customItemSummary(i)}</div>
              <div className={styles.row}>
                <button type="button" className={styles.btn} onClick={() => open(i)} aria-label={`Edit ${i.name}`}>
                  Edit
                </button>
                <button type="button" className={styles.btn} onClick={() => void makeCode(i)} aria-label={`Create code for ${i.name}`}>
                  Create code
                </button>
                <button type="button" className={styles.btnDanger} onClick={() => remove(i)} aria-label={`Delete ${i.name}`}>
                  Delete
                </button>
              </div>
              {code?.itemId === i.id && (
                <>
                  <textarea
                    ref={codeRef}
                    className={`${styles.textarea} ${styles.textareaShort}`}
                    readOnly
                    rows={3}
                    value={code.code}
                    aria-label={`Custom item code for ${i.name}`}
                    onFocus={(e) => e.currentTarget.select()}
                  />
                  <span className={styles.muted}>
                    {code.code.length} of {MAX_CITEM_CODE_CHARS} characters.
                  </span>{' '}
                  <button type="button" className={styles.btn} onClick={() => void copyCode()}>
                    Copy code
                  </button>
                </>
              )}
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
