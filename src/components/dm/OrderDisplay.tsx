/**
 * Full-screen Initiative order for the players to see (DMG 2024 ch.2 "Open List"). Read-only apart from the DM's
 * Next turn and Close buttons; it shows names, the turn and the round only (see logic/dm-order-display.ts).
 */
import { useEffect, useRef } from 'react';
import type { DmEncounter } from '../../types/dm';
import { tableOrder } from '../../logic/dm-order-display';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import od from './orderDisplay.module.css';
import styles from './dm.module.css';

interface Props {
  encounter: DmEncounter;
  onNextTurn: () => void;
  onClose: () => void;
}

export function OrderDisplay({ encounter, onNextTurn, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, true);
  useBodyScrollLock(true);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  const order = tableOrder(encounter);
  return (
    <div ref={ref} className={od.display} role="dialog" aria-modal="true" aria-label="Initiative order for the table">
      <div className={od.header}>
        <p className={od.round} aria-live="polite">
          {order.running ? `Round ${order.round}` : 'Initiative order'}
        </p>
        <span className={styles.muted}>{encounter.name}</span>
      </div>
      {order.entries.length === 0 ? (
        <p className={styles.muted}>Nobody to show yet.</p>
      ) : (
        <ol className={od.list} aria-label="Turn order" data-testid="order-display">
          {order.entries.map((e) => (
            <li key={e.id} className={`${od.entry} ${e.active ? od.active : ''}`} aria-current={e.active ? 'step' : undefined}>
              {e.name}
              {e.active && <span className={od.marker}>Now</span>}
              {e.next && <span className={od.marker}>Next</span>}
            </li>
          ))}
        </ol>
      )}
      <div className={od.controls}>
        {order.running && (
          <button type="button" className={styles.btnPrimary} onClick={onNextTurn}>
            Next turn
          </button>
        )}
        <button type="button" className={styles.btn} onClick={onClose}>
          Close table display
        </button>
      </div>
    </div>
  );
}
