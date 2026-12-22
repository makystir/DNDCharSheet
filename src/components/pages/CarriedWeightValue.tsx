import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { useTooltipTrigger } from '../../hooks/useTooltipTrigger';
import { Tooltip } from '../shared/Tooltip';
import { CoinWeightBreakdownContent } from '../shared/CoinWeightBreakdownContent';
import { formatBreakdown, formatEquation } from '../../logic/breakdown';
import type { Breakdown } from '../../logic/breakdown';
import type { CurrencyAmount } from '../../logic/currency';
import styles from '../shared/CalculatedValue.module.css';

export interface CarriedWeightValueProps {
  /** Carried weight by category (Weapons, Armor, Other gear, Coins) with its total. */
  breakdown: Breakdown;
  /** The purse, so the Coins line can show its per-denomination weight. */
  coins: CurrencyAmount;
  children?: ReactNode;
}

/**
 * The carried-weight total with its whole explanation in one tooltip: the weight by category (this replaces the
 * old "Weight by Category" card), the sum, and the coin weight by denomination (50 coins to the pound).
 * Opens on hover or focus on a desktop and on tap on a touch screen, like CalculatedValue.
 */
export function CarriedWeightValue({ breakdown, coins, children }: CarriedWeightValueProps) {
  const [triggerEl, setTriggerEl] = useState<HTMLButtonElement | null>(null);
  const tooltipId = useId();
  const { open, close, triggerProps, tooltipProps } = useTooltipTrigger(tooltipId);
  return (
    <>
      <button
        ref={setTriggerEl}
        type="button"
        className={styles.trigger}
        aria-describedby={open ? tooltipId : undefined}
        aria-label={`Carried weight: ${formatBreakdown(breakdown)}`}
        {...triggerProps}
      >
        {children ?? `${breakdown.total} lb`}
      </button>
      {open && triggerEl && (
        <Tooltip id={tooltipId} anchorEl={triggerEl} title="Carried weight" onClose={close} {...tooltipProps}>
          <div className={styles.rows} data-testid="weight-by-category">
            {breakdown.components.map((c) => (
              <div key={c.label} className={styles.row}>
                <span className={styles.rowLabel}>{c.label}</span>
                <span className={styles.rowValue}>{c.value} lb</span>
              </div>
            ))}
          </div>
          <div className={styles.formula}>{formatEquation(breakdown)}</div>
          <div className={styles.note}>Coin weight</div>
          <CoinWeightBreakdownContent coins={coins} />
        </Tooltip>
      )}
    </>
  );
}
