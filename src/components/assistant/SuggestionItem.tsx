import { useId, useRef, useState } from 'react';
import { AlertTriangle, Circle, Info, MoreHorizontal } from 'lucide-react';
import type { Suggestion, SuggestionAction } from '../../logic/assistant/types';
import { CalculatedValue } from '../shared/CalculatedValue';
import styles from './SuggestionItem.module.css';

export interface SuggestionItemProps {
  suggestion: Suggestion;
  /** Invoke the real handler for an action descriptor (navigate / roll / backup). */
  onAction: (action: SuggestionAction) => void;
  /** Dismiss this suggestion until its condition clears and re-triggers. */
  onDismiss: (id: string) => void;
  /** Snooze this suggestion for the fixed window (24h). */
  onSnooze: (id: string) => void;
}

/**
 * Human label for a primary/secondary action button.
 */
function actionLabel(action: SuggestionAction): string {
  // A navigate action may carry its own, more specific label (missing-choice items).
  if (action.kind === 'navigate' && action.label) return action.label;
  if (action.kind === 'roll') return `Roll: ${action.label}`;
  if (action.kind === 'backup-file') return 'Save a backup file';
  // navigate
  switch (action.page) {
    case 'advancement':
      return 'Open Level Up';
    case 'inventory':
      return 'Open Inventory';
    case 'combat':
      return 'Open Combat';
    case 'spells':
      return 'Open Spells';
    case 'settings':
      return 'Open Settings';
    case 'character':
      return 'Open Character';
    default:
      return 'Go';
  }
}

/** How a completeness item is marked: an icon and a text label, so it never relies on colour alone. */
const SEVERITY_BADGE = {
  required: { Icon: AlertTriangle, text: 'Required' },
  recommended: { Icon: Circle, text: 'Recommended' },
  info: { Icon: Info, text: 'Note' },
} as const;

/**
 * One suggestion row: title, rationale, any calculated-total breakdown
 * (rendered through the shared CalculatedValue so every number is explainable —
 * calculated-totals steering), the primary and optional secondary action, the
 * and the primary action. Everything else sits behind one More button: the
 * secondary action, Hide (dismiss), Remind me later (snooze) and the rulebook
 * citation. At most two controls show per item. All controls are real
 * keyboard-operable buttons; Escape closes the menu and returns focus to More.
 *
 * The item NEVER mutates the character — it only invokes the injected
 * onAction/onDismiss/onSnooze callbacks, which route through existing,
 * player-confirmed flows. Each calculated total carries the SAME Breakdown the
 * engine produced (never recomputed here).
 */
export function SuggestionItem({ suggestion, onAction, onDismiss, onSnooze }: SuggestionItemProps) {
  const totals = suggestion.totals ?? [];
  const badge = suggestion.severity ? SEVERITY_BADGE[suggestion.severity] : undefined;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const moreRef = useRef<HTMLButtonElement>(null);
  const closeMenu = () => {
    setMenuOpen(false);
    moreRef.current?.focus();
  };

  return (
    <li
      className={styles.item}
      data-urgency={suggestion.urgency}
      data-severity={suggestion.severity}
      data-testid={`suggestion-${suggestion.id}`}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && menuOpen) {
          // Close only the menu; a second Escape closes the panel.
          e.preventDefault();
          e.stopPropagation();
          closeMenu();
        }
      }}
    >
      {badge && (
        <div className={styles.severity}>
          <badge.Icon size={14} aria-hidden="true" />
          <span>{badge.text}</span>
        </div>
      )}
      <div className={styles.title} title={suggestion.citation}>
        {suggestion.title}
      </div>
      <div className={styles.rationale}>{suggestion.rationale}</div>

      {totals.length > 0 && (
        <div className={styles.totals}>
          {totals.map((total, index) => (
            <div key={index} className={styles.totalRow}>
              <span className={styles.totalLabel}>{total.label}</span>
              <span className={styles.totalValue}>
                <CalculatedValue label={total.label} breakdown={total.breakdown}>
                  {total.display}
                </CalculatedValue>
              </span>
            </div>
          ))}
        </div>
      )}

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.primaryAction}
          onClick={() => onAction(suggestion.action)}
        >
          {actionLabel(suggestion.action)}
        </button>
        <button
          ref={moreRef}
          type="button"
          className={styles.moreButton}
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? menuId : undefined}
          aria-label={`More: ${suggestion.title}`}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <MoreHorizontal size={16} aria-hidden="true" />
          <span>More</span>
        </button>
      </div>

      {menuOpen && (
        <div id={menuId} role="group" aria-label={`More options: ${suggestion.title}`} className={styles.menu}>
          {suggestion.secondaryAction && (
            <button
              type="button"
              className={styles.menuItem}
              onClick={() => {
                setMenuOpen(false);
                onAction(suggestion.secondaryAction!);
              }}
            >
              {actionLabel(suggestion.secondaryAction)}
            </button>
          )}
          {suggestion.dismissible !== false && (
            <button type="button" className={styles.menuItem} onClick={() => onDismiss(suggestion.id)}>
              Hide
            </button>
          )}
          <button type="button" className={styles.menuItem} onClick={() => onSnooze(suggestion.id)}>
            Remind me later
          </button>
          {suggestion.citation && <div className={styles.citation}>Source: {suggestion.citation}</div>}
        </div>
      )}
    </li>
  );
}
