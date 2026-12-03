import { useEffect, useRef, useState } from 'react';
import type { Character } from '../../types/character';
import { newCharacterId } from '../../storage/character-store';
import { hasSameItem } from '../../logic/dm-custom-codes';
import { applyAward, type AwardPayload } from '../../logic/dm-awards';
import { checkRedeemCode, OUTCOME_TEXT, REDEEM_PREFIXES_TEXT, type ItemRedeemPreview } from '../../logic/redeem-code';
import { AwardRedeemPreview } from './AwardRedeemPreview';
import styles from './RedeemCodeBox.module.css';

export const REDEEM_INPUT_ID = 'redeem-code-input';

export interface RedeemCodeBoxProps {
  character: Character;
  /** Receives the whole updated character (an item added, or an award applied). */
  onChange: (next: Character) => void;
  now?: () => number;
  /** Move focus to the box on mount (only where a keyboard is not the main input, see below). */
  focusOnMount?: boolean;
}

type Checked = { kind: 'item'; preview: ItemRedeemPreview } | { kind: 'award'; award: AwardPayload } | null;

/** True when this browser lets a page read the clipboard on a tap (iOS Safari shows its own Paste prompt). */
function canReadClipboard(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function';
}

/** True on a device with a mouse or trackpad; there the box can take focus without opening a touch keyboard. */
function hasFinePointer(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches;
}

/**
 * One "Paste a code from your DM" box for every DM code (UX report P10). It reads the prefix (ITEM-,
 * CITEM-, HAND- or AWARD-), checks the code as soon as it is pasted, and shows the right preview: an item
 * or handout to add to the inventory, or an XP or level award to apply. Editing the text drops any older
 * preview, so Add and Apply can never use a stale code.
 */
export function RedeemCodeBox({ character, onChange, now = Date.now, focusOnMount = false }: RedeemCodeBoxProps) {
  const [text, setTextRaw] = useState('');
  const [checked, setChecked] = useState<Checked>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const latestText = useRef('');
  const pasted = useRef(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const clipboardReadable = canReadClipboard();

  useEffect(() => {
    if (!focusOnMount) return;
    const el = inputRef.current;
    if (!el) return;
    el.scrollIntoView?.({ block: 'nearest' });
    if (hasFinePointer()) el.focus();
  }, [focusOnMount]);

  const runCheck = async (value: string) => {
    setResult(null);
    const r = await checkRedeemCode(value, newCharacterId);
    if (latestText.current !== value) return; // edited while decoding
    if (!r.ok) {
      setChecked(null);
      setError(r.error);
      return;
    }
    setError(null);
    setChecked(r.kind === 'item' ? { kind: 'item', preview: r.preview } : { kind: 'award', award: r.award });
  };

  const setText = (v: string, autoCheck: boolean) => {
    latestText.current = v;
    setTextRaw(v);
    setChecked(null);
    setError(null);
    setResult(null);
    if (autoCheck && v.trim() !== '') void runCheck(v);
  };

  const onPaste = () => {
    // The pasted text reaches onChange next; that is the moment to check it.
    pasted.current = true;
  };

  const pasteFromClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip.trim() === '') {
        setChecked(null);
        setResult(null);
        setError('The clipboard is empty. Copy the code from your DM first.');
        return;
      }
      setText(clip, true);
    } catch {
      setChecked(null);
      setResult(null);
      setError('This browser would not let the app read the clipboard. Press and hold in the box and choose Paste instead.');
    }
  };

  const addItem = () => {
    if (checked?.kind !== 'item') return;
    const { preview } = checked;
    onChange({ ...character, inventory: [...(character.inventory ?? []), preview.item] });
    latestText.current = '';
    setTextRaw('');
    setChecked(null);
    setError(null);
    setResult(`${preview.name} added to your inventory.`);
  };

  const applyCheckedAward = () => {
    if (checked?.kind !== 'award') return;
    const outcome = applyAward(character, checked.award, now());
    if (outcome.outcome === 'applied' || outcome.outcome === 'no-change') onChange(outcome.character);
    setResult(OUTCOME_TEXT[outcome.outcome]);
    if (outcome.outcome === 'applied' || outcome.outcome === 'no-change' || outcome.outcome === 'already-applied') {
      setChecked(null);
      latestText.current = '';
      setTextRaw('');
    }
  };

  const cancel = () => {
    setChecked(null);
    setError(null);
    setResult(null);
  };

  const item = checked?.kind === 'item' ? checked.preview : null;
  const duplicate = item !== null && hasSameItem(character.inventory, item.item);

  return (
    <div className={styles.box}>
      <label className={styles.label} htmlFor={REDEEM_INPUT_ID}>
        Paste a code from your DM
      </label>
      <p className={styles.hint}>
        Item, custom item, handout and award codes work here ({REDEEM_PREFIXES_TEXT}). A pasted code is checked at once.
      </p>
      <textarea
        id={REDEEM_INPUT_ID}
        ref={inputRef}
        className={styles.input}
        rows={2}
        value={text}
        onPaste={onPaste}
        onChange={(e) => {
          const auto = pasted.current;
          pasted.current = false;
          setText(e.target.value, auto);
        }}
        placeholder="ITEM-..., CITEM-..., HAND-... or AWARD-..."
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
      />
      <div className={styles.row}>
        {clipboardReadable && (
          <button type="button" className={styles.btn} onClick={() => void pasteFromClipboard()}>
            Paste
          </button>
        )}
        <button type="button" className={styles.btn} onClick={() => void runCheck(text)}>
          Check
        </button>
      </div>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {result && (
        <p className={styles.message} role="status">
          {result}
        </p>
      )}
      {item && (
        <div className={styles.preview} data-testid="item-preview">
          <p>
            <strong>{item.name}</strong>
          </p>
          <p>{item.summary}</p>
          {item.extra.map((l) => (
            <p key={l}>{l}</p>
          ))}
          {item.description.split('\n').map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          <p>Source: {item.source}</p>
          {duplicate && (
            <p role="note">Your inventory already has this item from a code. Add it again only if your DM gave you a second one.</p>
          )}
          <div className={styles.previewActions}>
            <button type="button" className={`${styles.btn} ${styles.primary}`} onClick={addItem}>
              {duplicate ? 'Add another' : 'Add to inventory'}
            </button>
            <button type="button" className={styles.btn} onClick={cancel}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {checked?.kind === 'award' && (
        <AwardRedeemPreview character={character} award={checked.award} onApply={applyCheckedAward} onCancel={cancel} />
      )}
    </div>
  );
}
