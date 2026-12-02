import { useId, useRef, useState } from 'react';
import type { ResolvedMagicItem } from '../../logic/magic-item-resolve';
import { encodeItemCode } from '../../logic/dm-item-codes';
import styles from './dm.module.css';

export interface ItemCodeShareProps {
  item: ResolvedMagicItem;
  onNotify: (text: string) => void;
  /** Who can receive the item (the party, then each member). When set, a "Given to" choice is shown. */
  recipients?: { id: string; name: string }[];
  /** Called once a code is made, with the chosen recipient id, so the item can be recorded on the ledger. */
  onCreated?: (to: string) => void;
}

/** Make a code for one rolled item that a player pastes on their Inventory page. */
export function ItemCodeShare({ item, onNotify, recipients, onCreated }: ItemCodeShareProps) {
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [to, setTo] = useState(recipients?.[0]?.id ?? 'party');
  const ref = useRef<HTMLTextAreaElement>(null);
  const selectId = useId();

  const make = async () => {
    const encoded = await encodeItemCode(item);
    if (!encoded.ok) {
      setCode(null);
      setError(encoded.error);
      return;
    }
    setError(null);
    setCode(encoded.code);
    onCreated?.(to);
    // Copy in the same click. Some browsers refuse a clipboard write this long after the click; the code box and
    // the Copy code button below stay as the fallback.
    try {
      await navigator.clipboard.writeText(encoded.code);
      onNotify(onCreated ? 'Code created, copied and recorded on the item tracker' : 'Code created and copied');
    } catch {
      onNotify('Code created. Use Copy code to copy it.');
    }
  };

  const copy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      onNotify('Code copied');
    } catch {
      onNotify('Select the code and copy it by hand');
      ref.current?.select();
    }
  };

  return (
    <div>
      <div className={styles.row}>
        {recipients && recipients.length > 1 && (
          <label className={`${styles.field} ${styles.fieldMd}`} htmlFor={selectId}>
            <span className={styles.fieldLabel}>Given to</span>
            <select id={selectId} className={styles.input} value={to} onChange={(e) => setTo(e.target.value)} disabled={code !== null}>
              {recipients.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <button type="button" className={`${styles.btn} ${styles.alignEnd}`} onClick={() => void make()} disabled={code !== null && onCreated !== undefined}>
          Create item code
        </button>
      </div>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      {code && (
        <>
          <textarea
            ref={ref}
            className={`${styles.textarea} ${styles.textareaShort}`}
            readOnly
            rows={2}
            value={code}
            aria-label={`Item code for ${item.name}`}
            onFocus={(e) => e.currentTarget.select()}
          />
          <button type="button" className={styles.btn} onClick={() => void copy()}>
            Copy code
          </button>
        </>
      )}
    </div>
  );
}
