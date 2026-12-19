import type { Breakdown } from '../breakdown';
import type { Suggestion } from './types';

/**
 * The two numbers the Assistant trigger shows, both computed from the VISIBLE suggestions (snoozed and
 * dismissed ones are already gone), so the trigger, the panel and the screen reader announcement agree.
 *
 * - Trigger count: every visible suggestion except info notes. Info items (the Proficiency Bonus heads-up,
 *   the fixed Hit Points note, cosmetic gifts, dangling notes, backup advice) never raise the badge.
 * - Owed: the completeness items the character still owes (required plus recommended).
 *
 * Nothing here is a game rule.
 */
export function assistantTriggerCount(visible: Suggestion[]): number {
  return visible.filter((s) => s.urgency !== 'info').length;
}

/** Required plus recommended completeness items that are visible (not snoozed). */
export function assistantOwedCount(visible: Suggestion[]): number {
  return visible.filter((s) => s.severity === 'required' || s.severity === 'recommended').length;
}

/** How the owed figure is made up, zero parts included (calculated-totals rule). */
export function assistantOwedBreakdown(visible: Suggestion[]): Breakdown {
  const required = visible.filter((s) => s.severity === 'required').length;
  const recommended = visible.filter((s) => s.severity === 'recommended').length;
  return {
    total: required + recommended,
    components: [
      { label: 'Required', value: required },
      { label: 'Recommended', value: recommended },
    ],
    note: 'Snoozed items and info notes are not counted.',
  };
}
