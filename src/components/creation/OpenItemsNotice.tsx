import { TriangleAlert } from 'lucide-react';
import type { CreationOpenItem } from '../../logic/creation-open-items';
import styles from './CreationWizard.module.css';

export interface OpenItemsNoticeProps {
  /** The open items that belong to the step showing this notice. */
  items: CreationOpenItem[];
}

/**
 * The inline warning a step shows for its own open items (Skills, Class
 * Features, Spells, Equipment). It never blocks Next: required items are
 * marked as needed to finish, and Review lists them with an Edit button.
 */
export function OpenItemsNotice({ items }: OpenItemsNoticeProps) {
  if (items.length === 0) return null;
  return (
    <div className={styles.warnPanel} role="status" aria-label="Still open on this step" data-testid="step-open-items">
      <strong>
        <TriangleAlert size={16} aria-hidden="true" /> Still open on this step
      </strong>
      <ul>
        {items.map((item) => (
          <li key={item.id} data-testid={`open-item-${item.id}`}>
            <strong>{item.label}:</strong> {item.reason}
            {item.kind === 'required' ? ' (needed to finish)' : ''}
          </li>
        ))}
      </ul>
    </div>
  );
}
