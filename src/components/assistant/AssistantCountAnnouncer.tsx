import { useState } from 'react';
import { AriaLiveAnnouncer } from '../shared/AriaLiveAnnouncer';
export interface AssistantCountAnnouncerProps {
  /** Number of visible Assistant suggestions (the trigger badge count; info notes and backup advice are not in it). */
  count: number;
  /** How many of them the character still owes (required plus recommended, not snoozed). */
  owed?: number;
}
/** The text announced for a suggestion count, with the owed figure when there is one. */
function suggestionCountMessage(count: number, owed: number): string {
  const base = `${count} suggestion${count === 1 ? '' : 's'}`;
  return owed > 0 ? `${base}, ${owed} to do` : base;
}
/**
 * A visually hidden aria-live="polite" region that announces the Assistant
 * suggestion count and the owed figure when either CHANGES (not on first render),
 * so screen reader users hear new suggestions while the panel is closed. Mounted
 * once by the App shell, not per trigger (Navigation renders several triggers).
 */
export function AssistantCountAnnouncer({ count, owed = 0 }: AssistantCountAnnouncerProps) {
  const current = `${count}/${owed}`;
  const [previous, setPrevious] = useState(current);
  const [message, setMessage] = useState('');
  if (current !== previous) {
    // Derived-state update during render (React's documented pattern for
    // reacting to a prop change without an effect).
    setPrevious(current);
    setMessage(suggestionCountMessage(count, owed));
  }
  return <AriaLiveAnnouncer message={message} />;
}
