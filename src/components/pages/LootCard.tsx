import { useEffect, useState } from 'react';
import { Coins, Ticket } from 'lucide-react';
import type { Character } from '../../types/character';
import { applyCurrencyDelta, validateDelta, ZERO_CURRENCY, type CurrencyAmount, type CurrencyDelta } from '../../logic/currency';
import { characterCoins } from '../../logic/encumbrance';
import { formatCoinDelta } from '../../logic/recent-coin-deltas';
import { useRecentCoinDeltas } from '../../hooks/useRecentCoinDeltas';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { AddButton } from '../shared/AddButton';
import { EditableField } from '../shared/EditableField';
import { CurrencyInput } from '../shared/CurrencyInput';
import { RedeemCodeBox } from '../shared/RedeemCodeBox';
import styles from './LootCard.module.css';

const COIN_FIELDS: { key: keyof CurrencyAmount; label: string; short: string }[] = [
  { key: 'pp', label: 'Platinum (PP)', short: 'PP' },
  { key: 'gp', label: 'Gold (GP)', short: 'GP' },
  { key: 'ep', label: 'Electrum (EP)', short: 'EP' },
  { key: 'sp', label: 'Silver (SP)', short: 'SP' },
  { key: 'cp', label: 'Copper (CP)', short: 'CP' },
];

export interface LootCardProps {
  character: Character;
  onChange: (next: Character) => void;
  /** Opens the catalog picker for Other gear. */
  onSearchGear: () => void;
  /** Changes each time the shell asks to open the redeem box (the command palette or the Actions sheet). */
  redeemRequest?: number | null;
  /** Called once the request was taken, so a later visit to the page does not open the box again. */
  onRedeemHandled?: () => void;
  now?: () => number;
}

/**
 * The Loot card at the top of Inventory (UX report P16): coins by denomination with Gain and Spend chips,
 * the last few adjustments as one-tap chips, and one compact "Redeem code" entry that opens the smart
 * DM-code box (P10). The free-text adjustment stays, folded away, for several denominations at once.
 */
export function LootCard({ character, onChange, onSearchGear, redeemRequest, onRedeemHandled, now }: LootCardProps) {
  const coins = characterCoins(character);
  const { recent, remember } = useRecentCoinDeltas();
  const [denom, setDenom] = useState<keyof CurrencyAmount>('gp');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [redeemOpen, setRedeemOpen] = useState(false);
  const [focusBox, setFocusBox] = useState(false);
  const [handled, setHandled] = useState<number | null>(null);

  // A request from the shell opens the box (adjusting state while rendering is the supported pattern for a prop change).
  if (redeemRequest != null && redeemRequest !== handled) {
    setHandled(redeemRequest);
    setRedeemOpen(true);
    setFocusBox(true);
  }
  useEffect(() => {
    if (redeemRequest != null) onRedeemHandled?.();
  }, [redeemRequest, onRedeemHandled]);

  const setCoin = (key: keyof CurrencyAmount, value: number) =>
    onChange({ ...character, coins: { ...(character.coins ?? ZERO_CURRENCY), [key]: Math.max(0, value) } });

  /** Apply a signed delta, or say why not (a spend larger than the purse holds is refused, never clamped). */
  const applyDelta = (delta: CurrencyDelta): boolean => {
    if (!validateDelta(coins, delta)) {
      const short = COIN_FIELDS.find((c) => coins[c.key] + delta[c.key] < 0);
      setNote(`You only have ${short ? `${coins[short.key]} ${short.short}` : 'less than that'}.`);
      return false;
    }
    onChange({ ...character, coins: applyCurrencyDelta(character.coins ?? ZERO_CURRENCY, delta) });
    remember(delta);
    setNote(null);
    return true;
  };

  const adjust = (sign: 1 | -1) => {
    const n = Math.trunc(Number(amount));
    if (!Number.isFinite(n) || n <= 0 || n > 999999) {
      setNote('Enter a whole number above 0.');
      return;
    }
    if (applyDelta({ ...ZERO_CURRENCY, [denom]: sign * n })) setAmount('');
  };

  return (
    <Card>
      <SectionHeader
        icon={Coins}
        title="Loot"
        action={
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.redeemBtn}
              aria-expanded={redeemOpen}
              aria-controls="loot-redeem"
              onClick={() => setRedeemOpen((v) => !v)}
            >
              <Ticket size={14} aria-hidden="true" />
              Redeem code
            </button>
            <AddButton label="Search gear" onClick={onSearchGear} />
          </div>
        }
      />
      {redeemOpen && (
        <div id="loot-redeem" className={styles.redeem}>
          <RedeemCodeBox character={character} onChange={onChange} now={now} focusOnMount={focusBox} onCoinsGained={remember} />
          <button type="button" className={styles.closeBtn} onClick={() => setRedeemOpen(false)}>
            Close
          </button>
        </div>
      )}
      <div className={styles.group}>
        <div className={styles.groupLabel}>Coin Purse</div>
        <div className={styles.coins}>
          {COIN_FIELDS.map((c) => (
            <EditableField
              key={c.key}
              label={c.label}
              value={coins[c.key]}
              type="number"
              mode="always-editable"
              onSave={(v) => setCoin(c.key, Number(v) || 0)}
            />
          ))}
        </div>
      </div>
      <div className={styles.group}>
        <div className={styles.groupLabel}>Gain or spend</div>
        <div className={styles.chips} role="group" aria-label="Coin type">
          {COIN_FIELDS.map((c) => (
            <button
              key={c.key}
              type="button"
              className={styles.chip}
              aria-pressed={denom === c.key}
              aria-label={`Choose ${c.label}`}
              onClick={() => setDenom(c.key)}
            >
              {c.short}
            </button>
          ))}
        </div>
        <div className={styles.adjustRow}>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            className={styles.amount}
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setNote(null);
            }}
            placeholder="Amount"
            aria-label="Coin amount"
          />
          <button type="button" className={styles.chip} onClick={() => adjust(1)}>
            Gain
          </button>
          <button type="button" className={styles.chip} onClick={() => adjust(-1)}>
            Spend
          </button>
        </div>
        {note && (
          <p className={styles.note} role="alert">
            {note}
          </p>
        )}
        {recent.length > 0 && (
          <div className={styles.chips} role="group" aria-label="Recent coin changes">
            <span className={styles.groupLabel}>Recent</span>
            {recent.map((d) => {
              const label = formatCoinDelta(d);
              return (
                <button key={label} type="button" className={styles.chip} onClick={() => applyDelta(d)}>
                  {label}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <details className={styles.typed}>
        <summary className={styles.summary}>Type several coins at once</summary>
        <CurrencyInput
          onSubmit={(d) => {
            onChange({ ...character, coins: applyCurrencyDelta(character.coins ?? ZERO_CURRENCY, d) });
            remember(d);
          }}
        />
      </details>
    </Card>
  );
}
