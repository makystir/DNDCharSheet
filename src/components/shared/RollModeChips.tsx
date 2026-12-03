import type { D20Mode } from '../../logic/dice';
import styles from './RollModeChips.module.css';

export interface RollModeChipsProps {
  /** The mode that is selected (before a roll) or was just rolled (after it). */
  value: D20Mode;
  onPick: (mode: D20Mode) => void;
  /** Accessible name of the group, e.g. "Reroll Perception". */
  label: string;
}

const CHIPS: { mode: D20Mode; text: string; name: string }[] = [
  { mode: 'normal', text: 'Normal', name: 'Normal' },
  { mode: 'advantage', text: 'Adv', name: 'Advantage' },
  { mode: 'disadvantage', text: 'Dis', name: 'Disadvantage' },
];

/** Three small buttons (Normal, Adv, Dis) that pick, or reroll with, a d20 roll mode. 44px touch targets. */
export function RollModeChips({ value, onPick, label }: RollModeChipsProps) {
  return (
    <span className={styles.chips} role="group" aria-label={label}>
      {CHIPS.map((c) => (
        <button
          key={c.mode}
          type="button"
          className={styles.chip}
          aria-pressed={value === c.mode}
          aria-label={c.name}
          onClick={() => onPick(c.mode)}
        >
          {c.text}
        </button>
      ))}
    </span>
  );
}
