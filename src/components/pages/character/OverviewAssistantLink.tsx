import { useContext } from 'react';
import type { Breakdown } from '../../../logic/breakdown';
import { AssistantContext } from '../../assistant/assistantContextValue';
import { CalculatedValue } from '../../shared/CalculatedValue';
import styles from './OverviewAssistantLink.module.css';

export interface OverviewAssistantLinkProps {
  /** The Assistant's "to do" figure and how it is made up (the same breakdown the Assistant trigger shows). */
  owed?: Breakdown;
}

/**
 * One line on the Overview: how many choices are still to do, and a button that opens the Assistant, the one
 * place that lists them. Replaces the old "To do" checklist card. Renders nothing when nothing is owed, so a
 * finished character sees no nudge. The count carries the Assistant's breakdown (required plus recommended).
 */
export function OverviewAssistantLink({ owed }: OverviewAssistantLinkProps) {
  const assistant = useContext(AssistantContext);
  if (!owed || owed.total <= 0 || !assistant) return null;
  return (
    <p className={styles.line} data-testid="overview-assistant-link">
      <CalculatedValue label="To do" breakdown={owed}>
        {owed.total} to do
      </CalculatedValue>
      <span className={styles.sep} aria-hidden="true">
        {' '}
        &middot;{' '}
      </span>
      <button type="button" className={styles.open} onClick={() => assistant.open()}>
        Open the Assistant
      </button>
    </p>
  );
}
