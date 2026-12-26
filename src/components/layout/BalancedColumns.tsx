import type { CSSProperties, ReactNode } from 'react';
import styles from './BalancedColumns.module.css';

interface BalancedColumnsProps {
  children: ReactNode;
  testId?: string;
  className?: string;
}

/**
 * Lays its items out in one column on a narrow page and in two balanced columns on a wide one (CSS
 * multi-column, no script). Put the items in the order they should read on a wide page, most used first;
 * `narrowOrder` on an item sets a different order for the one-column layout. An item is never split across
 * columns unless it sets `splittable`.
 */
export function BalancedColumns({ children, testId, className }: BalancedColumnsProps) {
  return (
    <div className={`${styles.root}${className ? ` ${className}` : ''}`}>
      <div className={styles.columns} data-testid={testId}>
        {children}
      </div>
    </div>
  );
}

interface BalancedItemProps {
  children: ReactNode;
  /** Position in the one-column layout (lower first). Items without one keep DOM order. */
  narrowOrder?: number;
  /** Allow the item to break across the two columns. Off by default so a card is never cut. */
  splittable?: boolean;
  as?: 'div' | 'section';
  'aria-labelledby'?: string;
  testId?: string;
}

export function BalancedItem({
  children,
  narrowOrder,
  splittable = false,
  as: Tag = 'div',
  'aria-labelledby': labelledBy,
  testId,
}: BalancedItemProps) {
  const style = narrowOrder === undefined ? undefined : ({ '--narrow-order': narrowOrder } as CSSProperties);
  return (
    <Tag
      className={`${styles.item}${splittable ? ` ${styles.itemSplittable}` : ''}`}
      style={style}
      aria-labelledby={labelledBy}
      data-testid={testId}
    >
      {children}
    </Tag>
  );
}
