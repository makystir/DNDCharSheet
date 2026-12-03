import { CalculatedValue } from './CalculatedValue';
import { spellSlotAvailableBreakdown } from '../../logic/spellcasting';
import type { Breakdown } from '../../logic/breakdown';
import styles from './SpellSlotTracker.module.css';

export interface SpellSlotTrackerProps {
  /** "Level 3" or "Pact Magic (level 2)". Also the accessible name of the Spend / Recover buttons. */
  label: string;
  max: number;
  expended: number;
  /** Sets the new expended count. Callers wire this to setSlotsExpended / setPactExpended in logic/spell-slot-spend.ts. */
  onSet: (expended: number) => void;
  /**
   * 'pips' (Combat): one 44px pip per slot, tap to spend or recover.
   * 'stepper' (Spells): max with its breakdown, a Spend / Recover pair and the count.
   */
  layout: 'pips' | 'stepper';
  /** Where the maximum comes from (stepper layout; shown in the max tooltip). Defaults to a plain Max. */
  maxBreakdown?: Breakdown;
  /** A short recovery note under the stepper, e.g. "Recovers on a Long Rest". */
  note?: string;
}

/**
 * The one spell slot control for a slot level or the Pact Magic pool, shared by the Combat spellcasting
 * card and the Spells page (player UX report O09, D3) so both read and write the same state through the
 * same setters. Available = max - expended (PHB 2024 "Spell Slots"); every figure keeps its breakdown
 * tooltip (calculated-totals).
 */
export function SpellSlotTracker({ label, max, expended, onSet, layout, maxBreakdown, note }: SpellSlotTrackerProps) {
  const available = Math.max(0, max - expended);
  const availableBreakdown = spellSlotAvailableBreakdown(max, expended, label);

  if (layout === 'pips') {
    return (
      <div className={styles.pipRow} data-testid={`slots-${label}`}>
        <span className={styles.pipLabel}>
          <CalculatedValue label={`${label} slots available`} breakdown={availableBreakdown}>
            {label}: {available}/{max}
          </CalculatedValue>
        </span>
        <span className={styles.pips}>
          {Array.from({ length: max }, (_, i) => {
            const isAvailable = i < available;
            return (
              <button
                key={i}
                type="button"
                className={isAvailable ? styles.pipOn : styles.pipOff}
                aria-label={isAvailable ? `Spend a ${label} slot` : `Recover a ${label} slot`}
                onClick={() => onSet(isAvailable ? expended + 1 : expended - 1)}
              />
            );
          })}
        </span>
      </div>
    );
  }

  const breakdown = maxBreakdown ?? { total: max, components: [{ label: 'Max', value: max }] };
  return (
    <div className={styles.row}>
      <span className={styles.label}>{label}</span>
      <span className={styles.max}>
        <CalculatedValue label={`${label} slots`} breakdown={breakdown}>
          {max}
        </CalculatedValue>
        <span className={styles.maxCaption}> max</span>
      </span>
      <div className={styles.controls}>
        <button
          type="button"
          className={styles.button}
          aria-label={`Spend a ${label} slot`}
          disabled={available <= 0}
          onClick={() => onSet(expended + 1)}
        >
          −
        </button>
        <span className={styles.count} aria-live="polite">
          <CalculatedValue label={`${label} available`} breakdown={availableBreakdown}>
            {available}
          </CalculatedValue>{' '}
          /{' '}
          <CalculatedValue label={`${label} max`} breakdown={breakdown}>
            {max}
          </CalculatedValue>
        </span>
        <button
          type="button"
          className={styles.button}
          aria-label={`Recover a ${label} slot`}
          disabled={expended <= 0}
          onClick={() => onSet(expended - 1)}
        >
          +
        </button>
      </div>
      {note && <span className={styles.note}>{note}</span>}
    </div>
  );
}
