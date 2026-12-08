import { useState } from 'react';
import { AriaLiveAnnouncer } from '../shared/AriaLiveAnnouncer';

export interface AssistantCountAnnouncerProps {
  /** Number of visible Assistant suggestions (the trigger badge count). */
  count: number;
}

/** The text announced for a suggestion count. */
export function suggestionCountMessage(count: number): string {
  return `${count} suggestion${count === 1 ? '' : 's'}`;
}

/**
 * A visually hidden aria-live="polite" region that announces the Assistant
 * suggestion count when it CHANGES (not on first render), so screen reader
 * users hear new suggestions while the panel is closed. Mounted once by the
 * App shell, not per trigger (Navigation renders several triggers).
 */
export function AssistantCountAnnouncer({ count }: AssistantCountAnnouncerProps) {
  const [previous, setPrevious] = useState(count);
  const [message, setMessage] = useState('');
  if (count !== previous) {
    // Derived-state update during render (React's documented pattern for
    // reacting to a prop change without an effect).
    setPrevious(count);
    setMessage(suggestionCountMessage(count));
  }
  return <AriaLiveAnnouncer message={message} />;
}
