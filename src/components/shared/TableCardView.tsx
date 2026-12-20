import { useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { copyText } from '../../logic/share-link';
import { tableCardText, type TableCard } from '../../logic/table-card';
import { CalculatedValue } from './CalculatedValue';
import styles from './TableCardView.module.css';

export interface TableCardViewProps {
  card: TableCard;
  /** Show the name and subtitle above the numbers. The DM Party card already has its own heading. */
  showHeading?: boolean;
  /** Used for the `data-testid` and the region label. */
  testId?: string;
}

/**
 * The compact "Table card": the numbers a DM asks for (AC, HP max, speed, passives, spell save DC and
 * attack, languages, darkvision, proficiency bonus, size), each with its breakdown tooltip, and a
 * "Copy as text" button for a chat app. The fields come from `TABLE_CARD_FIELDS` in logic/table-card.ts.
 * Used by the read-only viewer (a full sheet link, and an old short card link) and by the DM Party member
 * card, so there is one place that shows the card. No game rules: every number is already computed.
 */
export function TableCardView({ card, showHeading = false, testId = 'table-card' }: TableCardViewProps) {
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const doCopyText = async () => {
    setMessage(null);
    const { outcome } = await copyText(tableCardText(card));
    setMessage(
      outcome === 'copied'
        ? { ok: true, text: 'Table card copied as text.' }
        : { ok: false, text: 'Your browser would not copy the text automatically.' },
    );
  };

  return (
    <section className={styles.card} data-testid={testId} aria-label={`Table card for ${card.name}`}>
      {showHeading && (
        <div className={styles.heading}>
          <div className={styles.name}>{card.name}</div>
          <div className={styles.subtitle}>{card.subtitle}</div>
        </div>
      )}
      <dl className={styles.grid}>
        {card.fields.map((f) => (
          <div key={f.id} className={styles.item}>
            <dt className={styles.label}>{f.label}</dt>
            <dd className={styles.value}>
              {f.breakdown ? (
                <CalculatedValue label={f.label} breakdown={f.breakdown}>
                  {f.value}
                </CalculatedValue>
              ) : (
                <span>{f.value}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <div className={styles.actions}>
        <button type="button" className={styles.button} onClick={() => void doCopyText()}>
          <ClipboardList size={16} aria-hidden="true" />
          Copy as text
        </button>
        <span className={message && !message.ok ? styles.warn : styles.ok} role="status" aria-live="polite">
          {message?.text ?? ''}
        </span>
      </div>
    </section>
  );
}
