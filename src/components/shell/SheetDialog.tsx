import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import styles from './ShellSheet.module.css';

export interface SheetDialogProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * A modal sheet for the shell (vitals HP sheet, action sheet): a bottom sheet on a phone, a centred
 * panel on a computer. Focus is trapped and restored, Escape and a tap on the scrim close it, and the
 * page behind does not scroll. A dialog opened from inside it (a roll prompt) keeps its own Escape.
 */
export function SheetDialog({ title, onClose, children }: SheetDialogProps) {
  const titleId = useId();
  const overlayRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  useFocusTrap(sheetRef, true);
  useBodyScrollLock(true);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Focus inside a nested dialog: that dialog handles Escape, this sheet stays.
      const target = e.target as HTMLElement | null;
      const owner = target?.closest?.('[role="dialog"]');
      if (owner && owner !== overlayRef.current) return;
      onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);
  return (
    <div
      ref={overlayRef}
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={onClose}
    >
      <div ref={sheetRef} className={styles.sheet} onClick={(e) => e.stopPropagation()}>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}
