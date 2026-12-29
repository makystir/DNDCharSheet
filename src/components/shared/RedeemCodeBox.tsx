import { useEffect, useRef, useState } from 'react';
import type { Character } from '../../types/character';
import { newCharacterId } from '../../storage/character-store';
import { hasSameItem } from '../../logic/dm-custom-codes';
import { applyAward, appliedAwardIds, type AwardPayload } from '../../logic/dm-awards';
import { applyCoinCode, applyGearCode, coinText, gearLineText, gearLineWeight, type CoinPayload, type GearPayload } from '../../logic/dm-loot-codes';
import { handoutText } from '../../logic/dm-handouts';
import type { CurrencyAmount } from '../../logic/currency';
import { characterCoins } from '../../logic/encumbrance';
import { addPlayerNote, canAddPlayerNote, MAX_PLAYER_NOTE_CHARS, playerNotesOf } from '../../logic/player-notes';
import { checkRedeemCode, OUTCOME_TEXT, REDEEM_PREFIXES_TEXT, type ItemRedeemPreview } from '../../logic/redeem-code';
import { AwardRedeemPreview } from './AwardRedeemPreview';
import { CalculatedValue } from './CalculatedValue';
import styles from './RedeemCodeBox.module.css';
export const REDEEM_INPUT_ID = 'redeem-code-input';
export interface RedeemCodeBoxProps {
  character: Character;
  /** Receives the whole updated character (an item added, or an award applied). */
  onChange: (next: Character) => void;
  now?: () => number;
  /** Move focus to the box on mount (only where a keyboard is not the main input, see below). */
  focusOnMount?: boolean;
  /** Called after a coin code was applied, so the Loot card can offer the amount as a recent chip. */
  onCoinsGained?: (coins: CurrencyAmount) => void;
}
type Checked =
  | { kind: 'item'; preview: ItemRedeemPreview }
  | { kind: 'award'; award: AwardPayload }
  | { kind: 'coin'; coin: CoinPayload }
  | { kind: 'gear'; gear: GearPayload }
  | null;
/** True when this browser lets a page read the clipboard on a tap (iOS Safari shows its own Paste prompt). */
function canReadClipboard(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function';
}
/** True on a device with a mouse or trackpad; there the box can take focus without opening a touch keyboard. */
function hasFinePointer(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches;
}
const COIN_ORDER = ['pp', 'gp', 'ep', 'sp', 'cp'] as const;
/**
 * One "Paste a code from your DM" box for every DM code (UX report P10). It reads the prefix (ITEM-,
 * CITEM-, HAND-, AWARD-, COIN- or GEAR-), checks the code as soon as it is pasted, and shows the right
 * preview: an item to add to the inventory, a handout to add to the Notes (or as an item), an XP or level
 * award to apply, coins to add to the purse, or ordinary gear to add to the inventory. Editing the text
 * drops any older preview, so Add and Apply can never use a stale code.
 */
export function RedeemCodeBox({ character, onChange, now = Date.now, focusOnMount = false, onCoinsGained }: RedeemCodeBoxProps) {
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
    if (r.kind === 'item') setChecked({ kind: 'item', preview: r.preview });
    else if (r.kind === 'award') setChecked({ kind: 'award', award: r.award });
    else if (r.kind === 'coin') setChecked({ kind: 'coin', coin: r.coin });
    else setChecked({ kind: 'gear', gear: r.gear });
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
  const finish = (message: string) => {
    latestText.current = '';
    setTextRaw('');
    setChecked(null);
    setError(null);
    setResult(message);
  };
  const addItem = () => {
    if (checked?.kind !== 'item') return;
    const { preview } = checked;
    onChange({ ...character, inventory: [...(character.inventory ?? []), preview.item] });
    finish(`${preview.name} added to your inventory.`);
  };
  /** A handout goes to the Notes (A7). The note is the title, a blank line, then the text. */
  const addHandoutToNotes = () => {
    if (checked?.kind !== 'item' || !checked.preview.handout) return;
    const body = handoutText(checked.preview.handout);
    const next = addPlayerNote(character, body, newCharacterId(), now());
    if (next === character) return;
    onChange(next);
    finish(`${checked.preview.name} added to your Notes.`);
  };
  const applyCoin = () => {
    if (checked?.kind !== 'coin') return;
    const { coin } = checked;
    const r = applyCoinCode(character, coin);
    if (r.outcome === 'already-applied') {
      setResult('You already redeemed this coin code.');
      setChecked(null);
      return;
    }
    onChange(r.character);
    onCoinsGained?.(coin.coins);
    finish(`${coinText(coin.coins)} added to your purse.`);
  };
  const applyGear = () => {
    if (checked?.kind !== 'gear') return;
    const r = applyGearCode(character, checked.gear, newCharacterId);
    if (r.outcome === 'already-applied') {
      setResult('You already redeemed this gear code.');
      setChecked(null);
      return;
    }
    onChange(r.character);
    finish('Gear added to your inventory.');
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
  const handoutBody = item?.handout ? handoutText(item.handout) : null;
  const handoutTooLong = handoutBody !== null && handoutBody.length > MAX_PLAYER_NOTE_CHARS;
  const notesFull = !canAddPlayerNote(character);
  const noteBlocked = handoutTooLong || notesFull;
  const noteDuplicate = handoutBody !== null && playerNotesOf(character).some((n) => n.text === handoutBody);
  const coin = checked?.kind === 'coin' ? checked.coin : null;
  const gear = checked?.kind === 'gear' ? checked.gear : null;
  const used = (id: string) => appliedAwardIds(character).includes(id);
  const purse = characterCoins(character);
  return (
    <div className={styles.box}>
      <label className={styles.label} htmlFor={REDEEM_INPUT_ID}>
        Paste a code from your DM
      </label>
      <p className={styles.hint}>
        Item, custom item, handout, award, coin and gear codes work here ({REDEEM_PREFIXES_TEXT}). A pasted code is checked at once.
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
        placeholder="ITEM-..., CITEM-..., HAND-..., AWARD-..., COIN-... or GEAR-..."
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
          {duplicate && !item.handout && (
            <p role="note">Your inventory already has this item from a code. Add it again only if your DM gave you a second one.</p>
          )}
          {item.handout && noteDuplicate && (
            <p role="note">Your Notes already hold this handout. Add it again only if your DM gave you a second one.</p>
          )}
          {item.handout && handoutTooLong && (
            <p role="note">
              This handout is longer than a note can hold ({MAX_PLAYER_NOTE_CHARS.toLocaleString()} characters). Add it as an item instead.
            </p>
          )}
          {item.handout && !handoutTooLong && notesFull && (
            <p role="note">Your Notes are full. Delete a note to make room, or add the handout as an item.</p>
          )}
          <div className={styles.previewActions}>
            {item.handout && (
              <button type="button" className={`${styles.btn} ${styles.primary}`} onClick={addHandoutToNotes} disabled={noteBlocked}>
                {noteDuplicate ? 'Add to Notes again' : 'Add to Notes'}
              </button>
            )}
            <button type="button" className={`${styles.btn} ${item.handout ? '' : styles.primary}`} onClick={addItem}>
              {item.handout ? 'Add as item' : duplicate ? 'Add another' : 'Add to inventory'}
            </button>
            <button type="button" className={styles.btn} onClick={cancel}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {coin && (
        <div className={styles.preview} data-testid="coin-preview">
          <p>
            <strong>Coins from your DM{coin.label !== '' ? `: ${coin.label}` : ''}</strong>
          </p>
          <p>{coinText(coin.coins)}</p>
          <p>
            Your purse after adding:{' '}
            {COIN_ORDER.map((k, i) => (
              <span key={k}>
                {i > 0 ? ', ' : ''}
                <CalculatedValue
                  label={`Your ${k.toUpperCase()} after adding`}
                  breakdown={{
                    total: purse[k] + coin.coins[k],
                    components: [
                      { label: 'In your purse now', value: purse[k] },
                      { label: 'From this code', value: coin.coins[k] },
                    ],
                  }}
                >
                  {purse[k] + coin.coins[k]} {k.toUpperCase()}
                </CalculatedValue>
              </span>
            ))}
          </p>
          {used(coin.id) && <p role="note">You already redeemed this coin code, so it will not add coins again.</p>}
          <div className={styles.previewActions}>
            <button type="button" className={`${styles.btn} ${styles.primary}`} onClick={applyCoin} disabled={used(coin.id)}>
              Add to purse
            </button>
            <button type="button" className={styles.btn} onClick={cancel}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {gear && (
        <div className={styles.preview} data-testid="gear-preview">
          <p>
            <strong>Gear from your DM{gear.label !== '' ? `: ${gear.label}` : ''}</strong>
          </p>
          <ul>
            {gear.lines.map((l, i) => {
              const w = gearLineWeight(l);
              return (
                <li key={i}>
                  {gearLineText(l)}
                  {w !== null && w > 0 ? ` (${Math.round(w * 100) / 100} lb)` : ''}
                </li>
              );
            })}
          </ul>
          {used(gear.id) && <p role="note">You already redeemed this gear code, so it will not add the gear again.</p>}
          <div className={styles.previewActions}>
            <button type="button" className={`${styles.btn} ${styles.primary}`} onClick={applyGear} disabled={used(gear.id)}>
              Add to inventory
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
