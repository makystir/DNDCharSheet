import type { CSSProperties, ReactNode } from 'react';
import styles from './Card.module.css';
interface CardProps {
  children: ReactNode;
  style?: CSSProperties;
  /** Optional element id, so a link can scroll to this card (see ScrollLink). */
  id?: string;
  /**
   * Optional fix anchor. The card is wrapped in `<div id="fix-<anchor>">` so a
   * `#page/subTab/anchor` link (Assistant, Finish setting up) can scroll to it and
   * focus it. A wrapper keeps the card's own `id` free for ScrollLink.
   */
  anchor?: string;
  /** Extra class for a variant (for example an attention-grabbing card). */
  className?: string;
}
/** A plain elevation/surface primitive that everything else sits in. */
export function Card({ children, style, id, anchor, className }: CardProps) {
  const card = (
    <div className={className ? `${styles.card} ${className}` : styles.card} style={style} id={id} tabIndex={id ? -1 : undefined}>
      {children}
    </div>
  );
  return anchor ? (
    <div id={`fix-${anchor}`} tabIndex={-1}>
      {card}
    </div>
  ) : (
    card
  );
}