import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { Button } from './Button';
import styles from './OrientationCard.module.css';

export interface OrientationPointer {
  title: string;
  text: ReactNode;
  /** Optional link under the text (for a pointer that can open its place). */
  link?: { label: string; onClick: () => void };
}

export interface OrientationCardProps {
  /** Used for the test id and the accessible region name. */
  id: string;
  heading: string;
  intro: string;
  pointers: OrientationPointer[];
  onDismiss: () => void;
}

/**
 * A one-time card with three pointers to where things live. The parent decides whether it shows and stores
 * the dismissal per device (see logic/orientation.ts). It is a labelled region, not a dialog: it does not
 * trap focus or block the page.
 */
export function OrientationCard({ id, heading, intro, pointers, onDismiss }: OrientationCardProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Move focus to the card when it appears, so a keyboard or screen reader user meets it first.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);
  const headingId = `${id}-heading`;
  return (
    <section className={styles.card} aria-labelledby={headingId} data-testid={id}>
      <h2 id={headingId} ref={headingRef} tabIndex={-1} className={styles.heading}>
        {heading}
      </h2>
      <p className={styles.intro}>{intro}</p>
      <ul className={styles.pointers}>
        {pointers.map((p) => (
          <li key={p.title} className={styles.pointer}>
            <span className={styles.pointerTitle}>{p.title}</span>
            <p className={styles.pointerText}>{p.text}</p>
            {p.link && (
              <button type="button" className={styles.pointerLink} onClick={p.link.onClick}>
                {p.link.label}
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className={styles.actions}>
        <Button variant="primary" onClick={onDismiss}>
          Got it
        </Button>
      </div>
    </section>
  );
}
