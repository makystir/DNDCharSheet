import { useId, useState } from 'react';
import { Lightbulb } from 'lucide-react';
import { useTooltipTrigger } from '../../hooks/useTooltipTrigger';
import { formatEquation } from '../../logic/breakdown';
import type { Breakdown } from '../../logic/breakdown';
import { Tooltip } from '../shared/Tooltip';
import styles from './AssistantTrigger.module.css';

export type AssistantTriggerVariant = 'desktop' | 'collapsed' | 'mobile';

export interface AssistantTriggerProps {
  /** Number of visible suggestions; drives the count badge (0 => no count). */
  count: number;
  /**
   * How many of the suggestions the character still owes (required plus recommended, not snoozed), with the
   * parts it is made of. Shown as "N to do" (a dot when collapsed) and explained in a tooltip on hover or focus.
   */
  owedBreakdown?: Breakdown;
  /** Opens the Character Assistant panel. Never navigates. */
  open: () => void;
  /** Which Navigation context this trigger renders in. */
  variant: AssistantTriggerVariant;
  /**
   * Class applied to the button so each Navigation context can reuse its own
   * nav-item styling (e.g. `styles.navItem` / `styles.navItemCollapsed`).
   */
  buttonClassName: string;
}

/**
 * A single Assistant trigger button, styled to sit alongside the Search /
 * Shortcuts triggers in Navigation. Rendered in three contexts: the desktop
 * expanded sidebar (labelled), the desktop collapsed sidebar (icon-only), and
 * the mobile scroll row.
 *
 * The trigger NEVER calls onPageChange — it only opens the assistant panel. On
 * mobile it uses BOTH onClick and onTouchEnd (with preventDefault) so the
 * synthesized-click suppression fix is preserved (see Navigation's touch
 * handling): without it the synthesized click would land on whatever is under
 * the finger after the panel opens.
 *
 * Owed figure (nudge audit Q5): the badge counts suggestions except info notes and backup advice, and a separate
 * "N to do" label counts what the character still has to do. The label has text, not just colour. Its breakdown tooltip opens on
 * hover only; a tap always opens the panel, which shows the same figure with its own tooltip.
 *
 * Badge accessibility: when count > 0 the button's accessible name announces
 * the count (`Assistant, N suggestions`) and the visible number is aria-hidden
 * so assistive tech reads the label once, not twice.
 */
export function AssistantTrigger({ count, owedBreakdown, open, variant, buttonClassName }: AssistantTriggerProps) {
  const hasCount = count > 0;
  const owed = owedBreakdown?.total ?? 0;
  const ariaLabel = hasCount
    ? `Assistant, ${count} suggestions${owed > 0 ? `, ${owed} to do` : ''}`
    : owed > 0
      ? `Assistant, ${owed} to do`
      : 'Assistant';
  const isMobile = variant === 'mobile';
  const collapsed = variant === 'collapsed';
  const [anchorEl, setAnchorEl] = useState<HTMLButtonElement | null>(null);
  const tooltipId = useId();
  const { open: tipOpen, close: closeTip, triggerProps, tooltipProps } = useTooltipTrigger(tooltipId);
  // Only hover explains the owed figure here. Keyboard focus is not used because the tooltip takes focus on mount,
  // which would pull a keyboard user out of the nav; the label and the panel carry the same figure. Click opens the panel.
  const { onMouseEnter, onMouseLeave, onPointerDown } = triggerProps;
  return (
    <>
      <button
        ref={setAnchorEl}
        type="button"
        className={buttonClassName}
        onClick={() => open()}
        onTouchEnd={
          isMobile
            ? (e) => {
                e.preventDefault();
                open();
              }
            : undefined
        }
        onMouseEnter={owed > 0 ? onMouseEnter : undefined}
        onMouseLeave={owed > 0 ? onMouseLeave : undefined}
        onPointerDown={owed > 0 ? onPointerDown : undefined}
        aria-label={ariaLabel}
        aria-describedby={tipOpen ? tooltipId : undefined}
        title={collapsed && owed === 0 ? 'Assistant' : undefined}
        data-section="assistant"
        data-owed={owed > 0 ? owed : undefined}
      >
        <span className={styles.iconWrapper}>
          <Lightbulb size={18} />
          {hasCount && (
            <span className={styles.countBadge} aria-hidden="true">
              {count}
            </span>
          )}
          {collapsed && owed > 0 && <span className={styles.owedDot} aria-hidden="true" />}
        </span>
        {!collapsed && <span>Assistant</span>}
        {!collapsed && owed > 0 && (
          <span className={styles.owedLabel} aria-hidden="true">
            {owed} to do
          </span>
        )}
      </button>
      {tipOpen && anchorEl && owedBreakdown && (
        <Tooltip id={tooltipId} anchorEl={anchorEl} title="To do" onClose={closeTip} {...tooltipProps}>
          <div className={styles.owedRows}>
            {owedBreakdown.components.map((c) => (
              <div key={c.label} className={styles.owedRow}>
                <span>{c.label}</span>
                <span>{c.value}</span>
              </div>
            ))}
          </div>
          <div>{formatEquation(owedBreakdown)}</div>
          {owedBreakdown.note && <div className={styles.owedNote}>{owedBreakdown.note}</div>}
        </Tooltip>
      )}
    </>
  );
}