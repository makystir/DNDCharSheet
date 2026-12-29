import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { OriginBlockSummary } from '../../../logic/origin-summary';
import { OriginChips } from './OriginChips';
import styles from './OriginBlock.module.css';

const STORAGE_PREFIX = 'dnd-origin:';

/** The player's own open or closed choice for this visit, or null when they have not made one. */
function readChoice(key: string): boolean | null {
  try {
    const raw = sessionStorage.getItem(`${STORAGE_PREFIX}${key}`);
    return raw === 'true' ? true : raw === 'false' ? false : null;
  } catch {
    return null;
  }
}

function writeChoice(key: string, open: boolean): void {
  try {
    sessionStorage.setItem(`${STORAGE_PREFIX}${key}`, String(open));
  } catch {
    // Private browsing or a full store: the choice lasts until the page re-renders from scratch.
  }
}

interface OriginBlockProps {
  summary: OriginBlockSummary;
  /** The existing editor for this block. Mounted even while closed (hidden), so a half-made choice survives a fold. */
  children?: ReactNode;
  /** The printed source of the rule, shown under the editor. */
  source?: string;
  /** Identifies the fold in sessionStorage (`dnd-origin:<sessionKey>`): the character id and the block. */
  sessionKey: string;
  testId?: string;
}

/**
 * One row of the Origin choices card: the block's label, its current values as chips and one Edit control that
 * opens the block's editor underneath. A block with a choice still to do is open and cannot be closed, so an owed
 * choice is never hidden. Once the last pick is made the editor stays open (so it does not vanish under the
 * player's hands) with a Done button. The fold wrapper carries the `fix-<anchor>` id and `data-expanded`, and the
 * Edit button names it with `aria-controls`, which is what `openCollapsedSections` in `useScrollToAnchor` uses.
 */
export function OriginBlock({ summary, children, source, sessionKey, testId }: OriginBlockProps) {
  const { owed, label, anchor, hasEditor, chips } = summary;
  const foldId = `fix-${anchor}`;
  const editRef = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<{ key: string; choice: boolean | null }>(() => ({ key: sessionKey, choice: readChoice(sessionKey) }));
  const [latched, setLatched] = useState(owed);
  let choice = state.choice;
  if (state.key !== sessionKey) {
    choice = readChoice(sessionKey);
    setState({ key: sessionKey, choice });
  }
  // A block that becomes owed later stays open after the last pick, until the player presses Done.
  if (owed && !latched) setLatched(true);
  const open = hasEditor && (owed || latched || choice === true);
  const choose = (next: boolean) => {
    writeChoice(sessionKey, next);
    setState({ key: sessionKey, choice: next });
  };
  const done = () => {
    setLatched(false);
    choose(false);
    editRef.current?.focus();
  };
  return (
    <div className={styles.block}>
      <div className={styles.row}>
        <h4 className={styles.label}>{label}</h4>
        <div className={styles.values}>{chips.length > 0 ? <OriginChips chips={chips} /> : <span className={styles.none}>Not chosen</span>}</div>
        {hasEditor &&
          (owed ? (
            <span className={styles.todo}>To do</span>
          ) : (
            <button
              ref={editRef}
              type="button"
              className={styles.edit}
              aria-expanded={open}
              aria-controls={foldId}
              aria-label={`Edit origin choices: ${label}`}
              onClick={() => {
                if (open) setLatched(false);
                choose(!open);
              }}
            >
              Edit
            </button>
          ))}
      </div>
      {hasEditor && (
        <div id={foldId} tabIndex={-1} className={styles.fold} data-testid={testId} data-expanded={String(open)} hidden={!open}>
          {children}
          {source && <p className={styles.cite}>{source}</p>}
          {!owed && (
            <button type="button" className={styles.done} aria-label={`Done editing: ${label}`} onClick={done}>
              Done
            </button>
          )}
        </div>
      )}
    </div>
  );
}
