import { Minus, Plus } from 'lucide-react';
import styles from './Stepper.module.css';

export interface StepperProps {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  /** Accessible name for the number, e.g. "Quantity of Rope". */
  label: string;
  /** Names for the two buttons, e.g. "Decrease quantity of Rope". Defaults are built from `label`. */
  decreaseLabel?: string;
  increaseLabel?: string;
}

/**
 * The one counter control (UX report P30): a minus button, the number (typing still works for large
 * changes) and a plus button, each 44px on touch. Used for small counts such as the quantity of a gear
 * item. Spell slots stay pips and limited-use features stay Spend and Regain, because those are actions.
 */
export function Stepper({ value, onChange, min = 0, max, label, decreaseLabel, increaseLabel }: StepperProps) {
  const clamp = (n: number) => Math.min(max ?? Number.POSITIVE_INFINITY, Math.max(min, n));
  return (
    <span className={styles.stepper}>
      <button
        type="button"
        className={styles.btn}
        onClick={() => onChange(clamp(value - 1))}
        disabled={value <= min}
        aria-label={decreaseLabel ?? `Decrease ${label}`}
      >
        <Minus size={14} aria-hidden="true" />
      </button>
      <input
        type="number"
        className={styles.input}
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(clamp(Number(e.target.value) || min))}
        aria-label={label}
      />
      <button
        type="button"
        className={styles.btn}
        onClick={() => onChange(clamp(value + 1))}
        disabled={max !== undefined && value >= max}
        aria-label={increaseLabel ?? `Increase ${label}`}
      >
        <Plus size={14} aria-hidden="true" />
      </button>
    </span>
  );
}