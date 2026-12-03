import { useState } from 'react';
import type { EquipmentData } from '../../data/equipment';
import type { CurrencyAmount } from '../../logic/currency';
import { COIN_LABELS, priceAsPayment, priceInCoins } from '../../logic/gear-purchase';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import styles from './BuyGearDialog.module.css';

export interface BuyGearDialogProps {
  item: EquipmentData;
  /** The coin purse, shown so the player can see what they can pay with. */
  coins: CurrencyAmount;
  /** Try to pay. Returns a message to show when it cannot be done, or null when it went through. */
  onPay: (payment: CurrencyAmount) => string | null;
  onCancel: () => void;
}

function toCount(text: string): number {
  const n = Math.trunc(Number(text));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 999999) : 0;
}

/**
 * Buy a catalog item with coins (player gap analysis O15). The printed price is pre-filled in the coin the
 * book quotes it in; the player can change the amounts to pay with other coins they hold. Nothing is converted
 * for them: only the coins entered leave the purse, so a price in SP with only gold on the sheet means the
 * player enters what they hand over (for example 1 GP) and adds any change back with Gain on the Loot card.
 */
export function BuyGearDialog({ item, coins, onPay, onCancel }: BuyGearDialogProps) {
  const [entered, setEntered] = useState<Record<keyof CurrencyAmount, string>>(() => {
    const start = priceAsPayment(item.costGp);
    return { pp: String(start.pp || ''), gp: String(start.gp || ''), ep: String(start.ep || ''), sp: String(start.sp || ''), cp: String(start.cp || '') };
  });
  const [error, setError] = useState<string | null>(null);
  const price = priceInCoins(item.costGp);
  const payment: CurrencyAmount = {
    pp: toCount(entered.pp),
    gp: toCount(entered.gp),
    ep: toCount(entered.ep),
    sp: toCount(entered.sp),
    cp: toCount(entered.cp),
  };
  const nothing = COIN_LABELS.every((c) => payment[c.key] === 0);
  const priceText = price ? `${price.amount.toLocaleString('en-US')} ${price.coin.toUpperCase()}` : '';
  const bundle = item.packageSize ? ` for a bundle of ${item.packageSize}` : '';

  return (
    <ConfirmDialog
      title={`Buy ${item.name}`}
      message={`Buy ${item.name}: listed price ${priceText}${bundle}. Choose the coins you pay with.`}
      confirmLabel="Pay and add"
      confirmDisabled={nothing}
      onCancel={onCancel}
      onConfirm={() => setError(onPay(payment))}
    >
      <div className={styles.coins}>
        {COIN_LABELS.map((c) => (
          <label key={c.key} className={styles.coin}>
            <span className={styles.coinLabel}>
              {c.short} <span className={styles.have}>(you have {coins[c.key]})</span>
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              className={styles.input}
              value={entered[c.key]}
              placeholder="0"
              aria-label={`Pay with ${c.label}`}
              onChange={(e) => {
                setEntered({ ...entered, [c.key]: e.target.value });
                setError(null);
              }}
            />
          </label>
        ))}
      </div>
      <p className={styles.hint}>Coins are never converted for you. Pay with the coins you choose and use Gain on the Loot card for any change.</p>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </ConfirmDialog>
  );
}
