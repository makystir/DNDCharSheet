import { Star } from 'lucide-react';
import styles from './PinButton.module.css';

export interface PinButtonProps {
  /** What is pinned, e.g. "Fireball" or "Longsword". */
  name: string;
  pinned: boolean;
  onToggle: () => void;
}

/** A star toggle that pins an item to the top of its list (UX report P18). 44px on touch. */
export function PinButton({ name, pinned, onToggle }: PinButtonProps) {
  return (
    <button
      type="button"
      className={styles.pin}
      aria-pressed={pinned}
      aria-label={pinned ? `Unpin ${name}` : `Pin ${name} to the top`}
      onClick={onToggle}
    >
      <Star size={16} aria-hidden="true" fill={pinned ? 'currentColor' : 'none'} />
    </button>
  );
}
