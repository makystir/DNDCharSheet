import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import styles from './RollResultBar.module.css';

export interface RollResultBarProps {
  /** Result sentence, e.g. "Perception check: 17 (rolled 12)". */
  text: string;
  /** Normal / Adv / Dis chips from useD20Roller. */
  chips: ReactNode;
  onDismiss: () => void;
}

/**
 * The last one-tap roll of a card, kept on screen under the vitals bar while a long list scrolls
 * (UX report P6, P7). A polite live region announces each new result; Dismiss clears it.
 */
export function RollResultBar({ text, chips, onDismiss }: RollResultBarProps) {
  return (
    <div className={styles.bar} data-testid="roll-result-bar">
      <p className={styles.text} role="status" aria-live="polite">
        {text}
      </p>
      {chips}
      <button type="button" className={styles.dismiss} aria-label="Dismiss roll result" onClick={onDismiss}>
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
