import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import styles from './MoreChoices.module.css';

interface MoreChoicesProps {
  /** Noun phrase that finishes "More ...", e.g. "cantrips you can learn". */
  label: string;
  /** How many choices are inside the fold and can still be picked. */
  count: number;
  /** Picks made so far. Give it with `cap` when the player has a number of picks to make. */
  chosen?: number;
  /** How many picks the player gets. */
  cap?: number;
  /** Identifies this fold in sessionStorage (`dnd-more:<sessionKey>`). Include the character id and the list. */
  sessionKey: string;
  /** Show the choices whatever the saved state is, e.g. while a search is active. */
  forceOpen?: boolean;
  children: ReactNode;
}

const STORAGE_PREFIX = 'dnd-more:';

/** The player's own open or closed choice for this visit, or null when they have not made one. */
function readChoice(sessionKey: string): boolean | null {
  try {
    const raw = sessionStorage.getItem(`${STORAGE_PREFIX}${sessionKey}`);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return null;
  } catch {
    return null;
  }
}

function writeChoice(sessionKey: string, open: boolean): void {
  try {
    sessionStorage.setItem(`${STORAGE_PREFIX}${sessionKey}`, String(open));
  } catch {
    // Private browsing or a full store: the choice lasts until the page re-renders from scratch.
  }
}

/**
 * A fold for the choices that are not picked yet, so a list can show what the player chose and keep the rest one
 * tap away. It opens by itself while a pick is still to do (`chosen < cap`) and is closed once they are all made.
 * The player's own open or closed choice is kept for this visit only, in sessionStorage; nothing is stored on the
 * character. Closed choices are not rendered, so they leave the page and the tab order.
 *
 * Deep links: the content wrapper follows the header button, carries `data-expanded` and is named by the header's
 * `aria-controls`, which is what `openCollapsedSections` in `useScrollToAnchor` looks for.
 */
export function MoreChoices({ label, count, chosen, cap, sessionKey, forceOpen = false, children }: MoreChoicesProps) {
  const contentId = useId();
  const titleId = useId();
  const [state, setState] = useState<{ key: string; choice: boolean | null }>(() => ({
    key: sessionKey,
    choice: readChoice(sessionKey),
  }));
  // A different fold (another character or list) reads its own saved choice.
  let choice = state.choice;
  if (state.key !== sessionKey) {
    choice = readChoice(sessionKey);
    setState({ key: sessionKey, choice });
  }
  const hasCap = cap !== undefined && chosen !== undefined;
  const toDo = hasCap && chosen < cap;
  const open = forceOpen || (choice ?? toDo);
  const toggle = () => {
    const next = !open;
    writeChoice(sessionKey, next);
    setState({ key: sessionKey, choice: next });
  };
  return (
    <div className={styles.fold}>
      <button
        type="button"
        className={styles.header}
        onClick={toggle}
        aria-expanded={open}
        aria-controls={contentId}
      >
        <span className={styles.text}>
          <span id={titleId} className={styles.title}>
            More {label} ({count})
          </span>
          {hasCap && (
            <span className={styles.progress}>
              {chosen} of {cap} chosen
              {toDo ? '' : '. Untick one above to swap.'}
              {toDo && <span className={styles.todo}>To do</span>}
            </span>
          )}
        </span>
        {open ? (
          <ChevronDown size={18} className={styles.chevron} aria-hidden="true" />
        ) : (
          <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
        )}
      </button>
      <div
        id={contentId}
        className={styles.content}
        role="region"
        aria-labelledby={titleId}
        data-expanded={String(open)}
        hidden={!open}
      >
        {open ? children : null}
      </div>
    </div>
  );
}
